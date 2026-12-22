import { createHmac, timingSafeEqual } from "node:crypto";
import { getConfiguredAppOrigin } from "@/backend/services/email";

export type StripeLineItem = { title: string; unitPrice: number; quantity: number };
type StripeSession = { id: string; url: string | null };

export function isStripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && getConfiguredAppOrigin());
}

function requireSecret() {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new Error("Stripe is not configured. Set STRIPE_SECRET_KEY first.");
  return secret;
}

async function stripeRequest<T>(path: string, body: URLSearchParams, idempotencyKey?: string): Promise<T> {
  const secret = requireSecret();
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json().catch(() => null) as (T & { error?: { message?: string } }) | null;
  if (!response.ok || !data) {
    throw new Error(data?.error?.message || `The payment provider returned HTTP ${response.status}.`);
  }
  return data;
}

export async function createStripeCheckoutSession(input: {
  orderId: number;
  userId: number;
  email: string;
  items: StripeLineItem[];
  discount: number;
  deliveryFee: number;
}) {
  const baseUrl = getConfiguredAppOrigin();
  if (!baseUrl) throw new Error("Set APP_URL to a valid public URL (HTTPS in production) before enabling card checkout.");
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("success_url", `${baseUrl.replace(/\/$/, "")}/orders/${input.orderId}?payment=success`);
  form.set("cancel_url", `${baseUrl.replace(/\/$/, "")}/orders/${input.orderId}?payment=cancelled`);
  form.set("customer_email", input.email);
  form.set("client_reference_id", String(input.orderId));
  form.set("metadata[orderId]", String(input.orderId));
  form.set("metadata[userId]", String(input.userId));
  form.set("payment_intent_data[metadata][orderId]", String(input.orderId));

  for (const [index, item] of input.items.entries()) {
    form.set(`line_items[${index}][quantity]`, String(item.quantity));
    form.set(`line_items[${index}][price_data][currency]`, "usd");
    form.set(`line_items[${index}][price_data][unit_amount]`, String(Math.round(item.unitPrice * 100)));
    form.set(`line_items[${index}][price_data][product_data][name]`, item.title.slice(0, 250));
  }
  if (input.deliveryFee > 0) {
    const index = input.items.length;
    form.set(`line_items[${index}][quantity]`, "1");
    form.set(`line_items[${index}][price_data][currency]`, "usd");
    form.set(`line_items[${index}][price_data][unit_amount]`, String(Math.round(input.deliveryFee * 100)));
    form.set(`line_items[${index}][price_data][product_data][name]`, "Delivery");
  }

  if (input.discount > 0) {
    // Stripe has no negative line items, so the discount is sent as a single-use Stripe coupon.
    const coupon = new URLSearchParams({ amount_off: String(Math.round(input.discount * 100)), currency: "usd", duration: "once", max_redemptions: "1", name: "MarketHub coupon" });
    const { id } = await stripeRequest<{ id: string }>("coupons", coupon, `markethub-coupon-${input.orderId}`);
    form.set("discounts[0][coupon]", id);
  }

  const session = await stripeRequest<StripeSession>("checkout/sessions", form, `markethub-order-${input.orderId}`);
  if (!session.url) throw new Error("The payment provider did not return a checkout URL.");
  return session;
}

export async function expireStripeCheckoutSession(sessionId: string, orderId: number) {
  const body = new URLSearchParams();
  return stripeRequest<{ id: string; status: string }>(`checkout/sessions/${encodeURIComponent(sessionId)}/expire`, body, `markethub-expire-${orderId}`);
}

export async function refundStripePayment(paymentIntentId: string, orderId: number) {
  const body = new URLSearchParams();
  body.set("payment_intent", paymentIntentId);
  body.set("reason", "requested_by_customer");
  body.set("metadata[orderId]", String(orderId));
  return stripeRequest<{ id: string; status: string }>("refunds", body, `markethub-refund-${orderId}`);
}

export function verifyStripeSignature(rawBody: string, signatureHeader: string | null) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;
  const parts = signatureHeader.split(",").map((part) => part.split("=", 2));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value);
  if (!timestamp || signatures.length === 0 || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest();
  return signatures.some((value) => {
    if (!/^[a-f0-9]{64}$/i.test(value)) return false;
    const candidate = Buffer.from(value, "hex");
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  });
}
