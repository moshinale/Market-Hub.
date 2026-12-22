import AdminTeam from "@/frontend/pages/AdminTeam";
import { teamQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { requireRole } from "@/backend/auth/session";
import { getTeamMembers } from "@/backend/services/team";

export default async function AdminTeamPage() {
  const admin = await requireRole("admin");
  const cache = createServerCache();
  cache.setQueryData(teamQuery.queryKey, await getTeamMembers());
  return <WithServerCache cache={cache}><AdminTeam currentUserId={admin.id} /></WithServerCache>;
}
