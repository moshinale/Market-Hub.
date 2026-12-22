import AdminProducts from "@/frontend/pages/AdminProducts";
import { getAdminProducts } from "@/backend/services/products";
import { adminProductsQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { requireRole } from "@/backend/auth/session";

export default async function AdminProductsPage() {
  await requireRole("admin");
  const cache = createServerCache();
  cache.setQueryData(adminProductsQuery.queryKey, await getAdminProducts());
  return <WithServerCache cache={cache}><AdminProducts /></WithServerCache>;
}
