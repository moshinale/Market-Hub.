import { hydrate, QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { GET as readAccount } from "@/backend/api/account/route";
import { GET as listAddresses } from "@/backend/api/account/addresses/route";
import { GET as readAnalytics } from "@/backend/api/admin/analytics/route";
import { GET as listCoupons } from "@/backend/api/admin/coupons/route";
import { GET as listCustomers } from "@/backend/api/admin/customers/route";
import { GET as readCustomer } from "@/backend/api/admin/customers/[id]/route";
import { GET as readNotifications } from "@/backend/api/admin/notifications/route";
import { GET as readOverview } from "@/backend/api/admin/overview/route";
import { GET as listProducts } from "@/backend/api/admin/products/route";
import { GET as listTeam } from "@/backend/api/admin/users/route";
import { GET as listOrders } from "@/backend/api/orders/route";
import { POST as markOrdersRead } from "@/backend/api/orders/seen/route";
import { GET as readOrderUpdates } from "@/backend/api/orders/updates/route";
import { GET as readOrder } from "@/backend/api/orders/[id]/route";
import { GET as readProduct } from "@/backend/api/products/[id]/route";
import { GET as readReviews } from "@/backend/api/products/[id]/reviews/route";
import { GET as readShop } from "@/backend/api/shop/route";
import { GET as listStaffOrders } from "@/backend/api/staff/orders/route";
import { GET as listTasks } from "@/backend/api/tasks/route";
import { GET as readWishlist } from "@/backend/api/wishlist/route";
import { GET as readWishlistProducts } from "@/backend/api/wishlist/products/route";
import AccountPage from "@/app/(customer)/account/page";
import CouponsPage from "@/app/dashboard/admin/coupons/page";
import AdminDashboardPage from "@/app/dashboard/admin/page";
import AnalyticsPage from "@/app/dashboard/admin/analytics/page";
import CustomerPage from "@/app/dashboard/admin/customers/[id]/page";
import CustomersPage from "@/app/dashboard/admin/customers/page";
import AdminOrdersPage from "@/app/dashboard/admin/orders/page";
import AdminProductsPage from "@/app/dashboard/admin/products/page";
import AdminTeamPage from "@/app/dashboard/admin/team/page";
import OrderPage from "@/app/(customer)/orders/[id]/page";
import ProductPage from "@/app/products/[id]/page";
import ShopPage from "@/app/shop/page";
import TasksPage from "@/app/tasks/page";
import WishlistRoute from "@/app/(customer)/wishlist/page";
import { adminProductInputSchema } from "@/shared/admin-product-input";
import { ApiError } from "@/frontend/data/api-client";
import { couponInputSchema } from "@/shared/coupon-input";
import { parseCatalogFilters } from "@/shared/catalog-filters";
import { getCustomerParams, parseCustomerFilters } from "@/shared/customer-filters";
import { getFieldErrors } from "@/frontend/utils/form-errors";
import { deliverySchema } from "@/shared/order-input";
import { prisma } from "@/backend/database/prisma";
import {
  accountQuery, addressesQuery, adminProductsQuery, analyticsQuery, couponsQuery, customerQuery, customersQuery, notificationsQuery, orderQuery, overviewQuery,
  productQuery, recentOrdersQuery, reviewsQuery, shopQuery, staffOrdersQuery, tasksQuery, teamQuery, wishlistProductsQuery, wishlistQuery,
} from "@/frontend/data/queries";
import { makeQueryClient } from "@/frontend/data/query-client";
import { WithServerCache } from "@/frontend/data/server-cache";
import { getCurrentUser, requireRole } from "@/backend/auth/session";
import { createOrder, createProduct, createUser, jsonRequest, routeParams } from "./helpers";

vi.mock("@/backend/auth/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => { throw new Error(`redirect:${path}`); }),
  notFound: vi.fn(() => { throw new Error("not-found"); }),
  useRouter: vi.fn(), useSearchParams: vi.fn(), usePathname: vi.fn(),
}));

async function signInAs(role: "customer" | "staff" | "admin") {
  const user = await createUser(role);
  vi.mocked(getCurrentUser).mockResolvedValue(user);
  vi.mocked(requireRole).mockResolvedValue(user);
  return user;
}

// Follow the data the way a browser gets it: page -> JSON -> the browser's own cache.
function openInBrowser(page: { props: Parameters<typeof WithServerCache>[0] }) {
  const { props } = WithServerCache(page.props);
  const browser = new QueryClient();
  hydrate(browser, JSON.parse(JSON.stringify(props.state)));
  return browser;
}

