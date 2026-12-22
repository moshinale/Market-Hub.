import { requireAdminApi } from "@/backend/auth/admin-api";
import { parseCustomerFilters } from "@/shared/customer-filters";
import { findCustomers } from "@/backend/services/customers";

export async function GET(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  return Response.json(await findCustomers(parseCustomerFilters(new URL(request.url).searchParams)));
}
