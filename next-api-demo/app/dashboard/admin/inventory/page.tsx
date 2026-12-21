import AdminInventory from "@/app/components/AdminInventory";
import { getAdminProducts } from "@/lib/products";
import { adminProductsQuery } from "@/lib/queries";
import { createServerCache, WithServerCache } from "@/lib/server-cache";
import { requireRole } from "@/lib/session";

export default async function AdminInventoryPage({ searchParams }: PageProps<"/dashboard/admin/inventory">) {
  await requireRole("admin");
  const { filter } = await searchParams;
  const cache = createServerCache();
  cache.setQueryData(adminProductsQuery.queryKey, await getAdminProducts());
  return <WithServerCache cache={cache}><AdminInventory initialFilter={filter === "low" || filter === "out" ? filter : "all"} /></WithServerCache>;
}
