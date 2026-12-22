"use client";

import { useQuery } from "@tanstack/react-query";
import { useTable } from "@tanstack/react-table";
import type { PaginationState, SortingState } from "@tanstack/react-table";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import DataTable, { columnsFor, tableParts } from "@/frontend/components/DataTable";
import { CUSTOMERS_PER_PAGE, defaultCustomerFilters, getCustomerParams, parseCustomerFilters } from "@/shared/customer-filters";
import type { CustomerFilters, CustomerSort } from "@/shared/customer-filters";
import type { CustomerPage } from "@/backend/services/customers";
import { formatDate } from "@/shared/date-format";
import { formatPrice } from "@/shared/money";
import { customersQuery } from "@/frontend/data/queries";

type Customer = CustomerPage["customers"][number];
const noCustomers: Customer[] = [];

const column = columnsFor<Customer>();
// Each column ID is a sort name that the server understands.
const columns = column.columns([
  column.accessor("name", { header: "Customer", sortDescFirst: false, cell: ({ row: { original: customer } }) => <><b>{customer.name}</b><small>{customer.email}</small></> }),
  column.accessor("createdAt", { id: "joined", header: "Joined", sortDescFirst: true, cell: ({ getValue }) => formatDate(getValue()) }),
  column.accessor("orderCount", { id: "orders", header: "Orders", sortDescFirst: true }),
  column.accessor("lastOrderAt", { id: "lastOrder", header: "Last order", sortDescFirst: true, cell: ({ getValue }) => { const date = getValue(); return date ? formatDate(date) : "Never"; } }),
  column.accessor("spent", { header: "Total spent", sortDescFirst: true, cell: ({ getValue }) => formatPrice(getValue()) }),
]);

export default function AdminCustomers() {
  // The address holds the search, sorting, and page, so it can be shared and the Back button works.
  const filters = parseCustomerFilters(new URLSearchParams(useSearchParams()));
  const { data, error, isPlaceholderData } = useQuery(customersQuery(filters));
  const total = data?.total ?? 0;

  function show(change: Partial<CustomerFilters>) {
    const query = getCustomerParams({ ...filters, page: 1, ...change });
    window.history.pushState(null, "", query ? `?${query}` : window.location.pathname);
  }

  const sorting: SortingState = [{ id: filters.sort, desc: filters.descending }];
  const pagination: PaginationState = { pageIndex: (data?.page ?? filters.page) - 1, pageSize: CUSTOMERS_PER_PAGE };
  const table = useTable({
    features: tableParts,
    columns,
    data: data?.customers ?? noCustomers,
    getRowId: (row) => String(row.id),
    // The database already searched, sorted, and paged these rows.
    manualFiltering: true,
    manualSorting: true,
    manualPagination: true,
    rowCount: total,
    enableMultiSort: false,
    state: { sorting, pagination },
    onSortingChange: (update) => {
      const [next] = typeof update === "function" ? update(sorting) : update;
      show(next ? { sort: next.id as CustomerSort, descending: next.desc } : { sort: defaultCustomerFilters.sort, descending: defaultCustomerFilters.descending });
    },
    onPaginationChange: (update) => show({ page: (typeof update === "function" ? update(pagination) : update).pageIndex + 1 }),
  });

  return (
    <main className="adminProductsPage">
      <div className="adminProductsContainer">
        <section className="adminProductsIntro">
          <div>
            <p className="adminProductsEyebrow">PEOPLE</p>
            <h1>Customers</h1>
            <p>See who shops here, how often they order, and how much they have paid.</p>
          </div>
          <div className="adminProductSummary"><strong>{total}</strong><span>{filters.search ? "matching" : "customers"}</span></div>
        </section>
        {error && <p className="adminProductsMessage isError" role="alert">{error.message}</p>}
        <section className="adminProductCatalog">
          <form className="adminSearchForm" role="search" onSubmit={(event) => { event.preventDefault(); show({ search: String(new FormData(event.currentTarget).get("search")).trim() }); }}>
            <label className="adminProductSearch">Search by name or email<input key={filters.search} type="search" name="search" defaultValue={filters.search} maxLength={100} /></label>
            <button className="adminSubtleButton" type="submit">Search</button>
          </form>
          {total === 0
            ? !error && <p className="adminProductEmpty">{filters.search ? "No customers match that search." : "Customers appear here after they sign up."}</p>
            : <DataTable table={table} busy={isPlaceholderData} actionsLabel={<span className="srOnly">Details</span>} renderActions={(customer) => (
              <Link className="adminTableLink" href={`/dashboard/admin/customers/${customer.id}`} aria-label={`View ${customer.name}`}>View →</Link>
            )} />}
        </section>
      </div>
    </main>
  );
}
