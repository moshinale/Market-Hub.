import { redirect } from "next/navigation";
import TaskManager from "@/frontend/pages/TaskManager";
import { tasksQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { getCurrentUser } from "@/backend/auth/session";
import { getTasks } from "@/backend/services/tasks";

export default async function TasksPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/tasks");
  const cache = createServerCache();
  cache.setQueryData(tasksQuery.queryKey, await getTasks(user));
  return <WithServerCache cache={cache}><TaskManager heading="Tasks" /></WithServerCache>;
}
