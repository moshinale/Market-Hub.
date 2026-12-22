import "server-only";

import { Prisma } from "@/backend/generated/prisma/client";
import { prisma } from "@/backend/database/prisma";
import { toProductView } from "@/backend/services/products";
import { importSampleCatalogIfEmpty } from "@/backend/services/sample-catalog";

export const CATALOG_PAGE_SIZE = 24;
export const sortModes = ["featured", "rating", "price-low", "price-high"] as const;
export type SortMode = (typeof sortModes)[number];
export type CatalogFilters = { search: string; category: string; sort: SortMode; inStock: boolean; onSale: boolean; page: number };

type RawParams = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export function parseCatalogFilters(params: RawParams): CatalogFilters {
  const sort = first(params.sort) as SortMode;
  const page = Number.parseInt(first(params.page), 10);
  return {
    search: first(params.search).trim().slice(0, 100),
    category: first(params.category).trim().slice(0, 80),
    sort: sortModes.includes(sort) ? sort : "featured",
    inStock: first(params.inStock) === "1",
    onSale: first(params.onSale) === "1",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

// Keep % and _ typed by a customer from acting as SQL wildcards.
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

function getConditions({ search, category, inStock, onSale }: CatalogFilters) {
  const conditions = [Prisma.sql`"isActive" = 1`];
  if (category) conditions.push(Prisma.sql`"category" = ${category}`);
  if (inStock) conditions.push(Prisma.sql`"stock" > 0`);
  if (onSale) conditions.push(Prisma.sql`"discountPercentage" > 0`);
  // Every word must appear somewhere in the product, in any order.
  for (const word of search.split(/\s+/).filter(Boolean).slice(0, 8)) {
    conditions.push(Prisma.sql`("title" || ' ' || "description" || ' ' || "category" || ' ' || COALESCE("brand", '') || ' ' || COALESCE("sku", '')) LIKE ${`%${escapeLike(word)}%`} ESCAPE '\\'`);
  }
  return Prisma.join(conditions, " AND ");
}

function getOrder({ search, sort }: CatalogFilters) {
  const salePrice = Prisma.sql`ROUND("price" * (1 - "discountPercentage" / 100), 2)`;
  if (sort === "price-low") return Prisma.sql`${salePrice} ASC, "id" ASC`;
  if (sort === "price-high") return Prisma.sql`${salePrice} DESC, "id" ASC`;
  if (sort === "rating") return Prisma.sql`COALESCE("reviewAverage", "rating") DESC, "id" ASC`;
  if (!search) return Prisma.sql`"id" ASC`;
  // Titles that start with the search come first, then titles that contain it.
  const text = escapeLike(search);
  return Prisma.sql`CASE WHEN "title" LIKE ${`${text}%`} ESCAPE '\\' THEN 0 WHEN "title" LIKE ${`%${text}%`} ESCAPE '\\' THEN 1 ELSE 2 END, "id" ASC`;
}

// The database filters, sorts, and pages, so the server never loads the whole catalog.
export async function searchCatalog(filters: CatalogFilters, pageSize = CATALOG_PAGE_SIZE) {
  const where = getConditions(filters);
  const [{ total: rawTotal }] = await prisma.$queryRaw<[{ total: number | bigint }]>`SELECT COUNT(*) AS "total" FROM "Product" WHERE ${where}`;
  const total = Number(rawTotal);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(filters.page, pageCount);
  const rows = await prisma.$queryRaw<Array<{ id: number | bigint }>>`SELECT "id" FROM "Product" WHERE ${where} ORDER BY ${getOrder(filters)} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;
  return { products: await getProductsByIds(rows.map((row) => Number(row.id))), total, page, pageCount };
}

// Active products in the order the IDs were given. Reviews are left out because lists do not show them.
export async function getProductsByIds(ids: number[]) {
  const records = await prisma.product.findMany({ where: { id: { in: ids }, isActive: true } });
  const byId = new Map(records.map((record) => [record.id, record]));
  return ids.flatMap((id) => {
    const record = byId.get(id);
    return record ? [{ ...toProductView(record), reviews: undefined }] : [];
  });
}

export async function getCategories() {
  const rows = await prisma.product.groupBy({ by: ["category"], where: { isActive: true }, orderBy: { category: "asc" } });
  return rows.map((row) => row.category);
}

// The "up to" offer on the shop page, rounded the same way as the badge on each product.
export async function getBiggestDiscount() {
  const { _max } = await prisma.product.aggregate({ where: { isActive: true }, _max: { discountPercentage: true } });
  return Math.round(_max.discountPercentage ?? 0);
}

// Keep local demo installs ready to browse. Production catalogs are managed by administrators.
export async function seedDemoCatalog() {
  if (process.env.NODE_ENV !== "development") return;
  await importSampleCatalogIfEmpty();
}
