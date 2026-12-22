import { describe, expect, it, vi } from "vitest";
import { PATCH as changeRole } from "@/backend/api/admin/users/[id]/route";
import { getSalesAnalytics } from "@/backend/services/analytics";
import { parseAnalyticsRange } from "@/shared/analytics-ranges";
import { findCustomers, getCustomer } from "@/backend/services/customers";
import { prisma } from "@/backend/database/prisma";
import { getCurrentUser } from "@/backend/auth/session";
import { createOrder, createProduct, createUser, jsonRequest, routeParams } from "./helpers";

vi.mock("@/backend/auth/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));

const now = new Date("2026-06-15T12:00:00Z");
const day = (date: string) => new Date(`${date}T10:00:00Z`);

describe("sales analytics", () => {
  it("counts only paid orders that were not cancelled", async () => {
    const customer = await createUser();
    const product = await createProduct();
    const base = { userId: customer.id, productId: product.id, createdAt: day("2026-06-14") };
    await createOrder({ ...base, quantity: 2, status: "delivered", paymentStatus: "paid" });
    await createOrder({ ...base, quantity: 1, status: "placed", paymentMethod: "card", paymentStatus: "paid" });
    await createOrder({ ...base, quantity: 3, status: "shipped", paymentStatus: "pending" });
    await createOrder({ ...base, quantity: 4, status: "cancelled", paymentMethod: "card", paymentStatus: "refunded" });
    await createOrder({ ...base, quantity: 5, status: "cancelled", paymentMethod: "card", paymentStatus: "refund_failed" });
    await createOrder({ ...base, quantity: 6, status: "awaiting_payment", paymentMethod: "card" });

    const data = await getSalesAnalytics("7d", now);
    expect(data.current).toMatchObject({ revenue: 60, paidOrders: 2, averageOrder: 30 });
    expect(data.cashToCollect).toBe(60);
    expect(data.topProducts).toEqual([{ id: product.id, title: "Test product", units: 3, revenue: 60 }]);
    expect(data.categories).toEqual([{ name: "testing", revenue: 60 }]);
    expect(data.statuses.find((item) => item.status === "cancelled")?.count).toBe(2);
  });

  it("puts each order in the right day and compares with the period before", async () => {
    const customer = await createUser();
    const product = await createProduct();
    const paid = (date: string, quantity: number) => createOrder({ userId: customer.id, productId: product.id, quantity, status: "delivered", paymentStatus: "paid", createdAt: day(date) });
    await paid("2026-06-09", 1); // first day of the last 7 days
    await paid("2026-06-15", 2); // today
    await paid("2026-06-08", 4); // last day of the previous period
    await paid("2026-06-01", 8); // too old for either period

    const data = await getSalesAnalytics("7d", now);
    expect(data.series).toHaveLength(7);
    expect(data.series[0]).toMatchObject({ key: "2026-06-09", label: "Jun 9", revenue: 20, orders: 1 });
    expect(data.series[6]).toMatchObject({ key: "2026-06-15", revenue: 40 });
    expect(data.previous).toMatchObject({ revenue: 80, paidOrders: 1 });
  });

  it("groups the last 12 months by month", async () => {
    const data = await getSalesAnalytics("12m", now);
    expect(data.series.map((point) => point.key)).toEqual(["2025-07", "2025-08", "2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]);
  });

  it("falls back to 30 days for an unknown range", () => {
    expect(parseAnalyticsRange("forever")).toBe("30d");
    expect(parseAnalyticsRange(["7d", "90d"])).toBe("30d");
  });
});

describe("customers", () => {
  it("adds up orders and paid spending without counting cancelled orders", async () => {
    const customer = await createUser();
    await createUser("staff");
    const product = await createProduct();
    await createOrder({ userId: customer.id, productId: product.id, quantity: 2, status: "delivered", paymentStatus: "paid" });
    await createOrder({ userId: customer.id, productId: product.id, quantity: 3, status: "placed" });
    await createOrder({ userId: customer.id, productId: product.id, quantity: 9, status: "cancelled", paymentStatus: "refund_failed" });

    const result = await findCustomers();
    expect(result.total).toBe(1);
    expect(result.customers[0]).toMatchObject({ id: customer.id, orderCount: 3, spent: 40 });
    expect(await getCustomer(customer.id)).toMatchObject({ orderCount: 3, spent: 40 });
  });

  it("searches, splits results into pages, and hides team accounts", async () => {
    await prisma.user.createMany({ data: Array.from({ length: 25 }, (_, index) => ({ name: `Shopper ${index}`, email: `shopper${index}@example.com`, passwordHash: "x" })) });
    const admin = await createUser("admin");
    expect(await findCustomers()).toMatchObject({ total: 25, pageCount: 2, page: 1 });
    expect((await findCustomers({ page: 99 })).customers).toHaveLength(5);
    expect((await findCustomers({ search: "shopper7@" })).total).toBe(1);
    expect(await getCustomer(admin.id)).toBeNull();
  });
});

describe("team roles", () => {
  const change = (id: number, role: string) => changeRole(jsonRequest("/", "PATCH", { role }), routeParams(id));

  it("changes a role and signs that person out", async () => {
    const staff = await createUser("staff");
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser("admin"));
    expect((await change(staff.id, "admin")).status).toBe(200);
    expect(await prisma.user.findUnique({ where: { id: staff.id } })).toMatchObject({ role: "admin", sessionVersion: 1 });
    expect((await change(staff.id, "customer")).status).toBe(200);
  });

  it("refuses to change your own role or promote a customer", async () => {
    const admin = await createUser("admin");
    const customer = await createUser();
    vi.mocked(getCurrentUser).mockResolvedValue(admin);
    expect((await change(admin.id, "staff")).status).toBe(409);
    expect((await change(customer.id, "admin")).status).toBe(404);
    expect((await prisma.user.findUnique({ where: { id: customer.id } }))?.role).toBe("customer");
  });

  it.each(["staff", "customer"] as const)("does not let a %s change roles", async (role) => {
    const target = await createUser("staff");
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser(role));
    expect((await change(target.id, "admin")).status).toBe(403);
  });
});
