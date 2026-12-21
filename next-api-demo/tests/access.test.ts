import { describe, expect, it, vi } from "vitest";
import { GET as listTeam, POST as inviteMember } from "@/app/api/admin/users/route";
import { GET as readOrder } from "@/app/api/orders/[id]/route";
import OrderPage from "@/app/orders/[id]/page";
import ShopPage from "@/app/shop/page";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requireRole } from "@/lib/session";
import { createOrder, createProduct, createUser, jsonRequest, routeParams } from "./helpers";

vi.mock("@/lib/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));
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
    expect((await page).props.staffHomeHref).toBe(href);
    expect(api.status).toBe(200);
  });

  it("opens for the customer who owns the order", async () => {
    const { api, page } = await openAs("customer", true);
    expect((await page).props.staffHomeHref).toBeUndefined();
    expect(api.status).toBe(200);
  });

  it("stays hidden from other customers", async () => {
    const { api, page } = await openAs("customer");
    await expect(page).rejects.toThrow("not-found");
    expect(api.status).toBe(404);
  });
});

it("/shop sends customers to the full storefront", async () => {
  vi.mocked(requireRole).mockResolvedValue(await createUser());
  await expect((async () => ShopPage())()).rejects.toThrow("redirect:/dashboard/customer");
});