describe("data prepared by the server", () => {
  it("is the same as what the API returns on admin pages", async () => {
    await signInAs("admin");
    const customer = await createUser();
    const product = await createProduct({ discountPercentage: 10 });
    await createOrder({ userId: customer.id, productId: product.id, status: "delivered", paymentStatus: "paid" });
    await prisma.coupon.create({ data: { code: "SAVE10", type: "percent", value: 10 } });
    const json = async (response: Response | Promise<Response>) => (await response).json();

    const products = openInBrowser(await AdminProductsPage()).getQueryData(adminProductsQuery.queryKey);
    expect(products).toHaveLength(1);
    expect(products).toEqual((await json(listProducts())).products);

    const coupons = openInBrowser(await CouponsPage()).getQueryData(couponsQuery.queryKey);
    expect(coupons).toHaveLength(1);
    expect(coupons).toEqual((await json(listCoupons())).coupons);

    const team = openInBrowser(await AdminTeamPage()).getQueryData(teamQuery.queryKey);
    expect(team).toHaveLength(1);
    expect(team).toEqual((await json(listTeam())).members);

    const orders = openInBrowser(await AdminOrdersPage()).getQueryData(staffOrdersQuery("").queryKey);
    expect(orders).toHaveLength(1);
    expect(orders).toEqual((await json(listStaffOrders(jsonRequest("/api/staff/orders", "GET")))).orders);

    const address = { sort: "spent", dir: "desc" };
    const customersPage = await CustomersPage({ params: Promise.resolve({}), searchParams: Promise.resolve(address) });
    const customers = openInBrowser(customersPage).getQueryData(customersQuery(parseCustomerFilters(new URLSearchParams(address))).queryKey);
    expect(customers).toMatchObject({ total: 1 });
    expect(customers).toEqual(await json(listCustomers(jsonRequest("/api/admin/customers?sort=spent&dir=desc", "GET"))));

    const overview = openInBrowser(await AdminDashboardPage()).getQueryData(overviewQuery.queryKey);
    expect(overview).toMatchObject({ metrics: { activeProducts: 1 } });
    expect(overview).toEqual(await json(readOverview()));

    const analytics = openInBrowser(await AnalyticsPage({ params: Promise.resolve({}), searchParams: Promise.resolve({ range: "7d" }) })).getQueryData(analyticsQuery("7d").queryKey);
    expect(analytics).toMatchObject({ current: { paidOrders: 1 } });
    expect(analytics).toEqual(await json(readAnalytics(jsonRequest("/api/admin/analytics?range=7d", "GET"))));

    const customerPage = await CustomerPage({ params: Promise.resolve({ id: String(customer.id) }), searchParams: Promise.resolve({}) });
    const record = openInBrowser(customerPage).getQueryData(customerQuery(customer.id).queryKey);
    expect(record).toMatchObject({ id: customer.id, orderCount: 1 });
    expect(record).toEqual((await json(readCustomer(jsonRequest("/", "GET"), routeParams(customer.id)))).customer);
  });

  it("is the same as what the API returns on customer pages", async () => {
    const customer = await signInAs("customer");
    const product = await createProduct();
    const order = await createOrder({ userId: customer.id, productId: product.id });
    await prisma.wishlistItem.create({ data: { userId: customer.id, productId: product.id } });
    await prisma.address.create({ data: { userId: customer.id, recipientName: "Sara Khan", streetAddress: "1 Mall Road", city: "Lahore", isDefault: true } });
    const json = async (response: Response | Promise<Response>) => (await response).json();

    const shopPage = openInBrowser(await ShopPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
    const shop = shopPage.getQueryData(shopQuery(parseCatalogFilters({})).queryKey);
    expect(shop).toMatchObject({ catalog: { total: 1 }, error: "" });
    expect(shop).toEqual(await json(readShop(jsonRequest("/api/shop", "GET"))));
    expect(shopPage.getQueryData(recentOrdersQuery(customer.id).queryKey)).toEqual((await json(listOrders())).orders);
    expect(shopPage.getQueryData(addressesQuery(customer.id).queryKey)).toEqual((await json(listAddresses())).addresses);

    const productPage = openInBrowser(await ProductPage({ params: Promise.resolve({ id: String(product.id) }), searchParams: Promise.resolve({}) }));
    expect(productPage.getQueryData(productQuery(product.id).queryKey)).toEqual((await json(readProduct(jsonRequest("/", "GET"), routeParams(product.id)))).product);
    const reviews = productPage.getQueryData(reviewsQuery(product.id, customer.id).queryKey);
    expect(reviews).toMatchObject({ reviews: [], canReview: false, ownReview: null });
    expect(reviews).toEqual(await json(readReviews(jsonRequest("/", "GET"), routeParams(product.id))));

    const accountPage = openInBrowser(await AccountPage());
    const account = accountPage.getQueryData(accountQuery(customer.id).queryKey);
    expect(account).toMatchObject({ user: { id: customer.id }, orders: [{ id: order.id }] });
    expect(account).toEqual(await json(readAccount()));
    expect(accountPage.getQueryData(addressesQuery(customer.id).queryKey)).toHaveLength(1);

    const page = await OrderPage({ params: Promise.resolve({ id: String(order.id) }), searchParams: Promise.resolve({}) });
    const tracked = openInBrowser(page).getQueryData(orderQuery(order.id).queryKey);
    expect(tracked).toMatchObject({ id: order.id });
    expect(tracked).toEqual((await (await readOrder(jsonRequest("/", "GET"), routeParams(order.id))).json()).order);

    const wishlist = openInBrowser(await WishlistRoute()).getQueryData(wishlistQuery(customer.id).queryKey);
    expect(wishlist).toEqual([product.id]);
    expect(wishlist).toEqual((await (await readWishlist()).json()).productIds);

    const savedProducts = openInBrowser(await WishlistRoute()).getQueryData(wishlistProductsQuery(customer.id).queryKey);
    expect(savedProducts).toHaveLength(1);
    expect(savedProducts).toEqual((await json(readWishlistProducts())).products);

    const tasks = openInBrowser(await TasksPage()).getQueryData(tasksQuery.queryKey);
    expect(tasks).toEqual((await (await listTasks()).json()).tasks);
  });

  it("sends guests to sign in before loading tasks", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    await expect(TasksPage()).rejects.toThrow("redirect:/login?next=/tasks");
  });
});

