import { requireAdminApi } from "@/backend/auth/admin-api";
import { getOverview } from "@/backend/services/overview";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;
  return Response.json(await getOverview());
}
