import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { expireStripeCheckoutSession, refundStripePayment } from "@/lib/stripe-payments";

type CancelRouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: CancelRouteContext) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to cancel this order." }, { status: 401 });
  const { id: idText } = await context.params;
  const id = Number(idText);
  if (!Number.isSafeInteger(id) || id < 1) {
    return Response.json({ error: "A valid order ID is required." }, { status: 400 });
  }

  const order = await prisma.order.findFirst({ where: { id, userId: user.id }, include: { items: true } });
  if (!order) return Response.json({ error: "Order not found." }, { status: 404 });
  const isUnpaidCard = order.paymentMethod === "card" && order.status === "awaiting_payment" && order.paymentStatus === "pending";
  const isPaidCard = order.paymentMethod === "card" && order.status === "placed" && order.paymentStatus === "paid";
  const canCancelCod = order.paymentMethod !== "card" && order.status === "placed";
  if (!isUnpaidCard && !isPaidCard && !canCancelCod) {
    return Response.json({ error: "Only orders that have not entered fulfillment can be cancelled." }, { status: 409 });
  }
  if (isUnpaidCard && !order.checkoutSessionId) {
    return Response.json({ error: "Secure checkout is still being prepared. Refresh the order page and try again." }, { status: 409 });
  }
  if (isPaidCard && !order.paymentIntentId) {
    return Response.json({ error: "The payment record is incomplete. Contact the store before cancelling this order." }, { status: 409 });
  }

  const originalStatus = order.status;
  const claimed = await prisma.order.updateMany({
    where: { id, userId: user.id, status: originalStatus },
    data: { status: "cancellation_pending" },
  });
  if (claimed.count !== 1) return Response.json({ error: "This order changed while it was being cancelled. Refresh and try again." }, { status: 409 });

  let refundPaymentStatus: "refunded" | "refund_pending" | "refund_failed" = "refund_pending";
  try {
    if (isUnpaidCard && order.checkoutSessionId) {
      await expireStripeCheckoutSession(order.checkoutSessionId, order.id);
    } else if (isPaidCard && order.paymentIntentId) {
      const refund = await refundStripePayment(order.paymentIntentId, order.id);
      refundPaymentStatus = refund.status === "succeeded"
        ? "refunded"
        : refund.status === "failed" || refund.status === "canceled"
          ? "refund_failed"
          : "refund_pending";
    }
  } catch (error) {
    await prisma.order.updateMany({
      where: { id, userId: user.id, status: "cancellation_pending" },
      data: { status: originalStatus },
    });
    console.error(`[POST /api/orders/${id}/cancel] Payment cancellation failed:`, error instanceof Error ? error.message : "unknown error");
    const message = process.env.NODE_ENV === "development" && error instanceof Error
      ? error.message
      : isPaidCard ? "The refund could not be started. Your order is unchanged; try again or contact the store." : "The card checkout could not be closed. Refresh the order page and try again.";
    return Response.json({ error: message }, { status: 502 });
  }

  const result = await prisma.$transaction(async (transaction) => {
    const current = await transaction.order.findFirst({ where: { id, userId: user.id, status: "cancellation_pending" }, include: { items: true } });
    if (!current) return null;
    const refundAlreadySettled = current.paymentStatus === "refunded" || current.paymentStatus === "refund_failed";
    await transaction.order.update({
      where: { id },
      data: {
        status: "cancelled",
        ...(isUnpaidCard ? { paymentStatus: "expired" } : {}),
        ...(isPaidCard ? { paymentStatus: refundAlreadySettled ? current.paymentStatus : refundPaymentStatus } : {}),
      },
    });

    for (const item of current.items) {
      if (!item.inventoryReserved) continue;
      await transaction.product.updateMany({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
      await transaction.orderItem.update({ where: { id: item.id }, data: { inventoryReserved: false } });
    }

    return transaction.order.findUnique({ where: { id }, include: { items: true } });
  });

  if (!result) {
    // A Stripe expiry webhook may have completed the same cancellation first.
    // Return the persisted order so the client can render the final state safely.
    const latest = await prisma.order.findFirst({ where: { id, userId: user.id }, include: { items: true } });
    if (latest?.status === "cancelled") return Response.json({ order: latest });
    return Response.json({ error: "The order changed while cancellation was processing. Refresh and check its latest status." }, { status: 409 });
  }
  return Response.json({ order: result });
}
