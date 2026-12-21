import TaskManager from "@/app/components/TaskManager";
import { tasksQuery } from "@/lib/queries";
import { createServerCache, WithServerCache } from "@/lib/server-cache";
import { requireRole } from "@/lib/session";
import { getTasks } from "@/lib/tasks";

export default async function StaffDashboard() {
  const user = await requireRole("staff");
  const cache = createServerCache();
  cache.setQueryData(tasksQuery.queryKey, await getTasks(user));
  return <WithServerCache cache={cache}><TaskManager heading="Staff Dashboard" showOrders /></WithServerCache>;
}
