import AdminTeam from "@/app/components/AdminTeam";
import { teamQuery } from "@/lib/queries";
import { createServerCache, WithServerCache } from "@/lib/server-cache";
import { requireRole } from "@/lib/session";
import { getTeamMembers } from "@/lib/team";

export default async function AdminTeamPage() {
  const admin = await requireRole("admin");
  const cache = createServerCache();
  cache.setQueryData(teamQuery.queryKey, await getTeamMembers());
  return <WithServerCache cache={cache}><AdminTeam currentUserId={admin.id} /></WithServerCache>;
}
