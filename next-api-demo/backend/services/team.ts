import "server-only";

import { formatDate } from "@/shared/date-format";
import { prisma } from "@/backend/database/prisma";
import type { TeamMember } from "@/shared/types/api";

export const teamMemberSelect = { id: true, name: true, email: true, role: true, createdAt: true, emailVerifiedAt: true } as const;

// Return only safe account fields; hashes and one-time tokens never reach the browser.
export function toTeamMember(member: { id: number; name: string; email: string; role: string; createdAt: Date; emailVerifiedAt: Date | null }): TeamMember {
  return {
    id: member.id,
    name: member.name,
    email: member.email,
    role: member.role,
    createdAt: formatDate(member.createdAt),
    emailVerified: Boolean(member.emailVerifiedAt),
  };
}

export async function getTeamMembers() {
  const members = await prisma.user.findMany({ where: { role: { in: ["admin", "staff"] } }, orderBy: { createdAt: "desc" }, select: teamMemberSelect });
  return members.map(toTeamMember);
}
