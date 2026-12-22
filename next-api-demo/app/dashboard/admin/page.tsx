import type { Metadata } from "next";
import { requireRole } from "@/backend/auth/session";
import { getOverview } from "@/backend/services/overview";
import { overviewQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import AdminDashboard from "@/frontend/pages/AdminDashboard";

export const metadata: Metadata = {
  title: "MarketHub Admin | Overview",
  description: "Manage MarketHub products, inventory, and customer orders.",
};

export default async function AdminDashboardPage() {
  const admin = await requireRole("admin");
  const cache = createServerCache();
  cache.setQueryData(overviewQuery.queryKey, await getOverview());
  return <WithServerCache cache={cache}><AdminDashboard adminName={admin.name} /></WithServerCache>;
}
