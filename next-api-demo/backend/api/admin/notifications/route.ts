import { requireAdminApi } from "@/backend/auth/admin-api";
import { countNewOrders } from "@/backend/services/staff-orders";

// The numbers shown in red on the admin menu.
export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;
  return Response.json({ newOrders: await countNewOrders() });
}
