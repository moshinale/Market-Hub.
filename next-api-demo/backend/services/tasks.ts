import "server-only";

import { prisma } from "@/backend/database/prisma";

// Admins see every task. Everyone else sees their own and shared ones.
export function getTasks(user: { id: number; role: string }) {
  return prisma.task.findMany({
    where: user.role === "admin" ? undefined : { OR: [{ ownerId: user.id }, { ownerId: null }] },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true },
  });
}
export type TaskSummary = Awaited<ReturnType<typeof getTasks>>[number];
