import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH as updateOrderStatus } from "@/backend/api/staff/orders/route";
import { POST as cancelOwnOrder } from "@/backend/api/orders/[id]/cancel/route";
import { prisma } from "@/backend/database/prisma";
import { getCurrentUser } from "@/backend/auth/session";
import { createOrder, createProduct, createUser, jsonRequest, routeParams } from "./helpers";

vi.mock("@/backend/auth/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));

const fetchMock = vi.fn();
const setStatus = (orderId: number, status: string) =>
  updateOrderStatus(jsonRequest("/api/staff/orders", "PATCH", { orderId, status }));

beforeEach(() => {
  process.env.STRIPE_SECRET_KEY = "sk_test_placeholder";
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  delete process.env.STRIPE_SECRET_KEY;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function paidCardOrder(status: string) {
  const customer = await createUser("customer");
  const staff = await createUser("staff");
  const product = await createProduct({ stock: 8 });
  const order = await createOrder({
    userId: customer.id, productId: product.id, quantity: 2, status,
    paymentMethod: "card", paymentStatus: "paid", paymentIntentId: "pi_test",
  });
  return { customer, staff, product, order };
}

describe("cancelling a paid card order", () => {
  it.each(["placed", "confirmed", "processing"])("lets staff refund a %s order and returns its stock", async (status) => {
    const { staff, product, order } = await paidCardOrder(status);
    vi.mocked(getCurrentUser).mockResolvedValue(staff);
    fetchMock.mockResolvedValue(Response.json({ id: "re_test", status: "succeeded" }));

    const response = await setStatus(order.id, "cancelled");

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.stripe.com/v1/refunds");
    expect(String(fetchMock.mock.calls[0][1].body)).toContain("payment_intent=pi_test");
    expect(await prisma.order.findUnique({ where: { id: order.id } })).toMatchObject({ status: "cancelled", paymentStatus: "refunded" });
    expect((await prisma.product.findUnique({ where: { id: product.id } }))?.stock).toBe(10);
  });

  it("leaves the order and stock unchanged when Stripe rejects the refund", async () => {
    const { staff, product, order } = await paidCardOrder("confirmed");
    vi.mocked(getCurrentUser).mockResolvedValue(staff);
    fetchMock.mockResolvedValue(Response.json({ error: { message: "No such payment" } }, { status: 400 }));

    expect((await setStatus(order.id, "cancelled")).status).toBe(502);
    expect(await prisma.order.findUnique({ where: { id: order.id } })).toMatchObject({ status: "confirmed", paymentStatus: "paid" });
    expect((await prisma.product.findUnique({ where: { id: product.id } }))?.stock).toBe(8);
  });

  it("does not refund an order that has already shipped", async () => {
    const { staff, order } = await paidCardOrder("shipped");
    vi.mocked(getCurrentUser).mockResolvedValue(staff);

    expect((await setStatus(order.id, "cancelled")).status).toBe(409);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lets customers cancel only before staff confirm the order", async () => {
    const confirmed = await paidCardOrder("confirmed");
    vi.mocked(getCurrentUser).mockResolvedValue(confirmed.customer);
    expect((await cancelOwnOrder(jsonRequest("/", "POST"), routeParams(confirmed.order.id))).status).toBe(409);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not let a customer cancel somebody else's order", async () => {
    const { order } = await paidCardOrder("placed");
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser("customer"));
    expect((await cancelOwnOrder(jsonRequest("/", "POST"), routeParams(order.id))).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("cash on delivery", () => {
  async function cashOrder(status: string) {
    const customer = await createUser("customer");
    const product = await createProduct({ stock: 8 });
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser("staff"));
    return { product, order: await createOrder({ userId: customer.id, productId: product.id, quantity: 2, status }) };
  }

  it("is marked paid when the order is delivered", async () => {
    const { order } = await cashOrder("shipped");
    expect((await setStatus(order.id, "delivered")).status).toBe(200);
    expect(await prisma.order.findUnique({ where: { id: order.id } })).toMatchObject({ status: "delivered", paymentStatus: "paid" });
  });

  it("stays unpaid before delivery", async () => {
    const { order } = await cashOrder("processing");
    expect((await setStatus(order.id, "shipped")).status).toBe(200);
    expect((await prisma.order.findUnique({ where: { id: order.id } }))?.paymentStatus).toBe("pending");
  });

  it("returns stock without contacting Stripe when staff cancel", async () => {
    const { order, product } = await cashOrder("confirmed");
    expect((await setStatus(order.id, "cancelled")).status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await prisma.product.findUnique({ where: { id: product.id } }))?.stock).toBe(10);
  });

  it("cannot skip a fulfillment step", async () => {
    const { order } = await cashOrder("placed");
    expect((await setStatus(order.id, "delivered")).status).toBe(409);
  });
});
