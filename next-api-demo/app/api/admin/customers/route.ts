import { requireAdminApi } from "@/lib/admin-api";
import { parseCustomerFilters } from "@/lib/customer-filters";
import { findCustomers } from "@/lib/customers";

export async function GET(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  return Response.json(await findCustomers(parseCustomerFilters(new URL(request.url).searchParams)));
}
