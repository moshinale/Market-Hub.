import "server-only";

import { prisma } from "@/backend/database/prisma";
import type { AccountDetails, RecentOrder } from "@/shared/types/api";

// Saved delivery addresses, with the default one first.
export function getSavedAddresses(userId: number) {
  return prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
    select: { id: true, label: true, recipientName: true, streetAddress: true, city: true, phone: true, isDefault: true },
  });
}

// The latest orders for the shop page, with the names of what was bought.
export async function getRecentOrders(userId: number): Promise<RecentOrder[]> {
  const orders = await prisma.order.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { id: true, status: true, total: true, createdAt: true, items: { select: { id: true, title: true, quantity: true } } },
  });
  return orders.map((order) => ({ ...order, createdAt: order.createdAt.toISOString() }));
}

export async function getAccountDetails(user: Omit<AccountDetails["user"], "emailVerified">): Promise<AccountDetails> {
  const [account, orders] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { emailVerifiedAt: true } }),
    prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, status: true, total: true, createdAt: true, trackingCode: true },
    }),
  ]);
  return {
    user: { id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: Boolean(account?.emailVerifiedAt) },
    orders: orders.map((order) => ({ ...order, createdAt: order.createdAt.toISOString() })),
  };
}
