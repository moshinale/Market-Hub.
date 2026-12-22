import AdminInventory from "@/frontend/pages/AdminInventory";
import { getAdminProducts } from "@/backend/services/products";
import { adminProductsQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { requireRole } from "@/backend/auth/session";

export default async function AdminInventoryPage({ searchParams }: PageProps<"/dashboard/admin/inventory">) {
  await requireRole("admin");
  const { filter } = await searchParams;
  const cache = createServerCache();
  cache.setQueryData(adminProductsQuery.queryKey, await getAdminProducts());
  return <WithServerCache cache={cache}><AdminInventory initialFilter={filter === "low" || filter === "out" ? filter : "all"} /></WithServerCache>;
}
