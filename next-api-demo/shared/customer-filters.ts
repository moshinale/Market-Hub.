// The customers page, its API, and the browser all read the address the same way.
export const CUSTOMERS_PER_PAGE = 20;
export const customerSorts = ["name", "joined", "orders", "lastOrder", "spent"] as const;
export type CustomerSort = (typeof customerSorts)[number];
export type CustomerFilters = { search: string; page: number; sort: CustomerSort; descending: boolean };

export const defaultCustomerFilters: CustomerFilters = { search: "", page: 1, sort: "joined", descending: true };

export function parseCustomerFilters(params: URLSearchParams): CustomerFilters {
  const page = Number.parseInt(params.get("page") ?? "", 10);
  const sort = customerSorts.find((name) => name === params.get("sort"));
  return {
    search: (params.get("search") ?? "").trim().slice(0, 100),
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    sort: sort ?? defaultCustomerFilters.sort,
    descending: sort ? params.get("dir") === "desc" : defaultCustomerFilters.descending,
  };
}

export function getCustomerParams({ search, page, sort, descending }: CustomerFilters) {
  const isDefaultSort = sort === defaultCustomerFilters.sort && descending === defaultCustomerFilters.descending;
  return new URLSearchParams({
    ...(search ? { search } : {}),
    ...(isDefaultSort ? {} : { sort, dir: descending ? "desc" : "asc" }),
    ...(page > 1 ? { page: String(page) } : {}),
  }).toString();
}
