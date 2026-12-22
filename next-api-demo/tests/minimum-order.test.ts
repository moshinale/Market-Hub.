import { describe, expect, it, vi } from "vitest";
import { POST as placeOrder } from "@/backend/api/orders/route";
import { PATCH as editOrder } from "@/backend/api/orders/[id]/route";
import { PATCH as editProduct } from "@/backend/api/admin/products/[id]/route";
import { prisma } from "@/backend/database/prisma";
import { getCurrentUser } from "@/backend/auth/session";
import { createOrder, createProduct, createUser, jsonRequest, routeParams } from "./helpers";

vi.mock("@/backend/auth/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));

const orderBody = (productId: number, quantity: number, shippingCity = "Lahore") => ({
  shippingName: "Test Customer", shippingAddress: "1 Test Street", shippingCity,
  paymentMethod: "cod", items: [{ productId, quantity }],
});

describe("minimum order quantity", () => {
  it("rejects checkout below the minimum and keeps the stock", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser());
    const product = await createProduct({ minimumOrderQuantity: 5, stock: 50 });

    const response = await placeOrder(jsonRequest("/api/orders", "POST", orderBody(product.id, 4)));

    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain("minimum order of 5");
    expect((await prisma.product.findUnique({ where: { id: product.id } }))?.stock).toBe(50);
    expect(await prisma.order.count()).toBe(0);
  });

  it("accepts checkout at the minimum", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser());
    const product = await createProduct({ minimumOrderQuantity: 5, stock: 50 });
    expect((await placeOrder(jsonRequest("/api/orders", "POST", orderBody(product.id, 5)))).status).toBe(201);
    expect((await prisma.product.findUnique({ where: { id: product.id } }))?.stock).toBe(45);
  });

  it("rejects editing an order down below the minimum", async () => {
    const customer = await createUser();
    vi.mocked(getCurrentUser).mockResolvedValue(customer);
    const product = await createProduct({ minimumOrderQuantity: 5 });
    const order = await createOrder({ userId: customer.id, productId: product.id, quantity: 6 });
    const response = await editOrder(jsonRequest("/", "PATCH", orderBody(product.id, 4)), routeParams(order.id));
    expect(response.status).toBe(409);
  });

  it("still lets an older below-minimum order change its address", async () => {
    const customer = await createUser();
    vi.mocked(getCurrentUser).mockResolvedValue(customer);
    const product = await createProduct({ minimumOrderQuantity: 5 });
    const order = await createOrder({ userId: customer.id, productId: product.id, quantity: 1 });
    const response = await editOrder(jsonRequest("/", "PATCH", orderBody(product.id, 1, "Karachi")), routeParams(order.id));
    expect(response.status).toBe(200);
    expect((await prisma.order.findUnique({ where: { id: order.id } }))?.shippingCity).toBe("Karachi");
  });

  it("can be changed by an admin", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser("admin"));
    const product = await createProduct({ minimumOrderQuantity: 48 });
    expect((await editProduct(jsonRequest("/", "PATCH", { minimumOrderQuantity: 2 }), routeParams(product.id))).status).toBe(200);
    expect((await prisma.product.findUnique({ where: { id: product.id } }))?.minimumOrderQuantity).toBe(2);
  });
});
