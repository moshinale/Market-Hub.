import { prisma } from "@/backend/database/prisma";
import { removeFromSavedCart } from "@/backend/services/cart";
import { recordOrderStatus } from "@/backend/services/order-history";
import { sendOrderConfirmation } from "@/backend/services/order-notifications";
import { releaseOrder } from "@/backend/services/order-release";
import { verifyStripeSignature } from "@/backend/services/stripe-payments";

type CheckoutSessionEvent = {
  id?: string;
  mode?: string;
  status?: string;
  payment_status?: string;
  amount_total?: number | null;
  currency?: string | null;
  payment_intent?: string | { id: string } | null;
  metadata?: { orderId?: string; userId?: string } | null;
};

export async function POST(request: Request) {
  // Read the raw body because Stripe signs the exact bytes it sends.
  const payload = await request.text();
  // Never trust the browser's success redirect to mark an order as paid.
  if (!verifyStripeSignature(payload, request.headers.get("stripe-signature"))) {
    return Response.json({ error: "Invalid payment webhook signature." }, { status: 400 });
  }

  let event: { type?: string; data?: { object?: CheckoutSessionEvent } };
  try {
    event = JSON.parse(payload) as typeof event;
  } catch {
    return Response.json({ error: "Invalid payment event payload." }, { status: 400 });
  }
  const session = event.data?.object;
  if (!session?.id) return Response.json({ received: true });

  if (event.type === "refund.created" || event.type === "refund.updated" || event.type === "refund.failed") {
    const paymentIntentId = typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;
    if (!paymentIntentId) return Response.json({ received: true });

    const status = session.status === "succeeded"
      ? "refunded"
      : session.status === "failed" || session.status === "canceled"
        ? "refund_failed"
        : "refund_pending";
    await prisma.order.updateMany({
      where: {
        paymentIntentId,
        paymentMethod: "card",
        status: { in: ["cancellation_pending", "cancelled"] },
        paymentStatus: { in: ["paid", "refund_pending", "refunded", "refund_failed"] },
      },
      data: { paymentStatus: status },
    });
    return Response.json({ received: true });
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    if (session.payment_status !== "paid" || session.mode !== "payment") return Response.json({ received: true });
    const orderId = Number(session.metadata?.orderId);
    const userId = Number(session.metadata?.userId);
    if (!Number.isSafeInteger(orderId) || !Number.isSafeInteger(userId)) {
      return Response.json({ error: "The paid checkout did not include a valid order reference." }, { status: 400 });
    }

    const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true, user: { select: { id: true, name: true, email: true } } } });
    if (!order || order.paymentMethod !== "card" || order.userId !== userId) {
      return Response.json({ error: "The paid checkout does not match a card order." }, { status: 400 });
    }
    // Stripe can deliver the event very quickly. Returning a retryable response
    // until our order row has the session ID prevents losing that first event.
    if (!order.checkoutSessionId) return Response.json({ error: "Checkout is still being attached to the order." }, { status: 409 });
    if (order.checkoutSessionId !== session.id) return Response.json({ error: "The checkout session does not match this order." }, { status: 400 });
    const expectedAmount = Math.round(order.total * 100);
    if (session.amount_total !== expectedAmount || session.currency?.toLowerCase() !== "usd") {
      console.error(`[stripe webhook] Amount or currency mismatch for order ${order.id}.`);
      return Response.json({ error: "The payment total does not match the saved order." }, { status: 400 });
    }
    if (order.paymentStatus === "paid" && order.status === "placed") return Response.json({ received: true });
    if (!["awaiting_payment", "cancellation_pending"].includes(order.status) || order.paymentStatus !== "pending") {
      return Response.json({ received: true });
    }

    const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
    const confirmed = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.order.updateMany({
        where: { id: order.id, status: { in: ["awaiting_payment", "cancellation_pending"] }, paymentStatus: "pending" },
        data: { status: "placed", paymentStatus: "paid", checkoutSessionId: session.id, paymentIntentId },
      });
      if (updated.count !== 1) return false;
      await recordOrderStatus(transaction, order.id, "placed");
      await removeFromSavedCart(transaction, order.userId, order.items);
      return true;
    });
    if (confirmed) {
      await sendOrderConfirmation({ ...order, status: "placed" }, order.user, process.env.APP_URL || request.url);
    }
    return Response.json({ received: true });
  }

  if (event.type === "checkout.session.expired") {
    const orderId = Number(session.metadata?.orderId);
    if (!Number.isSafeInteger(orderId)) return Response.json({ received: true });
    const linkedOrder = await prisma.order.findFirst({
      where: { id: orderId, paymentMethod: "card" },
      select: { id: true, checkoutSessionId: true },
    });
    if (!linkedOrder) return Response.json({ received: true });
    if (!linkedOrder.checkoutSessionId) return Response.json({ error: "Checkout is still being attached to the order." }, { status: 409 });
    if (linkedOrder.checkoutSessionId !== session.id) return Response.json({ error: "The checkout session does not match this order." }, { status: 400 });
    await prisma.$transaction(async (transaction) => {
      const order = await transaction.order.findFirst({ where: { id: orderId, paymentMethod: "card", status: "awaiting_payment" }, include: { items: true } });
      if (!order) return;
      const changed = await transaction.order.updateMany({
        where: { id: order.id, status: "awaiting_payment", paymentStatus: "pending" },
        data: { status: "cancelled", paymentStatus: "expired", checkoutSessionId: session.id },
      });
      if (changed.count !== 1) return;
      await releaseOrder(transaction, order);
      await recordOrderStatus(transaction, order.id, "cancelled");
    });
  }

  return Response.json({ received: true });
}
