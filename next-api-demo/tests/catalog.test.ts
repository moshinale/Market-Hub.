import { describe, expect, it, vi } from "vitest";
import { GET as listProducts } from "@/backend/api/products/route";
import { searchCatalog } from "@/backend/services/catalog";
import { parseCatalogFilters } from "@/shared/catalog-filters";
import { prisma } from "@/backend/database/prisma";
import { createProduct, jsonRequest } from "./helpers";

vi.mock("@/backend/auth/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));

const search = async (params: Record<string, string>) => (await searchCatalog(parseCatalogFilters(params))).products.map((product) => product.title);

describe("catalog search", () => {
  it("matches every word in any order, across title, brand, and category", async () => {
    await createProduct({ title: "Red Lipstick", brand: "Glow", category: "beauty" });
    await createProduct({ title: "Red Shoes", brand: "Stride", category: "womens-shoes" });
    expect(await search({ search: "glow red" })).toEqual(["Red Lipstick"]);
    expect(await search({ search: "RED" })).toEqual(["Red Lipstick", "Red Shoes"]);
    expect(await search({ search: "womens shoes" })).toEqual(["Red Shoes"]);
  });

  it("puts title matches first", async () => {
    await createProduct({ title: "Phone case", description: "Fits every watch strap." });
    await createProduct({ title: "Watch" });
    expect(await search({ search: "watch" })).toEqual(["Watch", "Phone case"]);
  });

  it("treats wildcards and quotes as ordinary text", async () => {
    await createProduct({ title: "100% cotton shirt" });
    await createProduct({ title: "Plain shirt" });
    expect(await search({ search: "100%" })).toEqual(["100% cotton shirt"]);
    expect(await search({ search: "_" })).toEqual([]);
    expect(await search({ search: "' OR 1=1 --" })).toEqual([]);
  });

  it("sorts by the discounted price and by verified ratings", async () => {
    await createProduct({ title: "Half price", price: 100, discountPercentage: 50, rating: 1, reviewAverage: 5, reviewCount: 1 });
    await createProduct({ title: "Full price", price: 60, rating: 4 });
    expect(await search({ sort: "price-low" })).toEqual(["Half price", "Full price"]);
    expect(await search({ sort: "price-high" })).toEqual(["Full price", "Half price"]);
    expect(await search({ sort: "rating" })).toEqual(["Half price", "Full price"]);
  });

  it("filters by stock and sale, and always hides archived products", async () => {
    await createProduct({ title: "Sold out", stock: 0, discountPercentage: 10 });
    await createProduct({ title: "Available" });
    await createProduct({ title: "Archived", isActive: false, discountPercentage: 10 });
    expect(await search({ inStock: "1" })).toEqual(["Available"]);
    expect(await search({ onSale: "1" })).toEqual(["Sold out"]);
  });

  it("splits results into pages without repeating or losing products", async () => {
    await prisma.product.createMany({ data: Array.from({ length: 30 }, (_, index) => ({ title: `Item ${index}`, description: "x", category: "testing", price: 10, thumbnail: "/x.svg" })) });
    const first = await searchCatalog(parseCatalogFilters({}));
    const second = await searchCatalog(parseCatalogFilters({ page: "2" }));
    expect([first.total, first.pageCount, first.products.length, second.products.length]).toEqual([30, 2, 24, 6]);
    expect(new Set([...first.products, ...second.products].map((product) => product.id)).size).toBe(30);
    expect((await searchCatalog(parseCatalogFilters({ page: "999" }))).page).toBe(2);
  });

  it("returns chosen products by ID through the public API", async () => {
    const one = await createProduct({ title: "One" });
    const two = await createProduct({ title: "Two" });
    const hidden = await createProduct({ title: "Hidden", isActive: false });
    const { products } = await (await listProducts(jsonRequest(`/api/products?ids=${two.id},${hidden.id},${one.id},abc`, "GET"))).json();
    expect(products.map((product: { title: string }) => product.title)).toEqual(["Two", "One"]);
  });
});
