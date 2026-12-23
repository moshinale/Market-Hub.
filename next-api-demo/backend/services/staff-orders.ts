import "server-only";

import { prisma } from "@/backend/database/prisma";
import type { StaffOrder } from "@/shared/types/api";

export const staffOrderInclude = { items: true, user: { select: { name: true, email: true } } } as const;

// The order queue, used by the page and by its API.
export async function getStaffOrders(searchText: string): Promise<StaffOrder[]> {
  const search = searchText.trim().slice(0, 254);
  const orderNumber = /^(?:order\s*)?#?\s*(\d+)$/i.exec(search);
  const parsedOrderId = orderNumber ? Number(orderNumber[1]) : NaN;
  // Search in the database so older orders remain findable beyond the recent-order list.
  const orderMatches = [
    ...(Number.isSafeInteger(parsedOrderId) && parsedOrderId > 0 ? [{ id: parsedOrderId }] : []),
    { trackingCode: { contains: search } },
    { user: { is: { email: { contains: search } } } },
  ];

  const orders = await prisma.order.findMany({
    where: {
      status: { notIn: ["awaiting_payment", "cancellation_pending"] },
      ...(search ? { OR: orderMatches } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: search ? 200 : 100,
    select: {
      id: true, trackingCode: true, status: true, total: true, paymentMethod: true, paymentStatus: true,
      shippingName: true, shippingAddress: true, shippingCity: true, createdAt: true,
      user: staffOrderInclude.user,
      items: { select: { id: true, title: true, quantity: true, thumbnail: true } },
    },
  });
  return orders.map((order) => ({ ...order, createdAt: order.createdAt.toISOString() }));
}

// Orders that customers have placed and nobody has confirmed yet. The admin menu shows this number.
export async function countNewOrders() {
  return prisma.order.count({ where: { status: "placed" } });
}
