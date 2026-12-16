import { notFound } from "next/navigation";
import OrderTracking from "@/app/components/OrderTracking";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const user = await requireRole("customer");
  const { id: idText } = await params;
  const id = Number(idText);
  if (!/^\d+$/.test(idText) || !Number.isSafeInteger(id) || id < 1) notFound();

  const order = await prisma.order.findFirst({
    where: { id, userId: user.id },
    include: { items: true },
  });
  if (!order) notFound();

  const products = await prisma.product.findMany({
    where: { id: { in: [...new Set(order.items.map((item) => item.productId))] } },
    select: { id: true, imagesJson: true },
  });
  const productImages = new Map(products.map((product) => {
    try {
      const images = JSON.parse(product.imagesJson) as unknown;
      return [product.id, Array.isArray(images) ? images.filter((image): image is string => typeof image === "string") : []];
    } catch {
      return [product.id, []];
    }
  }));

  return <OrderTracking userId={user.id} order={{
    ...order,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((item) => ({
      ...item,
      imageCandidates: Array.from(new Set([...(productImages.get(item.productId) ?? []), item.thumbnail])),
    })),
  }} />;
}
