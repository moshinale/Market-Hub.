import { orderTrackingInclude, recordOrderStatus } from "@/backend/services/order-history";
import { releaseOrder } from "@/backend/services/order-release";
import { prisma } from "@/backend/database/prisma";
import { expireStripeCheckoutSession, refundStripePayment } from "@/backend/services/stripe-payments";

type CancelOptions = {
  // The signed-in person cancelling, saved in the order history.
  actorId: number;
  // Customers may only cancel their own orders; staff leave this out.
  userId?: number;
  // The order statuses this person is allowed to cancel from.
  allowedStatuses: string[];
};

// Customers and staff share this flow, so a paid card order is always refunded
// before it is marked cancelled and its stock is returned.
export async function cancelOrder(id: number, { actorId, userId, allowedStatuses }: CancelOptions) {
  const ownership = userId === undefined ? {} : { userId };
  const order = await prisma.order.findFirst({ where: { id, ...ownership } });
  if (!order) return { error: "Order not found.", status: 404 };

  const isCard = order.paymentMethod === "card";
  const isUnpaidCard = isCard && order.status === "awaiting_payment" && order.paymentStatus === "pending";
  const isPaidCard = isCard && order.status !== "awaiting_payment" && order.paymentStatus === "paid";
  if (!allowedStatuses.includes(order.status) || (isCard && !isUnpaidCard && !isPaidCard)) {
    return { error: "This order can no longer be cancelled at its current stage.", status: 409 };
  }
  if (isUnpaidCard && !order.checkoutSessionId) {
    return { error: "Secure checkout is still being prepared. Refresh the order page and try again.", status: 409 };
  }
  if (isPaidCard && !order.paymentIntentId) {
    return { error: "The payment record is incomplete, so this order cannot be refunded automatically.", status: 409 };
  }

  // Claim the order first so two requests cannot both refund or restock it.
  const originalStatus = order.status;
  const claimed = await prisma.order.updateMany({
    where: { id, status: originalStatus },
    data: { status: "cancellation_pending" },
  });
  if (claimed.count !== 1) {
    return { error: "This order changed while it was being cancelled. Refresh and try again.", status: 409 };
  }

  let refundPaymentStatus: "refunded" | "refund_pending" | "refund_failed" = "refund_pending";
  try {
    if (isUnpaidCard && order.checkoutSessionId) {
      await expireStripeCheckoutSession(order.checkoutSessionId, id);
    } else if (isPaidCard && order.paymentIntentId) {
      const refund = await refundStripePayment(order.paymentIntentId, id);
      refundPaymentStatus = refund.status === "succeeded"
        ? "refunded"
        : refund.status === "failed" || refund.status === "canceled"
          ? "refund_failed"
          : "refund_pending";
    }
  } catch (error) {
    // Stripe did not accept the request, so put the order back where it was.
    await prisma.order.updateMany({
      where: { id, status: "cancellation_pending" },
      data: { status: originalStatus },
    });
    console.error(`[cancel order ${id}] Payment cancellation failed:`, error instanceof Error ? error.message : "unknown error");
    const message = process.env.NODE_ENV === "development" && error instanceof Error
      ? error.message
      : isPaidCard
        ? "The refund could not be started. The order is unchanged; try again."
        : "The card checkout could not be closed. Refresh the order page and try again.";
    return { error: message, status: 502 };
  }

  const cancelled = await prisma.$transaction(async (transaction) => {
    const current = await transaction.order.findFirst({ where: { id, status: "cancellation_pending" }, include: { items: true } });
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

    await releaseOrder(transaction, current);
    await recordOrderStatus(transaction, id, "cancelled", actorId);
    return transaction.order.findUnique({ where: { id }, include: orderTrackingInclude });
  });
  if (cancelled) return { order: cancelled };

  // A Stripe expiry webhook may have completed the same cancellation first.
  // Return the persisted order so the client can render the final state safely.
  const latest = await prisma.order.findUnique({ where: { id }, include: orderTrackingInclude });
  if (latest?.status === "cancelled") return { order: latest };
  return { error: "The order changed while cancellation was processing. Refresh and check its latest status.", status: 409 };
}
