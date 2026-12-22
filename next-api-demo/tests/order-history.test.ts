import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as placeOrder } from "@/backend/api/orders/route";
import { GET as readOrder } from "@/backend/api/orders/[id]/route";
import { POST as cancelOwnOrder } from "@/backend/api/orders/[id]/cancel/route";
import { PATCH as updateOrderStatus } from "@/backend/api/staff/orders/route";
import { POST as stripeWebhook } from "@/backend/api/payments/stripe/webhook/route";
import { prisma } from "@/backend/database/prisma";
import { getCurrentUser } from "@/backend/auth/session";
import { createOrder, createProduct, createUser, jsonRequest, routeParams } from "./helpers";

vi.mock("@/backend/auth/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));

afterEach(() => { delete process.env.STRIPE_WEBHOOK_SECRET; });

const history = (orderId: number) => prisma.orderStatusEvent.findMany({ where: { orderId }, orderBy: { id: "asc" }, select: { status: true, actorId: true } });

function signedWebhook(event: object) {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
  const payload = JSON.stringify(event);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", "whsec_test").update(`${timestamp}.${payload}`).digest("hex");
  return stripeWebhook(new Request("http://localhost:3000/", { method: "POST", body: payload, headers: { "stripe-signature": `t=${timestamp},v1=${signature}` } }));
}

describe("order status history", () => {
  it("records who placed, moved, and cancelled an order", async () => {
    const customer = await createUser();
    const staff = await createUser("staff");
    const product = await createProduct();
    vi.mocked(getCurrentUser).mockResolvedValue(customer);
    const { order } = await (await placeOrder(jsonRequest("/", "POST", {
      shippingName: "Test Customer", shippingAddress: "1 Test Street", shippingCity: "Lahore",
      paymentMethod: "cod", items: [{ productId: product.id, quantity: 1 }],
    }))).json();
    vi.mocked(getCurrentUser).mockResolvedValue(staff);
    await updateOrderStatus(jsonRequest("/", "PATCH", { orderId: order.id, status: "confirmed" }));
    await updateOrderStatus(jsonRequest("/", "PATCH", { orderId: order.id, status: "cancelled" }));

    expect(await history(order.id)).toEqual([
      { status: "placed", actorId: customer.id },
      { status: "confirmed", actorId: staff.id },
      { status: "cancelled", actorId: staff.id },
    ]);
  });

  it("does not record a change that was refused", async () => {
    const customer = await createUser();
    const product = await createProduct();
    const order = await createOrder({ userId: customer.id, productId: product.id, status: "shipped" });
    vi.mocked(getCurrentUser).mockResolvedValue(customer);
    expect((await cancelOwnOrder(jsonRequest("/", "POST"), routeParams(order.id))).status).toBe(409);
    expect(await history(order.id)).toEqual([]);
  });

  it("shows staff names to staff but not to the customer", async () => {
    const customer = await createUser();
    const staff = await createUser("staff");
    const product = await createProduct();
    const order = await createOrder({ userId: customer.id, productId: product.id });
    vi.mocked(getCurrentUser).mockResolvedValue(staff);
    await updateOrderStatus(jsonRequest("/", "PATCH", { orderId: order.id, status: "confirmed" }));

    const asStaff = await (await readOrder(jsonRequest("/", "GET"), routeParams(order.id))).json();
    expect(asStaff.order.statusEvents[0].actor).toEqual({ name: staff.name });
    vi.mocked(getCurrentUser).mockResolvedValue(customer);
    const asCustomer = await (await readOrder(jsonRequest("/", "GET"), routeParams(order.id))).json();
    expect(Object.keys(asCustomer.order.statusEvents[0]).sort()).toEqual(["createdAt", "status"]);
  });

  it("records a Stripe payment once, even if the webhook is delivered twice", async () => {
    const customer = await createUser();
    const product = await createProduct();
    const order = await createOrder({ userId: customer.id, productId: product.id, status: "awaiting_payment", paymentMethod: "card", checkoutSessionId: "cs_test" });
    const event = { type: "checkout.session.completed", data: { object: {
      id: "cs_test", mode: "payment", payment_status: "paid", amount_total: 2000, currency: "usd", payment_intent: "pi_test",
      metadata: { orderId: String(order.id), userId: String(customer.id) },
    } } };
    expect((await signedWebhook(event)).status).toBe(200);
    expect((await signedWebhook(event)).status).toBe(200);
    expect(await history(order.id)).toEqual([{ status: "placed", actorId: null }]);
  });
});
