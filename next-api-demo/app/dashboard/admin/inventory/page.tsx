import AdminInventory from "@/app/components/AdminInventory";
import { toProductView } from "@/lib/products";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";

export default async function AdminInventoryPage({
  searchParams,
}: {
  searchParams?: Promise<{ filter?: string | string[] }>;
}) {
  await requireRole("admin");
  const params = await searchParams;
  const filterParam = params?.filter;
  const requestedFilter = Array.isArray(filterParam) ? filterParam[0] : filterParam;
  const initialFilter: "all" | "low" | "out" = requestedFilter === "low" || requestedFilter === "out" ? requestedFilter : "all";
  const products = await prisma.product.findMany({ orderBy: [{ isActive: "desc" }, { title: "asc" }] });

  return <AdminInventory initialProducts={products.map(toProductView)} initialFilter={initialFilter} />;
}
