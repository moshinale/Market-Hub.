import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { z } from "zod";
import { sendOrderStatusNotice } from "@/lib/order-notifications";

const statusSchema = z.object({
  orderId: z.coerce.number().int().positive(),
  status: z.enum(["confirmed", "processing", "shipped", "delivered", "cancelled"]),
});

const nextStatuses: Record<string, string[]> = {
  placed: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
};

async function staffUser() {
  const user = await getCurrentUser();
  return user && (user.role === "staff" || user.role === "admin") ? user : null;
}

export async function GET(request: Request) {
  const user = await staffUser();
  if (!user) return Response.json({ error: "Staff access is required." }, { status: 403 });

  const search = new URL(request.url).searchParams.get("search")?.trim().slice(0, 254) ?? "";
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
    include: { items: true, user: { select: { name: true, email: true } } },
  });
  return Response.json({ orders });
}

export async function PATCH(request: Request) {
  const user = await staffUser();
  if (!user) return Response.json({ error: "Staff access is required." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const result = statusSchema.safeParse(body);
  if (!result.success) {
    return Response.json({ error: "Choose a valid next order status." }, { status: 400 });
  }

  const outcome = await prisma.$transaction(async (transaction) => {
    const existing = await transaction.order.findUnique({
      where: { id: result.data.orderId },
      include: { items: true },
    });
    if (!existing) return { error: "Order not found.", status: 404 as const };
    if (result.data.status === "cancelled" && existing.paymentMethod === "card" && existing.paymentStatus === "paid") {
      return { error: "Paid card orders must be cancelled from the customer's tracking page so Stripe can issue the refund.", status: 409 as const };
    }
    // Enforce the order workflow on the server, so staff cannot skip fulfillment steps.
    if (!nextStatuses[existing.status]?.includes(result.data.status)) {
      return {
        error: `An order cannot move from ${existing.status} to ${result.data.status}.`,
        status: 409 as const,
      };
    }

    const changed = await transaction.order.updateMany({
      where: { id: existing.id, status: existing.status },
      data: { status: result.data.status },
    });
    if (changed.count !== 1) {
      return { error: "The order status changed. Refresh the list and try again.", status: 409 as const };
    }

    if (result.data.status === "cancelled") {
      // Cancelled orders return their reserved items to the available inventory.
      for (const item of existing.items) {
        if (!item.inventoryReserved) continue;
        await transaction.product.updateMany({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        });
        await transaction.orderItem.update({ where: { id: item.id }, data: { inventoryReserved: false } });
      }
    }

    const order = await transaction.order.findUnique({
      where: { id: existing.id },
      include: { items: true, user: { select: { name: true, email: true } } },
    });
    return { order };
  });

  if ("error" in outcome) return Response.json({ error: outcome.error }, { status: outcome.status });
  if (!outcome.order) return Response.json({ error: "Could not load the updated order." }, { status: 500 });
  const order = outcome.order;
  await sendOrderStatusNotice(order, order.user, request.url);
  return Response.json({ order });
}
