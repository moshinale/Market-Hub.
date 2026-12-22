import type { Metadata } from "next";
import AdminDashboard from "@/frontend/pages/AdminDashboard";
import { prisma } from "@/backend/database/prisma";
import { formatDate } from "@/shared/date-format";
import { requireRole } from "@/backend/auth/session";

export const metadata: Metadata = {
  title: "MarketHub Admin | Overview",
  description: "Manage MarketHub products, inventory, and customer orders.",
};

export default async function AdminDashboardPage() {
  const admin = await requireRole("admin");
  const openOrderStatuses = ["placed", "confirmed", "processing", "shipped"];

  const [activeProducts, lowStockCount, outOfStockCount, openOrders, recentOrders, stockAlerts] =
    await Promise.all([
      prisma.product.count({ where: { isActive: true } }),
      prisma.product.count({ where: { isActive: true, stock: { gt: 0, lte: 5 } } }),
      prisma.product.count({ where: { isActive: true, stock: 0 } }),
      prisma.order.count({ where: { status: { in: openOrderStatuses } } }),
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

  return (
    <AdminDashboard
      adminName={admin.name}
      metrics={{ activeProducts, lowStockCount, outOfStockCount, openOrders }}
      recentOrders={recentOrders.map((order) => ({
        id: order.id,
        customerName: order.user.name,
        customerEmail: order.user.email,
        total: order.total,
        status: order.status,
        trackingCode: order.trackingCode,
        createdAt: formatDate(order.createdAt),
      }))}
      stockAlerts={stockAlerts}
    />
  );
}