describe("access to the new lists", () => {
  it.each(["staff", "customer"] as const)("hides customers and coupons from a %s", async (role) => {
    await signInAs(role);
    expect((await listCustomers(jsonRequest("/api/admin/customers", "GET"))).status).toBe(403);
    expect((await listCoupons()).status).toBe(403);
  });

  it("gives a wishlist only to its owner", async () => {
    const owner = await createUser();
    const product = await createProduct();
    await prisma.wishlistItem.create({ data: { userId: owner.id, productId: product.id } });
    await signInAs("customer");
    expect(await (await readWishlist()).json()).toEqual({ productIds: [] });
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    expect((await readWishlist()).status).toBe(401);
  });
});

describe("access to the new routes", () => {
  it.each(["staff", "customer"] as const)("hides the admin numbers from a %s", async (role) => {
    await signInAs(role);
    expect((await readOverview()).status).toBe(403);
    expect((await readAnalytics(jsonRequest("/api/admin/analytics", "GET"))).status).toBe(403);
    expect((await readCustomer(jsonRequest("/", "GET"), routeParams(1))).status).toBe(403);
  });

  it("asks guests to sign in for anything personal", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    for (const response of [await readOverview(), await readAccount(), await listAddresses(), await listOrders(), await readWishlistProducts()]) {
      expect(response.status).toBe(401);
    }
  });

  it("lets anybody read an active product and its reviews, and nothing else", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    const product = await createProduct();
    const archived = await createProduct({ isActive: false });
    expect(await (await readReviews(jsonRequest("/", "GET"), routeParams(product.id))).json()).toEqual({ reviews: [], canReview: false, ownReview: null });
    expect((await readProduct(jsonRequest("/", "GET"), routeParams(product.id))).status).toBe(200);
    for (const id of [archived.id, 9999]) {
      expect((await readProduct(jsonRequest("/", "GET"), routeParams(id))).status).toBe(404);
      expect((await readReviews(jsonRequest("/", "GET"), routeParams(id))).status).toBe(404);
    }
    expect((await readShop(jsonRequest("/api/shop?sort=nonsense&page=-3", "GET"))).status).toBe(200);
  });

  it("tells a customer who got the product that they can review it, and what they wrote", async () => {
    const customer = await signInAs("customer");
    const product = await createProduct();
    await createOrder({ userId: customer.id, productId: product.id, status: "delivered", paymentStatus: "paid" });
    const load = async () => (await readReviews(jsonRequest("/", "GET"), routeParams(product.id))).json();
    expect(await load()).toMatchObject({ canReview: true, ownReview: null });

    const written = await prisma.review.create({ data: { productId: product.id, userId: customer.id, rating: 4, comment: "Works well." } });
    const loaded = await load();
    expect(loaded.ownReview).toEqual({ id: written.id, rating: 4, comment: "Works well." });
    expect(loaded.reviews).toHaveLength(1);
    // Other people see the review under a short name, never the email.
    expect(JSON.stringify(loaded.reviews)).not.toContain(customer.email);
  });
});

