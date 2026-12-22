import { redirect } from "next/navigation";
import StaffOrders from "@/frontend/pages/StaffOrders";
import { staffOrdersQuery } from "@/frontend/data/queries";
import { isTeamRole } from "@/shared/roles";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { getCurrentUser } from "@/backend/auth/session";
import { getStaffOrders } from "@/backend/services/staff-orders";

export default async function StaffOrdersPage() {
  const user = await getCurrentUser();
  if (!user || !isTeamRole(user.role)) redirect("/login");
  const cache = createServerCache();
  cache.setQueryData(staffOrdersQuery("").queryKey, await getStaffOrders(""));
  return <WithServerCache cache={cache}><StaffOrders /></WithServerCache>;
}
