import type { Prisma } from "@/backend/generated/prisma/client";
import { prisma } from "@/backend/database/prisma";
import { parseImages } from "@/backend/services/products";
import type { OrderUpdate } from "@/shared/types/api";
import { isTeamRole } from "@/shared/roles";

// Save one row per status change, inside the same transaction as the change itself.
// actorId is empty when Stripe or the system made the change.
export function recordOrderStatus(
  transaction: Pick<Prisma.TransactionClient, "orderStatusEvent">,
  orderId: number,
  status: string,
  actorId: number | null = null,
) {
  return transaction.orderStatusEvent.create({ data: { orderId, status, actorId } });
}

// Everything the tracking page needs to draw an order.
export const orderTrackingInclude = {
  items: true,
  statusEvents: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { status: true, createdAt: true, actor: { select: { name: true } } },
  },
} satisfies Prisma.OrderInclude;

type TrackedOrder = { statusEvents: Array<{ status: string; createdAt: Date }> };

// Customers see when a step happened, but not which staff member did it.
export function hideStaffNames<T extends TrackedOrder>(order: T) {
  return { ...order, statusEvents: order.statusEvents.map(({ status, createdAt }) => ({ status, createdAt })) };
}

// One order for the tracking page and its API. Staff can read any order; customers can only read their own.
export async function getTrackedOrder(id: number, user: { id: number; role: string }) {
  const isTeamMember = isTeamRole(user.role);
  const record = await prisma.order.findFirst({
    where: isTeamMember ? { id } : { id, userId: user.id },
    include: orderTrackingInclude,
  });
  if (!record) return null;
  const order = isTeamMember ? record : hideStaffNames(record);

  const products = await prisma.product.findMany({
    where: { id: { in: [...new Set(order.items.map((item) => item.productId))] } },
    select: { id: true, imagesJson: true },
  });
  const productImages = new Map(products.map((product) => [product.id, parseImages(product.imagesJson)]));
  return {
    ...order,
    createdAt: order.createdAt.toISOString(),
    statusEvents: order.statusEvents.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
    items: order.items.map((item) => ({
      ...item,
      imageCandidates: Array.from(new Set([...(productImages.get(item.productId) ?? []), item.thumbnail])),
    })),
  };
}

// Orders where the store did something the customer has not looked at yet.
// "The store" means staff, an admin, or the system (Stripe). The customer's own actions never count.
export async function getUnreadOrderUpdates(userId: number): Promise<OrderUpdate[]> {
  const events = await prisma.orderStatusEvent.findMany({
    where: { order: { userId }, OR: [{ actorId: null }, { actorId: { not: userId } }] },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 200,
    select: { orderId: true, status: true, createdAt: true, order: { select: { createdAt: true, customerSeenAt: true } } },
  });
  const latest = new Map<number, OrderUpdate>();
  for (const event of events) {
    // The newest event comes first, so the first one seen for an order is its latest.
    if (latest.has(event.orderId)) continue;
    const seenAt = event.order.customerSeenAt ?? event.order.createdAt;
    if (event.createdAt > seenAt) latest.set(event.orderId, { orderId: event.orderId, status: event.status, at: event.createdAt.toISOString() });
  }
  return [...latest.values()];
}

// The customer opened an order (or pressed "mark all as read").
export async function markOrdersSeen(userId: number, orderId?: number) {
  const result = await prisma.order.updateMany({ where: { userId, ...(orderId ? { id: orderId } : {}) }, data: { customerSeenAt: new Date() } });
  return result.count;
}
