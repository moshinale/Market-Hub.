import { parseId, requireCustomerApi } from "@/lib/customer-api";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function PUT(_request: Request, context: RouteContext<"/api/wishlist/[productId]">) {
  const { customer, denied } = await requireCustomerApi();
  if (denied) return denied;
  const productId = parseId((await context.params).productId);
  const product = productId ? await prisma.product.findFirst({ where: { id: productId, isActive: true }, select: { id: true } }) : null;
  if (!product) return Response.json({ error: "Product not found." }, { status: 404 });

  const key = { userId: customer.id, productId: product.id };
  await prisma.wishlistItem.upsert({ where: { userId_productId: key }, create: key, update: {} });
  return Response.json({ saved: true });
}

export async function DELETE(_request: Request, context: RouteContext<"/api/wishlist/[productId]">) {
  const { customer, denied } = await requireCustomerApi();
  if (denied) return denied;
  const productId = parseId((await context.params).productId);
  if (!productId) return Response.json({ error: "Product not found." }, { status: 404 });
  await prisma.wishlistItem.deleteMany({ where: { userId: customer.id, productId } });
  return Response.json({ saved: false });
}
