import StaffOrders from "@/frontend/pages/StaffOrders";
import { staffOrdersQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { requireRole } from "@/backend/auth/session";
import { getStaffOrders } from "@/backend/services/staff-orders";

export default async function AdminOrdersPage() {
  await requireRole("admin");
  const cache = createServerCache();
  cache.setQueryData(staffOrdersQuery("").queryKey, await getStaffOrders(""));
  return <WithServerCache cache={cache}><StaffOrders embedded /></WithServerCache>;
}
