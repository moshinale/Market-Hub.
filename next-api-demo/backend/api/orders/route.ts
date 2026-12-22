import { prisma } from "@/backend/database/prisma";
import { getCurrentUser } from "@/backend/auth/session";
import { claimCoupon, CouponError, findUsableCoupon, getCouponDiscount } from "@/backend/services/coupons";
import { recordOrderStatus } from "@/backend/services/order-history";
import { removeFromSavedCart } from "@/backend/services/cart";
import { sendOrderConfirmation } from "@/backend/services/order-notifications";
import { releaseOrder } from "@/backend/services/order-release";
import { createStripeCheckoutSession, expireStripeCheckoutSession, isStripeConfigured } from "@/backend/services/stripe-payments";
import {
  createTrackingCode,
  getPricedOrderItems,
  InsufficientStockError,
  ProductServiceError,
  reserveProductStock,
} from "@/backend/services/order-checkout";
import { orderInputSchema } from "@/shared/order-input";
import { getOrderTotals } from "@/shared/order-totals";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to view orders." }, { status: 401 });

  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { items: true },
  });

  return Response.json({ orders });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: "Sign in to place an order." }, { status: 401 });
    // Customer pages are role-protected too; this server check also blocks direct API calls by staff or admins.
    if (user.role !== "customer") {
      return Response.json({ error: "Only customer accounts can place orders." }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    // Accept product IDs and quantities only; the server loads prices and totals from SQLite.
    const result = orderInputSchema.safeParse(body);
    if (!result.success) {
      return Response.json(
        { error: result.error.issues[0]?.message ?? "Check your delivery details and cart." },
        { status: 400 }
      );
    }

    if (result.data.paymentMethod === "card_demo") {
      return Response.json({ error: "The demo card option has been removed. Choose cash on delivery or secure card checkout." }, { status: 400 });
    }
    if (result.data.paymentMethod === "card" && !isStripeConfigured()) {
      return Response.json({ error: "Secure card checkout is not configured yet. Choose cash on delivery or add the Stripe settings to the server." }, { status: 503 });
    }

    let order;
    try {
      // Price the order, reserve stock, and save the order as one atomic operation.
      order = await prisma.$transaction(async (transaction) => {
        const items = await getPricedOrderItems(result.data.items, transaction);
        await reserveProductStock(transaction, items);

        const coupon = result.data.couponCode ? await findUsableCoupon(result.data.couponCode, user.id, transaction) : null;
        const discount = coupon ? getCouponDiscount(coupon, getOrderTotals(items).subtotal) : 0;
        if (coupon) await claimCoupon(coupon, transaction);
        const { total } = getOrderTotals(items, discount);
        // Stripe does not accept card payments below 50 cents.
        if (result.data.paymentMethod === "card" && total < 0.5) {
          throw new CouponError("This order is too small for card payment. Choose cash on delivery.");
        }

        const created = await transaction.order.create({
          data: {
            userId: user.id,
            status: result.data.paymentMethod === "card" ? "awaiting_payment" : "placed",
            total,
            discount,
            couponCode: coupon?.code ?? null,
            paymentMethod: result.data.paymentMethod,
            trackingCode: createTrackingCode(),
            shippingName: result.data.shippingName,
            shippingAddress: result.data.shippingAddress,
            shippingCity: result.data.shippingCity,
            items: { create: items.map((item) => ({ ...item, inventoryReserved: true })) },
          },
          include: { items: true },
        });
        await recordOrderStatus(transaction, created.id, created.status, user.id);
        // Card orders keep the saved cart until Stripe confirms the payment.
        if (created.status === "placed") await removeFromSavedCart(transaction, user.id, items);
        return created;
      });
    } catch (error) {
      if (error instanceof InsufficientStockError || error instanceof ProductServiceError || error instanceof CouponError) {
        return Response.json({ error: error.message }, { status: 409 });
      }
      throw error;
    }

    if (order.paymentMethod === "card") {
      let createdSessionId: string | null = null;
      try {
        // Stripe receives server-priced lines; the browser is redirected to Stripe's hosted page.
        const { delivery } = getOrderTotals(order.items, order.discount);
        const session = await createStripeCheckoutSession({
          orderId: order.id,
          userId: user.id,
          email: user.email,
          items: order.items,
          discount: order.discount,
          deliveryFee: delivery,
        });
        createdSessionId = session.id;
        const updated = await prisma.order.update({ where: { id: order.id }, data: { checkoutSessionId: session.id }, include: { items: true } });
        return Response.json({ order: updated, checkoutUrl: session.url }, { status: 201 });
      } catch (error) {
        if (createdSessionId) {
          await expireStripeCheckoutSession(createdSessionId, order.id).catch(() => undefined);
        }
        await prisma.$transaction(async (transaction) => {
          const stillPending = await transaction.order.updateMany({
            where: { id: order.id, status: "awaiting_payment" },
            data: { status: "cancelled", paymentStatus: "failed" },
          });
          if (stillPending.count !== 1) return;
          await releaseOrder(transaction, order);
          await recordOrderStatus(transaction, order.id, "cancelled");
        });
        console.error("[POST /api/orders] Could not start Stripe checkout:", error instanceof Error ? error.message : "unknown error");
        const message = process.env.NODE_ENV === "development" && error instanceof Error
          ? error.message
          : "Secure card checkout could not be started. Your stock has been released; try again or choose cash on delivery.";
        return Response.json({ error: message }, { status: 502 });
      }
    }

    await sendOrderConfirmation(order, { name: user.name, email: user.email }, request.url);
    return Response.json({ order }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/orders] Failed to create order:", error);
    const message = process.env.NODE_ENV === "development" && error instanceof Error
      ? `Order could not be saved: ${error.message}`
      : "Order could not be saved. Check the app server logs and try again.";
    return Response.json({ error: message }, { status: 500 });
  }
}
