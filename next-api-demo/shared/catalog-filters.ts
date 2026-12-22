// The shop keeps its filters in the page address, so a filtered page can be shared or reloaded.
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
