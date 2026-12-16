import AdminTeam from "@/app/components/AdminTeam";
import { formatDate } from "@/lib/date-format";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";

export default async function AdminTeamPage() {
  await requireRole("admin");
  const admins = await prisma.user.findMany({
    where: { role: "admin" },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, createdAt: true, emailVerifiedAt: true },
  });

  return <AdminTeam initialAdmins={admins.map((admin) => ({
    id: admin.id,
    name: admin.name,
    email: admin.email,
    createdAt: formatDate(admin.createdAt),
    emailVerified: Boolean(admin.emailVerifiedAt),
  }))} />;
}
