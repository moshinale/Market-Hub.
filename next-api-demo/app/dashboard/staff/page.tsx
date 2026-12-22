import TaskManager from "@/frontend/pages/TaskManager";
import { tasksQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { requireRole } from "@/backend/auth/session";
import { getTasks } from "@/backend/services/tasks";

export default async function StaffDashboard() {
  const user = await requireRole("staff");
  const cache = createServerCache();
  cache.setQueryData(tasksQuery.queryKey, await getTasks(user));
  return <WithServerCache cache={cache}><TaskManager heading="Staff Dashboard" showOrders /></WithServerCache>;
}
