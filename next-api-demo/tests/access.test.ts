import { describe, expect, it, vi } from "vitest";
import { GET as listTeam, POST as inviteMember } from "@/backend/api/admin/users/route";
import { GET as readOrder } from "@/backend/api/orders/[id]/route";
import OrderPage from "@/app/(customer)/orders/[id]/page";
import CustomerDashboard from "@/app/dashboard/customer/page";
import ShopPage from "@/app/shop/page";
import { shopQuery } from "@/frontend/data/queries";
import { parseCatalogFilters } from "@/shared/catalog-filters";
import { getSafePath } from "@/shared/safe-path";
import { prisma } from "@/backend/database/prisma";
import { getCurrentUser, requireRole } from "@/backend/auth/session";
import { createOrder, createProduct, createUser, jsonRequest, routeParams } from "./helpers";

vi.mock("@/backend/auth/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => { throw new Error(`redirect:${path}`); }),
  notFound: vi.fn(() => { throw new Error("not-found"); }),
  useRouter: vi.fn(),
}));

describe("team invitations", () => {
  const invite = (body: object) => inviteMember(jsonRequest("/api/admin/users", "POST", body));

  it("lets an admin invite a staff member", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser("admin"));
    const response = await invite({ name: "New Staff", email: "new.staff@example.com", role: "staff" });
    expect(response.status).toBe(201);
    expect(await prisma.user.findUnique({ where: { email: "new.staff@example.com" } })).toMatchObject({ role: "staff", emailVerifiedAt: null });
    const team = await (await listTeam()).json();
    expect(team.members.map((member: { role: string }) => member.role).sort()).toEqual(["admin", "staff"]);
  });

  it("rejects roles that are not team roles", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser("admin"));
    expect((await invite({ name: "Someone", email: "someone@example.com", role: "owner" })).status).toBe(400);
  });

  it.each(["staff", "customer"] as const)("does not let a %s invite anyone", async (role) => {
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser(role));
    expect((await invite({ name: "Someone", email: "someone@example.com", role: "admin" })).status).toBe(403);
  });
});

describe("order tracking access", () => {
  async function openAs(role: "customer" | "staff" | "admin", owner = false) {
    const customer = await createUser();
    const product = await createProduct();
    const order = await createOrder({ userId: customer.id, productId: product.id });
    const viewer = owner ? customer : await createUser(role);
    vi.mocked(getCurrentUser).mockResolvedValue(viewer);
    vi.mocked(requireRole).mockImplementation(async (required) => {
      if (viewer.role !== required) throw new Error(`redirect:/dashboard/${viewer.role}`);
      return viewer;
    });
    const api = await readOrder(jsonRequest("/", "GET"), routeParams(order.id));
    const page = OrderPage({ params: Promise.resolve({ id: String(order.id) }), searchParams: Promise.resolve({}) });
    return { api, page };
  }

  it.each([["staff", "/dashboard/staff/orders"], ["admin", "/dashboard/admin/orders"]] as const)("opens for %s with a link back to their queue", async (role, href) => {
    const { api, page } = await openAs(role);
    expect((await page).props.children.props.staffHomeHref).toBe(href);
    expect(api.status).toBe(200);
  });

  it("opens for the customer who owns the order", async () => {
    const { api, page } = await openAs("customer", true);
    expect((await page).props.children.props.staffHomeHref).toBeUndefined();
    expect(api.status).toBe(200);
  });

  it("stays hidden from other customers", async () => {
    const { api, page } = await openAs("customer");
    await expect(page).rejects.toThrow("not-found");
    expect(api.status).toBe(404);
  });
});

describe("public shop", () => {
  const openShop = () => ShopPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) });

  it("opens for guests without any customer data", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    const product = await createProduct();
    const customer = await createUser();
    await createOrder({ userId: customer.id, productId: product.id });
    const page = await openShop();
    const { props } = page.props.children;
    expect(props.user).toBeNull();
    // The page carries the products, and nothing that belongs to a customer: no orders, addresses or wishlist.
    const cache = page.props.cache;
    expect(cache.getQueryData(shopQuery(parseCatalogFilters({})).queryKey)?.catalog.products.map((item: { id: number }) => item.id)).toEqual([product.id]);
    expect(cache.getQueryCache().getAll().map((query: { queryKey: unknown[] }) => query.queryKey[0])).toEqual(["shop"]);
  });

  it("opens as a preview for administrators", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser("admin"));
    expect((await openShop()).props.children.props.user.role).toBe("admin");
  });

  it("is where the old customer dashboard address leads", async () => {
    vi.mocked(requireRole).mockResolvedValue(await createUser());
    await expect((async () => CustomerDashboard())()).rejects.toThrow("redirect:/shop");
  });
});

it.each([
  ["/products/5", "/products/5"], ["/shop?page=2#catalog", "/shop?page=2#catalog"],
  ["//evil.example", null], ["/\\evil.example", null], ["/\t/evil.example", null], ["/.//evil.example", null],
  ["https://evil.example", null], ["javascript:alert(1)", null], [undefined, null],
])("after sign-in, %s leads to %s", (input, expected) => {
  expect(getSafePath(input)).toBe(expected);
});
