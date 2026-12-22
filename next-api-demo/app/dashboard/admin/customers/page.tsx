import type { Metadata } from "next";
import AdminCustomers from "@/frontend/pages/AdminCustomers";
import { parseCustomerFilters } from "@/shared/customer-filters";
import { findCustomers } from "@/backend/services/customers";
import { customersQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { requireRole } from "@/backend/auth/session";

export const metadata: Metadata = { title: "MarketHub Admin | Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/dashboard/admin/customers">) {
  await requireRole("admin");
  const params = Object.entries(await searchParams).flatMap(([name, value]) => typeof value === "string" ? [[name, value]] : []);
  const filters = parseCustomerFilters(new URLSearchParams(params));
  const cache = createServerCache();
  cache.setQueryData(customersQuery(filters).queryKey, await findCustomers(filters));
  return <WithServerCache cache={cache}><AdminCustomers /></WithServerCache>;
}
