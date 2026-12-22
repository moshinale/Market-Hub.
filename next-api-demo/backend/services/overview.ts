import "server-only";

import { prisma } from "@/backend/database/prisma";
import { formatDate } from "@/shared/date-format";
import type { AdminOverview } from "@/shared/types/api";

// The numbers, newest orders, and stock warnings on the admin's first page.
export async function getOverview(): Promise<AdminOverview> {
  const [activeProducts, lowStockCount, outOfStockCount, openOrders, recentOrders, stockAlerts] = await Promise.all([
    prisma.product.count({ where: { isActive: true } }),
    prisma.product.count({ where: { isActive: true, stock: { gt: 0, lte: 5 } } }),
    prisma.product.count({ where: { isActive: true, stock: 0 } }),
    prisma.order.count({ where: { status: { in: ["placed", "confirmed", "processing", "shipped"] } } }),
    prisma.order.findMany({
      where: { status: { notIn: ["awaiting_payment", "cancellation_pending"] } },
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { user: { select: { name: true, email: true } } },
    }),
    prisma.product.findMany({
      where: { isActive: true, stock: { lte: 5 } },
      orderBy: [{ stock: "asc" }, { updatedAt: "desc" }],
      take: 5,
      select: { id: true, title: true, category: true, stock: true, sku: true },
    }),
  ]);
  return {
    metrics: { activeProducts, lowStockCount, outOfStockCount, openOrders },
    recentOrders: recentOrders.map((order) => ({
      id: order.id,
      customerName: order.user.name,
      customerEmail: order.user.email,
      total: order.total,
      status: order.status,
      trackingCode: order.trackingCode,
      createdAt: formatDate(order.createdAt),
    })),
    stockAlerts,
  };
}
