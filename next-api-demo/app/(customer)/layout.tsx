import type { ReactNode } from "react";
import CustomerShell from "@/frontend/components/CustomerShell";
import { getCurrentUser } from "@/backend/auth/session";
import { getUnreadOrderUpdates } from "@/backend/services/order-history";
import { orderUpdatesQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";

// The customer's pages share one menu on the left. Guests and staff see these pages without it.
export default async function CustomerLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "customer") return children;
  // The red number is already in the page when it opens, so it does not pop in later.
  const cache = createServerCache();
  cache.setQueryData(orderUpdatesQuery(user.id).queryKey, await getUnreadOrderUpdates(user.id));
  return <WithServerCache cache={cache}><CustomerShell user={{ id: user.id, name: user.name }}>{children}</CustomerShell></WithServerCache>;
}
