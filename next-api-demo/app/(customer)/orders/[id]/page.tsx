import { notFound, redirect } from "next/navigation";
import OrderTracking from "@/frontend/pages/OrderTracking";
import { getTrackedOrder } from "@/backend/services/order-history";
import { orderQuery } from "@/frontend/data/queries";
import { isTeamRole } from "@/shared/roles";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { getCurrentUser } from "@/backend/auth/session";

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const { id: idText } = await params;
  const user = await getCurrentUser();
  // Order emails link here, so come back to this order after signing in.
  if (!user) redirect(`/login?next=/orders/${encodeURIComponent(idText)}`);
  const id = Number(idText);
  if (!/^\d+$/.test(idText) || !Number.isSafeInteger(id) || id < 1) notFound();

  // Staff open orders from their queue in a read-only view; customers only see their own.
  const order = await getTrackedOrder(id, user);
  if (!order) notFound();
  const cache = createServerCache();
  cache.setQueryData(orderQuery(id).queryKey, order);
  return <WithServerCache cache={cache}><OrderTracking orderId={id} staffHomeHref={isTeamRole(user.role) ? `/dashboard/${user.role}/orders` : undefined} embedded={user.role === "customer"} /></WithServerCache>;
}
