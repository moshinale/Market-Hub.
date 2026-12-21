import type { Metadata } from "next";
import AdminCoupons from "@/app/components/AdminCoupons";
import { getCoupons } from "@/lib/coupons";
import { couponsQuery } from "@/lib/queries";
import { createServerCache, WithServerCache } from "@/lib/server-cache";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "MarketHub Admin | Coupons" };

export default async function CouponsPage() {
  await requireRole("admin");
  const cache = createServerCache();
  cache.setQueryData(couponsQuery.queryKey, await getCoupons());
  return <WithServerCache cache={cache}><AdminCoupons /></WithServerCache>;
}
