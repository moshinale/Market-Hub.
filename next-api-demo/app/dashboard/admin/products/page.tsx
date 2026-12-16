import AdminProducts from "@/app/components/AdminProducts";
import { toProductView } from "@/lib/products";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";

export default async function AdminProductsPage() {
  await requireRole("admin");
  const products = await prisma.product.findMany({ orderBy: [{ isActive: "desc" }, { title: "asc" }] });

  return <AdminProducts initialProducts={products.map(toProductView)} />;
}
