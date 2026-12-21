import StaffOrders from "@/app/components/StaffOrders";
import { staffOrdersQuery } from "@/lib/queries";
import { createServerCache, WithServerCache } from "@/lib/server-cache";
import { requireRole } from "@/lib/session";
import { getStaffOrders } from "@/lib/staff-orders";

export default async function AdminOrdersPage() {
  await requireRole("admin");
  const cache = createServerCache();
  cache.setQueryData(staffOrdersQuery("").queryKey, await getStaffOrders(""));
  return <WithServerCache cache={cache}><StaffOrders embedded /></WithServerCache>;
}
