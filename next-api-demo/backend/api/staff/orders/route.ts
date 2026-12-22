import { prisma } from "@/backend/database/prisma";
import { getCurrentUser } from "@/backend/auth/session";
import { z } from "zod";
import { cancelOrder } from "@/backend/services/order-cancellation";
import { recordOrderStatus } from "@/backend/services/order-history";
import { sendOrderStatusNotice } from "@/backend/services/order-notifications";
import { isTeamRole } from "@/shared/roles";
import { getStaffOrders, staffOrderInclude } from "@/backend/services/staff-orders";

const statusSchema = z.object({
  orderId: z.coerce.number().int().positive(),
  status: z.enum(["confirmed", "processing", "shipped", "delivered", "cancelled"]),
});

const nextStatus: Record<string, string> = {
  placed: "confirmed",
  confirmed: "processing",
  processing: "shipped",
  shipped: "delivered",
};
// Staff can cancel any order that has not left the store yet.
const staffCancellableStatuses = ["placed", "confirmed", "processing"];

async function staffUser() {
  const user = await getCurrentUser();
  return user && isTeamRole(user.role) ? user : null;
}

export async function GET(request: Request) {
  const user = await staffUser();
  if (!user) return Response.json({ error: "Staff access is required." }, { status: 403 });

  return Response.json({ orders: await getStaffOrders(new URL(request.url).searchParams.get("search") ?? "") });
}

export async function PATCH(request: Request) {
  const user = await staffUser();
  if (!user) return Response.json({ error: "Staff access is required." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const result = statusSchema.safeParse(body);
  if (!result.success) {
    return Response.json({ error: "Choose a valid next order status." }, { status: 400 });
  }

  if (result.data.status === "cancelled") {
    // Cancelling also refunds paid card orders and returns reserved stock.
    const cancellation = await cancelOrder(result.data.orderId, { actorId: user.id, allowedStatuses: staffCancellableStatuses });
    if ("error" in cancellation) return Response.json({ error: cancellation.error }, { status: cancellation.status });
    return Response.json({ order: cancellation.order });
  }

  const outcome = await prisma.$transaction(async (transaction) => {
    const existing = await transaction.order.findUnique({ where: { id: result.data.orderId } });
    if (!existing) return { error: "Order not found.", status: 404 as const };
    // Enforce the order workflow on the server, so staff cannot skip fulfillment steps.
    if (nextStatus[existing.status] !== result.data.status) {
      return {
        error: `An order cannot move from ${existing.status} to ${result.data.status}.`,
        status: 409 as const,
      };
    }

    // Cash on delivery is collected at the door, so delivery is also the moment of payment.
    const cashCollected = result.data.status === "delivered" && existing.paymentMethod === "cod";
    const changed = await transaction.order.updateMany({
      where: { id: existing.id, status: existing.status },
      data: { status: result.data.status, ...(cashCollected ? { paymentStatus: "paid" } : {}) },
    });
    if (changed.count !== 1) {
      return { error: "The order status changed. Refresh the list and try again.", status: 409 as const };
    }

    await recordOrderStatus(transaction, existing.id, result.data.status, user.id);
    const order = await transaction.order.findUnique({
      where: { id: existing.id },
      include: staffOrderInclude,
    });
    return { order };
  });

  if ("error" in outcome) return Response.json({ error: outcome.error }, { status: outcome.status });
  if (!outcome.order) return Response.json({ error: "Could not load the updated order." }, { status: 500 });
  const order = outcome.order;
  await sendOrderStatusNotice(order, order.user, request.url);
  return Response.json({ order });
}
