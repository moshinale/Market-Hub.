import { afterEach, describe, expect, it, vi } from "vitest";
import { PATCH as editAddress } from "@/backend/api/account/addresses/[id]/route";
import { POST as addAddress } from "@/backend/api/account/addresses/route";
import { getBiggestDiscount } from "@/backend/services/catalog";
import { emailActionMarkup } from "@/backend/services/email";
import { prisma } from "@/backend/database/prisma";
import { importSampleCatalogIfEmpty } from "@/backend/services/sample-catalog";
import { getCurrentUser } from "@/backend/auth/session";
import { createProduct, createUser, jsonRequest, routeParams } from "./helpers";

vi.mock("@/backend/auth/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

describe("sample products", () => {
  it("can be bought one at a time, whatever minimum the sample data asks for", async () => {
    const image = "https://cdn.dummyjson.com/product-images/test.webp";
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ products: [
      { id: 1, title: "Eyeshadow Palette", category: "beauty", price: 19.99, discountPercentage: 18, stock: 34, thumbnail: image, minimumOrderQuantity: 20 },
    ] })));
    expect(await importSampleCatalogIfEmpty()).toBe(1);
    expect((await prisma.product.findUnique({ where: { id: 1 } }))?.minimumOrderQuantity).toBe(1);
  });
});

describe("the offer on the shop page", () => {
  it("is the biggest discount of the products on sale, not an invented number", async () => {
    expect(await getBiggestDiscount()).toBe(0);
    await createProduct({ discountPercentage: 12 });
    await createProduct({ discountPercentage: 19.2 });
    await createProduct({ discountPercentage: 60, isActive: false });
    expect(await getBiggestDiscount()).toBe(19);
  });
});

describe("emails", () => {
  it("only say a link expires when it does", () => {
    expect(emailActionMarkup("Reset", "Hello", "Reset", "http://localhost/", "in one hour")).toContain("This link expires in one hour.");
    const order = emailActionMarkup("Order confirmed", "Hello", "Track order", "http://localhost/");
    expect(order).not.toContain("expires");
    expect(order).toContain("on your account page");
  });
});

describe("saved addresses", () => {
  const address = { label: "Home", recipientName: "Sara Khan", streetAddress: "1 Test Street", city: "Lahore" };

  it("explain a mistake in plain words", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser("customer"));
    const response = await addAddress(jsonRequest("/", "POST", { ...address, city: " " }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("Enter a city.");
  });

  it("can be edited one field at a time", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(await createUser("customer"));
    const saved = (await (await addAddress(jsonRequest("/", "POST", address))).json()).address;
    const edited = await editAddress(jsonRequest("/", "PATCH", { city: "Karachi" }), routeParams(saved.id));
    expect((await edited.json()).address).toMatchObject({ ...address, city: "Karachi", isDefault: true });
    expect((await editAddress(jsonRequest("/", "PATCH", {}), routeParams(saved.id))).status).toBe(400);
  });
});