describe("customer sorting", () => {
  it("sorts every customer, not only the ones on the first page", async () => {
    await signInAs("admin");
    await prisma.user.createMany({ data: Array.from({ length: 24 }, (_, index) => ({ name: `Shopper ${String(index).padStart(2, "0")}`, email: `s${index}@example.com`, passwordHash: "x" })) });
    const buyer = await prisma.user.create({ data: { name: "aaron", email: "aaron@example.com", passwordHash: "x", createdAt: new Date("2020-01-01") } });
    const product = await createProduct();
    await createOrder({ userId: buyer.id, productId: product.id, quantity: 3, status: "delivered", paymentStatus: "paid" });
    const load = async (query: string) => (await listCustomers(jsonRequest(`/api/admin/customers?${query}`, "GET"))).json();

    expect((await load("page=2")).customers.at(-1).id).toBe(buyer.id); // joined first, so last by default
    for (const query of ["sort=spent&dir=desc", "sort=orders&dir=desc", "sort=lastOrder&dir=desc", "sort=name&dir=asc", "sort=joined&dir=asc"]) {
      expect((await load(query)).customers[0]).toMatchObject({ id: buyer.id, spent: 60 });
    }
    const pages = [...(await load("sort=spent&dir=desc")).customers, ...(await load("sort=spent&dir=desc&page=2")).customers];
    expect(new Set(pages.map((customer: { id: number }) => customer.id)).size).toBe(25);
  });

  it("ignores a sort that is not on the list", () => {
    expect(parseCustomerFilters(new URLSearchParams({ sort: "passwordHash; DROP TABLE User", page: "-4" }))).toEqual({ search: "", page: 1, sort: "joined", descending: true });
  });

  it("writes and reads the same address", () => {
    const filters = { search: "a & b", page: 3, sort: "spent", descending: false } as const;
    expect(parseCustomerFilters(new URLSearchParams(getCustomerParams(filters)))).toEqual(filters);
  });
});

describe("form messages", () => {
  it("names each delivery field that needs work", () => {
    expect(getFieldErrors(deliverySchema, { shippingName: "Sara Khan", shippingAddress: "1", shippingCity: "" })).toEqual({
      fields: { shippingAddress: "Enter a street address with at least 5 characters.", shippingCity: "Enter a city." },
    });
    expect(getFieldErrors(deliverySchema, { shippingName: "Sara Khan", shippingAddress: "1 Mall Road", shippingCity: "Lahore" })).toBeUndefined();
  });

  it("uses the same coupon and product rules as the API", () => {
    expect(getFieldErrors(couponInputSchema, { code: "BIG", type: "percent", value: 101 })?.fields).toEqual({ value: "A percentage discount cannot be more than 100." });
    const errors = getFieldErrors(adminProductInputSchema, { title: "", description: "", category: "", price: NaN, discountPercentage: 0, thumbnail: "" }, { thumbnail: "image" });
    expect(Object.keys(errors?.fields ?? {}).sort()).toEqual(["category", "description", "image", "price", "title"]);
    expect(errors?.fields.price).toBe("Enter a price.");
  });
});

describe("retries", () => {
  const retry = makeQueryClient().getDefaultOptions().queries?.retry as (failures: number, error: Error) => boolean;
  it.each([[404, 0, false], [401, 0, false], [500, 0, true], [500, 2, false], [0, 0, true]])("status %i after %i retries: %s", (status, failures, expected) => {
    expect(retry(failures, new ApiError("Failed", status))).toBe(expected);
  });
});

