import { redirect } from "next/navigation";
import StaffOrders from "@/app/components/StaffOrders";
import { staffOrdersQuery } from "@/lib/queries";
import { isTeamRole } from "@/lib/roles";
import { createServerCache, WithServerCache } from "@/lib/server-cache";
import { getCurrentUser } from "@/lib/session";
import { getStaffOrders } from "@/lib/staff-orders";

export default async function StaffOrdersPage() {
  const user = await getCurrentUser();
  if (!user || !isTeamRole(user.role)) redirect("/login");
  const cache = createServerCache();
  cache.setQueryData(staffOrdersQuery("").queryKey, await getStaffOrders(""));
  return <WithServerCache cache={cache}><StaffOrders /></WithServerCache>;
}
