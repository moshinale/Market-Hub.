import type { Metadata } from "next";
import { requireRole } from "@/backend/auth/session";
import { getOverview } from "@/backend/services/overview";
import AdminDashboard from "@/frontend/pages/AdminDashboard";

export const metadata: Metadata = {
  title: "MarketHub Admin | Overview",
  description: "Manage MarketHub products, inventory, and customer orders.",
};

export default async function AdminDashboardPage() {
  const admin = await requireRole("admin");
  return <AdminDashboard adminName={admin.name} {...await getOverview()} />;
}
