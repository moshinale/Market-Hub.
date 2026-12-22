import { requireAdminApi } from "@/backend/auth/admin-api";
import { getSalesAnalytics } from "@/backend/services/analytics";
import { parseAnalyticsRange } from "@/shared/analytics-ranges";

export async function GET(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  return Response.json(await getSalesAnalytics(parseAnalyticsRange(new URL(request.url).searchParams.get("range"))));
}
