import type { Metadata } from "next";
import AdminCoupons from "@/frontend/pages/AdminCoupons";
import { getCoupons } from "@/backend/services/coupons";
import { couponsQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { requireRole } from "@/backend/auth/session";

export const metadata: Metadata = { title: "MarketHub Admin | Coupons" };

export default async function CouponsPage() {
  await requireRole("admin");
  const cache = createServerCache();
  cache.setQueryData(couponsQuery.queryKey, await getCoupons());
  return <WithServerCache cache={cache}><AdminCoupons /></WithServerCache>;
}
