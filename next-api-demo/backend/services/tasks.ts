import "server-only";

import { prisma } from "@/backend/database/prisma";
import type { TaskSummary } from "@/shared/types/api";

// Admins see every task. Everyone else sees their own and shared ones.
export function getTasks(user: { id: number; role: string }): Promise<TaskSummary[]> {
  return prisma.task.findMany({
    where: user.role === "admin" ? undefined : { OR: [{ ownerId: user.id }, { ownerId: null }] },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true },
  });
}
