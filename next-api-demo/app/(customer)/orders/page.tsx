import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/backend/auth/session";
import { getRecentOrders } from "@/backend/services/account";
import { recentOrdersQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import MyOrders from "@/frontend/pages/MyOrders";

export const metadata: Metadata = { title: "MarketHub | My orders" };

export default async function OrdersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/orders");
  if (user.role !== "customer") redirect(`/dashboard/${user.role}`);
  const cache = createServerCache();
  cache.setQueryData(recentOrdersQuery(user.id).queryKey, await getRecentOrders(user.id));
  return <WithServerCache cache={cache}><MyOrders userId={user.id} /></WithServerCache>;
}
