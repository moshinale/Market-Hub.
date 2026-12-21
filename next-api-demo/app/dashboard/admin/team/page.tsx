import AdminTeam from "@/app/components/AdminTeam";
import { formatDate } from "@/lib/date-format";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";

export default async function AdminTeamPage() {
  const admin = await requireRole("admin");
  const members = await prisma.user.findMany({
    where: { role: { in: ["admin", "staff"] } },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, role: true, createdAt: true, emailVerifiedAt: true },
  });

  return <AdminTeam currentUserId={admin.id} initialMembers={members.map((member) => ({
    id: member.id,
    name: member.name,
    email: member.email,
    role: member.role,
    createdAt: formatDate(member.createdAt),
    emailVerified: Boolean(member.emailVerifiedAt),
  }))} />;
}
