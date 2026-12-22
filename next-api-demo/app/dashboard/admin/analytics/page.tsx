import type { Metadata } from "next";
import { requireRole } from "@/backend/auth/session";
import { getSalesAnalytics } from "@/backend/services/analytics";
import { analyticsQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import AdminAnalytics from "@/frontend/pages/AdminAnalytics";
import { parseAnalyticsRange } from "@/shared/analytics-ranges";

export const metadata: Metadata = { title: "MarketHub Admin | Sales analytics" };

export default async function AnalyticsPage({ searchParams }: PageProps<"/dashboard/admin/analytics">) {
  await requireRole("admin");
  const range = parseAnalyticsRange((await searchParams).range);
  const cache = createServerCache();
  cache.setQueryData(analyticsQuery(range).queryKey, await getSalesAnalytics(range));
  return <WithServerCache cache={cache}><AdminAnalytics range={range} /></WithServerCache>;
}
