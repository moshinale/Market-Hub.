import { requireAdminApi } from "@/backend/auth/admin-api";
import { parseId } from "@/backend/auth/customer-api";
import { getCustomer } from "@/backend/services/customers";

export async function GET(_request: Request, context: RouteContext<"/api/admin/customers/[id]">) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  const id = parseId((await context.params).id);
  const customer = id ? await getCustomer(id) : null;
  if (!customer) return Response.json({ error: "Customer not found." }, { status: 404 });
  return Response.json({ customer });
}
