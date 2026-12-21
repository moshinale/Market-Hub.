import AdminProducts from "@/app/components/AdminProducts";
import { getAdminProducts } from "@/lib/products";
import { adminProductsQuery } from "@/lib/queries";
import { createServerCache, WithServerCache } from "@/lib/server-cache";
import { requireRole } from "@/lib/session";

export default async function AdminProductsPage() {
  await requireRole("admin");
  const cache = createServerCache();
  cache.setQueryData(adminProductsQuery.queryKey, await getAdminProducts());
  return <WithServerCache cache={cache}><AdminProducts /></WithServerCache>;
}
