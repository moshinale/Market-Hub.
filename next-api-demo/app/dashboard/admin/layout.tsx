import type { ReactNode } from "react";
import AdminShell from "@/frontend/components/AdminShell";
import { requireRole } from "@/backend/auth/session";
import { countNewOrders } from "@/backend/services/staff-orders";
import { notificationsQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  // Keep the shared sidebar and its server-side admin guard mounted across admin pages.
  const admin = await requireRole("admin");
  // The red number is already in the page when it opens, so it does not pop in later.
  const cache = createServerCache();
  cache.setQueryData(notificationsQuery.queryKey, { newOrders: await countNewOrders() });
  return <WithServerCache cache={cache}><AdminShell adminName={admin.name}>{children}</AdminShell></WithServerCache>;
}
