import type { Metadata } from "next";
import AdminCustomers from "@/app/components/AdminCustomers";
import { parseCustomerFilters } from "@/lib/customer-filters";
import { findCustomers } from "@/lib/customers";
import { customersQuery } from "@/lib/queries";
import { createServerCache, WithServerCache } from "@/lib/server-cache";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "MarketHub Admin | Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/dashboard/admin/customers">) {
  await requireRole("admin");
  const params = Object.entries(await searchParams).flatMap(([name, value]) => typeof value === "string" ? [[name, value]] : []);
  const filters = parseCustomerFilters(new URLSearchParams(params));
  const cache = createServerCache();
  cache.setQueryData(customersQuery(filters).queryKey, await findCustomers(filters));
  return <WithServerCache cache={cache}><AdminCustomers /></WithServerCache>;
}
