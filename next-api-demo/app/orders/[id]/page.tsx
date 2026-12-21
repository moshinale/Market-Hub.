import { notFound, redirect } from "next/navigation";
import OrderTracking from "@/app/components/OrderTracking";
import { hideStaffNames, orderTrackingInclude } from "@/lib/order-history";
import { prisma } from "@/lib/prisma";
import { isTeamRole } from "@/lib/roles";
import { getCurrentUser } from "@/lib/session";

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const { id: idText } = await params;
  const user = await getCurrentUser();
  // Order emails link here, so come back to this order after signing in.
  if (!user) redirect(`/login?next=/orders/${encodeURIComponent(idText)}`);
  // Staff open orders from their queue in a read-only view; customers only see their own.
  const isTeamMember = isTeamRole(user.role);
  const id = Number(idText);
  if (!/^\d+$/.test(idText) || !Number.isSafeInteger(id) || id < 1) notFound();

  const record = await prisma.order.findFirst({
    where: isTeamMember ? { id } : { id, userId: user.id },
    include: orderTrackingInclude,
  });
  if (!record) notFound();
  const order = isTeamMember ? record : hideStaffNames(record);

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

  return <OrderTracking staffHomeHref={isTeamMember ? `/dashboard/${user.role}/orders` : undefined} order={{
    ...order,
    createdAt: order.createdAt.toISOString(),
    statusEvents: order.statusEvents.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
    items: order.items.map((item) => ({
      ...item,
      imageCandidates: Array.from(new Set([...(productImages.get(item.productId) ?? []), item.thumbnail])),
    })),
  }} />;
}
