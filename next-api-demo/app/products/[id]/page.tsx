import { notFound } from "next/navigation";
import ProductDetail from "@/app/products/[id]/ProductDetail";
import { getActiveProductById } from "@/lib/products";
import { requireRole } from "@/lib/session";

export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const user = await requireRole("customer");
  const { id } = await params;
  if (!/^\d+$/.test(id) || Number(id) < 1) notFound();

  // Archived and unknown products are not available on the customer-facing detail page.
  const product = await getActiveProductById(Number(id));
  if (!product) notFound();

  return <ProductDetail product={product} user={{ id: user.id, name: user.name }} />;
}
