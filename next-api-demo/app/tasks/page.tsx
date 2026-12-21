import { redirect } from "next/navigation";
import TaskManager from "@/app/components/TaskManager";
import { tasksQuery } from "@/lib/queries";
import { createServerCache, WithServerCache } from "@/lib/server-cache";
import { getCurrentUser } from "@/lib/session";
import { getTasks } from "@/lib/tasks";

export default async function TasksPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/tasks");
  const cache = createServerCache();
  cache.setQueryData(tasksQuery.queryKey, await getTasks(user));
  return <WithServerCache cache={cache}><TaskManager heading="Tasks" /></WithServerCache>;
}