describe("the red number on the admin menu", () => {
  it("counts the orders nobody has confirmed yet, and nothing else", async () => {
    const customer = await createUser();
    const product = await createProduct({ stock: 50 });
    await createOrder({ userId: customer.id, productId: product.id, status: "placed" });
    await createOrder({ userId: customer.id, productId: product.id, status: "placed" });
    await createOrder({ userId: customer.id, productId: product.id, status: "confirmed" });
    await createOrder({ userId: customer.id, productId: product.id, status: "awaiting_payment", paymentMethod: "card" });
    await signInAs("admin");
    expect(await (await readNotifications()).json()).toEqual({ newOrders: 2 });

    // Confirming an order takes it off the number.
    const waiting = await prisma.order.findFirstOrThrow({ where: { status: "placed" } });
    await prisma.order.update({ where: { id: waiting.id }, data: { status: "confirmed" } });
    expect(await (await readNotifications()).json()).toEqual({ newOrders: 1 });
    expect(notificationsQuery.queryKey).toEqual(["admin-notifications"]);
  });

  it.each(["staff", "customer"] as const)("is hidden from a %s", async (role) => {
    await signInAs(role);
    expect((await readNotifications()).status).toBe(403);
  });

  it("asks guests to sign in", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    expect((await readNotifications()).status).toBe(401);
  });
});

describe("order news for customers", () => {
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

  it("shows what the store did, and nothing the customer did themselves", async () => {
    const staff = await createUser("staff");
    const customer = await signInAs("customer");
    const product = await createProduct({ stock: 50 });
    const shipped = await createOrder({ userId: customer.id, productId: product.id, status: "shipped", createdAt: minutesAgo(30) });
    const own = await createOrder({ userId: customer.id, productId: product.id, status: "placed", createdAt: minutesAgo(30) });
    await prisma.orderStatusEvent.create({ data: { orderId: shipped.id, status: "shipped", actorId: staff.id, createdAt: minutesAgo(5) } });
    await prisma.orderStatusEvent.create({ data: { orderId: own.id, status: "placed", actorId: customer.id, createdAt: minutesAgo(5) } });

    const { updates } = await (await readOrderUpdates()).json();
    expect(updates).toEqual([{ orderId: shipped.id, status: "shipped", at: expect.any(String) }]);
  });

  it("counts an order once, with its latest news, and stops after the customer opens it", async () => {
    const staff = await createUser("staff");
    const customer = await signInAs("customer");
    const product = await createProduct({ stock: 50 });
    const order = await createOrder({ userId: customer.id, productId: product.id, status: "confirmed", createdAt: minutesAgo(30) });
    await prisma.orderStatusEvent.create({ data: { orderId: order.id, status: "confirmed", actorId: staff.id, createdAt: minutesAgo(5) } });
    await prisma.orderStatusEvent.create({ data: { orderId: order.id, status: "processing", actorId: staff.id, createdAt: minutesAgo(2) } });
    const unread = async () => (await (await readOrderUpdates()).json()).updates;
    expect(await unread()).toEqual([{ orderId: order.id, status: "processing", at: expect.any(String) }]);

    expect(await (await markOrdersRead(jsonRequest("/api/orders/seen", "POST", { orderId: order.id }))).json()).toEqual({ marked: 1 });
    expect(await unread()).toEqual([]);
    // Later news shows up again.
    await prisma.orderStatusEvent.create({ data: { orderId: order.id, status: "shipped", actorId: staff.id, createdAt: new Date(Date.now() + 500) } });
    expect(await unread()).toHaveLength(1);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(await (await markOrdersRead(jsonRequest("/api/orders/seen", "POST", {}))).json()).toEqual({ marked: 1 });
    expect(await unread()).toEqual([]);
  });

  it("never marks somebody else's order as read", async () => {
    const staff = await createUser("staff");
    const owner = await createUser("customer");
    const product = await createProduct({ stock: 50 });
    const order = await createOrder({ userId: owner.id, productId: product.id, status: "shipped", createdAt: minutesAgo(30) });
    await prisma.orderStatusEvent.create({ data: { orderId: order.id, status: "shipped", actorId: staff.id, createdAt: minutesAgo(5) } });
    await signInAs("customer");
    expect(await (await markOrdersRead(jsonRequest("/api/orders/seen", "POST", { orderId: order.id }))).json()).toEqual({ marked: 0 });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).customerSeenAt).toBeNull();
  });

  it("asks guests to sign in and gives staff nothing", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    expect((await readOrderUpdates()).status).toBe(401);
    expect((await markOrdersRead(jsonRequest("/api/orders/seen", "POST", {}))).status).toBe(401);
    await signInAs("staff");
    expect(await (await readOrderUpdates()).json()).toEqual({ updates: [] });
  });
});
