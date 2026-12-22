import type { Metadata } from "next";
import { requireRole } from "@/backend/auth/session";
import { getSalesAnalytics } from "@/backend/services/analytics";
import AdminAnalytics from "@/frontend/pages/AdminAnalytics";
import { parseAnalyticsRange } from "@/shared/analytics-ranges";

export const metadata: Metadata = { title: "MarketHub Admin | Sales analytics" };

export default async function AnalyticsPage({ searchParams }: PageProps<"/dashboard/admin/analytics">) {
  await requireRole("admin");
  const range = parseAnalyticsRange((await searchParams).range);
  return <AdminAnalytics range={range} data={await getSalesAnalytics(range)} />;
}
