import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as createCoupon } from "@/backend/api/admin/coupons/route";
import { POST as checkCoupon } from "@/backend/api/coupons/check/route";
import { POST as placeOrder } from "@/backend/api/orders/route";
import { PATCH as editOrder } from "@/backend/api/orders/[id]/route";
import { POST as cancelOwnOrder } from "@/backend/api/orders/[id]/cancel/route";
import { POST as stripeWebhook } from "@/backend/api/payments/stripe/webhook/route";
import { prisma } from "@/backend/database/prisma";
import { getCurrentUser } from "@/backend/auth/session";
import { createProduct, createUser, jsonRequest, routeParams } from "./helpers";

vi.mock("@/backend/auth/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));

const stripeSettings = { STRIPE_SECRET_KEY: "sk_test_placeholder", STRIPE_WEBHOOK_SECRET: "whsec_test", APP_URL: "http://localhost:3000" };
afterEach(() => {
  for (const name of Object.keys(stripeSettings)) delete process.env[name];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function signIn(role: "customer" | "admin" = "customer") {
  const user = await createUser(role);
  vi.mocked(getCurrentUser).mockResolvedValue(user);
  return user;
}
const coupon = (data: object = {}) => prisma.coupon.create({ data: { code: "SAVE10", type: "percent", value: 10, ...data } });
const orderBody = (productId: number, quantity: number, extra: object = {}) => ({
  shippingName: "Test Customer", shippingAddress: "1 Test Street", shippingCity: "Lahore",
  paymentMethod: "cod", items: [{ productId, quantity }], couponCode: "save10", ...extra,
});
const order = (productId: number, quantity: number, extra?: object) => placeOrder(jsonRequest("/", "POST", orderBody(productId, quantity, extra)));
const usedCount = async () => (await prisma.coupon.findFirst())?.usedCount;

describe("coupons at checkout", () => {
  it("take the discount off the order and count one use", async () => {
    await signIn();
    await coupon();
    const product = await createProduct({ price: 20 });
    const preview = await checkCoupon(jsonRequest("/", "POST", { code: " save10 ", items: [{ productId: product.id, quantity: 5 }] }));
    expect(await preview.json()).toEqual({ code: "SAVE10", discount: 10 });
    expect(await usedCount()).toBe(0);

    const saved = (await (await order(product.id, 5)).json()).order;
    expect(saved).toMatchObject({ total: 90, discount: 10, couponCode: "SAVE10" });
    expect(await usedCount()).toBe(1);
  });

  it("never take off more than the items cost, and keep the delivery fee", async () => {
    await signIn();
    await coupon({ type: "fixed", value: 500 });
    const product = await createProduct({ price: 20 });
    expect((await (await order(product.id, 1)).json()).order).toMatchObject({ discount: 20, total: 5.99 });
  });

  it.each([
    ["is switched off", { isActive: false }, "not valid"],
    ["has expired", { expiresAt: new Date(Date.now() - 1000) }, "expired"],
    ["is used up", { maxUses: 1, usedCount: 1 }, "fully used"],
    ["needs a larger order", { minimumSubtotal: 100 }, "at least $100.00"],
  ])("are refused when the coupon %s, without taking any stock", async (_name, data, message) => {
    await signIn();
    await coupon(data);
    const product = await createProduct({ stock: 10 });
    const response = await order(product.id, 1);
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain(message);
    expect((await prisma.product.findUnique({ where: { id: product.id } }))?.stock).toBe(10);
    expect(await prisma.order.count()).toBe(0);
  });

  it("work once per customer, and again if that order is cancelled", async () => {
    await signIn();
    await coupon();
    const product = await createProduct();
    const first = (await (await order(product.id, 1)).json()).order;
    expect((await order(product.id, 1)).status).toBe(409);
    expect((await cancelOwnOrder(jsonRequest("/", "POST"), routeParams(first.id))).status).toBe(200);
    expect(await usedCount()).toBe(0);
    expect((await order(product.id, 1)).status).toBe(201);
  });

  it("give the last use to only one of two customers", async () => {
    await coupon({ maxUses: 1 });
    const product = await createProduct();
    await signIn();
    const first = order(product.id, 1);
    await signIn();
    const second = order(product.id, 1);
    expect((await Promise.all([first, second])).map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await usedCount()).toBe(1);
  });

  it("recalculate the discount when the order is edited", async () => {
    await signIn();
    await coupon({ minimumSubtotal: 60 });
    const product = await createProduct({ price: 20 });
    const saved = (await (await order(product.id, 5)).json()).order;
    const edited = await editOrder(jsonRequest("/", "PATCH", orderBody(product.id, 4)), routeParams(saved.id));
    expect((await edited.json()).order).toMatchObject({ discount: 8, total: 72 });
    expect((await editOrder(jsonRequest("/", "PATCH", orderBody(product.id, 1)), routeParams(saved.id))).status).toBe(409);
    expect((await prisma.order.findUnique({ where: { id: saved.id } }))?.total).toBe(72);
  });
});

describe("coupons with Stripe", () => {
  async function cardOrder(stripe: (url: string) => Response) {
    Object.assign(process.env, stripeSettings);
    const fetchMock = vi.fn(async (url: string, options: RequestInit) => { void options; return stripe(url); });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const customer = await signIn();
    await coupon();
    const product = await createProduct({ price: 20 });
    await prisma.cartItem.create({ data: { userId: customer.id, productId: product.id, quantity: 2 } });
    return { customer, product, fetchMock, response: await order(product.id, 2, { paymentMethod: "card" }) };
  }
  const working = (url: string) => Response.json(url.endsWith("/coupons") ? { id: "co_test" } : { id: "cs_test", url: "https://checkout.stripe.example/" });

  it("charge the same discounted amount that the order shows", async () => {
    const { customer, product, fetchMock, response } = await cardOrder(working);
    const saved = (await response.json()).order;
    expect(saved).toMatchObject({ discount: 4, total: 41.99 });
    const [couponCall, sessionCall] = fetchMock.mock.calls.map(([, options]) => new URLSearchParams(String(options.body)));
    expect(couponCall.get("amount_off")).toBe("400");
    expect(sessionCall.get("discounts[0][coupon]")).toBe("co_test");
    // Items plus delivery minus the discount is what Stripe charges, and what the webhook must match.
    const lines = [0, 1].map((index) => Number(sessionCall.get(`line_items[${index}][quantity]`)) * Number(sessionCall.get(`line_items[${index}][price_data][unit_amount]`)));
    const charged = lines[0] + lines[1] - 400;
    expect(charged).toBe(4199);
    expect(await prisma.cartItem.count()).toBe(1);

    const payload = JSON.stringify({ type: "checkout.session.completed", data: { object: {
      id: "cs_test", mode: "payment", payment_status: "paid", amount_total: charged, currency: "usd", payment_intent: "pi_test",
      metadata: { orderId: String(saved.id), userId: String(customer.id) },
    } } });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", "whsec_test").update(`${timestamp}.${payload}`).digest("hex");
    const paid = await stripeWebhook(new Request("http://localhost:3000/", { method: "POST", body: payload, headers: { "stripe-signature": `t=${timestamp},v1=${signature}` } }));
    expect(paid.status).toBe(200);
    expect(await prisma.order.findUnique({ where: { id: saved.id } })).toMatchObject({ status: "placed", paymentStatus: "paid" });
    expect(await prisma.cartItem.count()).toBe(0);
    expect((await prisma.product.findUnique({ where: { id: product.id } }))?.stock).toBe(98);
  });

  it("give back the coupon, stock, and cart when Stripe cannot start", async () => {
    const { product, response } = await cardOrder(() => Response.json({ error: { message: "Unavailable" } }, { status: 500 }));
    expect(response.status).toBe(502);
    expect(await usedCount()).toBe(0);
    expect((await prisma.product.findUnique({ where: { id: product.id } }))?.stock).toBe(100);
    expect(await prisma.cartItem.count()).toBe(1);
  });
});

describe("creating coupons", () => {
  const create = (body: object) => createCoupon(jsonRequest("/", "POST", { code: "welcome", type: "percent", value: 15, ...body }));

  it("saves an uppercase code that works through its last day", async () => {
    await signIn("admin");
    expect((await create({ lastDay: "2099-05-10" })).status).toBe(201);
    expect(await prisma.coupon.findFirst()).toMatchObject({ code: "WELCOME", expiresAt: new Date("2099-05-11T00:00:00Z") });
    expect((await create({})).status).toBe(409);
  });

  it("refuses impossible coupons and anyone who is not an admin", async () => {
    await signIn("admin");
    expect((await create({ value: 101 })).status).toBe(400);
    expect((await create({ value: 0 })).status).toBe(400);
    expect((await create({ code: "a b" })).status).toBe(400);
    expect((await create({ lastDay: "2020-01-01" })).status).toBe(400);
    await signIn();
    expect((await create({})).status).toBe(403);
  });
});
