import { describe, expect, it, vi } from "vitest";
import { GET as readCart, POST as mergeCart, PUT as saveLine } from "@/backend/api/cart/route";
import { POST as placeOrder } from "@/backend/api/orders/route";
import { POST as postReview } from "@/backend/api/products/[id]/reviews/route";
import { DELETE as deleteReview } from "@/backend/api/reviews/[id]/route";
import { DELETE as unsaveProduct, PUT as saveProduct } from "@/backend/api/wishlist/[productId]/route";
import { prisma } from "@/backend/database/prisma";
import { getActiveProductById } from "@/backend/services/products";
import { getReviews } from "@/backend/services/reviews";
import { getCurrentUser } from "@/backend/auth/session";
import { createOrder, createProduct, createUser, jsonRequest, routeParams } from "./helpers";

vi.mock("@/backend/auth/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));

async function signIn(role: "customer" | "staff" | "admin" = "customer") {
  const user = await createUser(role);
  vi.mocked(getCurrentUser).mockResolvedValue(user);
  return user;
}

describe("saved cart", () => {
  const quantities = async () => (await (await readCart()).json()).lines.map((line: { id: number; quantity: number }) => [line.id, line.quantity]);
  const save = (productId: number, quantity: number) => saveLine(jsonRequest("/", "PUT", { productId, quantity }));

  it("adds, changes, and removes products", async () => {
    await signIn();
    const product = await createProduct();
    await save(product.id, 2);
    await save(product.id, 5);
    expect(await quantities()).toEqual([[product.id, 5]]);
    await save(product.id, 0);
    expect(await quantities()).toEqual([]);
  });

  it("always shows the current price", async () => {
    await signIn();
    const product = await createProduct({ price: 20 });
    await save(product.id, 1);
    await prisma.product.update({ where: { id: product.id }, data: { price: 35 } });
    expect((await (await readCart()).json()).lines[0].price).toBe(35);
  });

  it("merges a guest cart without doubling it when sent twice", async () => {
    await signIn();
    const kept = await createProduct();
    const added = await createProduct();
    const archived = await createProduct({ isActive: false });
    await save(kept.id, 4);
    const items = [{ productId: kept.id, quantity: 2 }, { productId: added.id, quantity: 3 }, { productId: archived.id, quantity: 1 }];
    await mergeCart(jsonRequest("/", "POST", { items }));
    await mergeCart(jsonRequest("/", "POST", { items }));
    expect(await quantities()).toEqual([[kept.id, 4], [added.id, 3]]);
  });

  it("removes only the ordered products after checkout", async () => {
    await signIn();
    const ordered = await createProduct();
    const later = await createProduct();
    await save(ordered.id, 1);
    await save(later.id, 1);
    const response = await placeOrder(jsonRequest("/", "POST", {
      shippingName: "Test Customer", shippingAddress: "1 Test Street", shippingCity: "Lahore",
      paymentMethod: "cod", items: [{ productId: ordered.id, quantity: 1 }],
    }));
    expect(response.status).toBe(201);
    expect(await quantities()).toEqual([[later.id, 1]]);
  });

  it("is refused for guests, staff, and impossible quantities", async () => {
    const product = await createProduct();
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    expect((await save(product.id, 1)).status).toBe(401);
    await signIn("staff");
    expect((await save(product.id, 1)).status).toBe(403);
    await signIn();
    expect((await save(product.id, 100)).status).toBe(400);
    expect((await save(product.id + 999, 1)).status).toBe(409);
  });
});

describe("wishlist", () => {
  const params = (id: number) => ({ params: Promise.resolve({ productId: String(id) }) });

  it("saves a product once and removes only the customer's own entry", async () => {
    const other = await signIn();
    const product = await createProduct();
    await saveProduct(jsonRequest("/", "PUT"), params(product.id));
    const customer = await signIn();
    await saveProduct(jsonRequest("/", "PUT"), params(product.id));
    await saveProduct(jsonRequest("/", "PUT"), params(product.id));
    expect(await prisma.wishlistItem.count({ where: { userId: customer.id } })).toBe(1);
    await unsaveProduct(jsonRequest("/", "DELETE"), params(product.id));
    expect(await prisma.wishlistItem.findMany({ select: { userId: true } })).toEqual([{ userId: other.id }]);
  });

  it("does not accept archived products", async () => {
    await signIn();
    const product = await createProduct({ isActive: false });
    expect((await saveProduct(jsonRequest("/", "PUT"), params(product.id))).status).toBe(404);
  });
});

describe("reviews", () => {
  const review = (productId: number, body: object) => postReview(jsonRequest("/", "POST", body), routeParams(productId));
  const good = { rating: 5, comment: "Works very well." };

  async function deliveredTo(productId: number) {
    const customer = await signIn();
    await createOrder({ userId: customer.id, productId, status: "delivered", paymentStatus: "paid" });
    return customer;
  }

  it("are accepted only after the product was delivered", async () => {
    const customer = await signIn();
    const product = await createProduct();
    expect((await review(product.id, good)).status).toBe(403);
    const order = await createOrder({ userId: customer.id, productId: product.id, status: "shipped" });
    expect((await review(product.id, good)).status).toBe(403);
    await prisma.order.update({ where: { id: order.id }, data: { status: "delivered" } });
    expect((await review(product.id, good)).status).toBe(201);
  });

  it("update the product rating, and a second review replaces the first", async () => {
    const product = await createProduct({ rating: 2.5 });
    await deliveredTo(product.id);
    await review(product.id, { rating: 1, comment: "Not for me." });
    await review(product.id, { rating: 4, comment: "Better than I thought." });
    expect(await getActiveProductById(product.id)).toMatchObject({ rating: 4, reviewCount: 1 });
    await deliveredTo(product.id);
    await review(product.id, { rating: 5, comment: "Excellent quality." });
    expect(await getActiveProductById(product.id)).toMatchObject({ rating: 4.5, reviewCount: 2 });
  });

  it("show only a short version of the customer's name", async () => {
    const product = await createProduct();
    const customer = await deliveredTo(product.id);
    await prisma.user.update({ where: { id: customer.id }, data: { name: "Sara Khan" } });
    await review(product.id, good);
    expect((await getReviews(product.id))[0].reviewerName).toBe("Sara K.");
  });

  it("can be deleted by the author or an admin, but nobody else", async () => {
    const product = await createProduct({ rating: 2.5 });
    const author = await deliveredTo(product.id);
    await review(product.id, good);
    const { id } = (await prisma.review.findFirst())!;
    await signIn();
    expect((await deleteReview(jsonRequest("/", "DELETE"), routeParams(id))).status).toBe(404);
    await signIn("staff");
    expect((await deleteReview(jsonRequest("/", "DELETE"), routeParams(id))).status).toBe(404);
    await signIn("admin");
    expect((await deleteReview(jsonRequest("/", "DELETE"), routeParams(id))).status).toBe(200);
    // Without verified reviews the sample rating is shown again.
    expect(await getActiveProductById(product.id)).toMatchObject({ rating: 2.5, reviewCount: 0 });

    vi.mocked(getCurrentUser).mockResolvedValue(author);
    await review(product.id, good);
    const again = (await prisma.review.findFirst())!;
    expect((await deleteReview(jsonRequest("/", "DELETE"), routeParams(again.id))).status).toBe(200);
  });

  it("reject ratings outside 1 to 5 and empty comments", async () => {
    const product = await createProduct();
    await deliveredTo(product.id);
    expect((await review(product.id, { rating: 6, comment: "Too good." })).status).toBe(400);
    expect((await review(product.id, { rating: 4.5, comment: "Half a star." })).status).toBe(400);
    expect((await review(product.id, { rating: 4, comment: "    " })).status).toBe(400);
  });
});
