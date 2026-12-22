import { parseId, requireCustomerApi } from "@/backend/auth/customer-api";
import { prisma } from "@/backend/database/prisma";
import { hasReceivedProduct, refreshProductRating } from "@/backend/services/reviews";
import { reviewSchema } from "@/shared/review-input";

// Create a review, or replace the customer's earlier review of the same product.
export async function POST(request: Request, context: RouteContext<"/api/products/[id]/reviews">) {
  const { customer, denied } = await requireCustomerApi();
  if (denied) return denied;
  const productId = parseId((await context.params).id);
  const product = productId ? await prisma.product.findFirst({ where: { id: productId, isActive: true }, select: { id: true } }) : null;
  if (!product) return Response.json({ error: "Product not found." }, { status: 404 });

  const result = reviewSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return Response.json({ error: result.error.issues[0]?.message ?? "Check your review." }, { status: 400 });
  if (!(await hasReceivedProduct(customer.id, product.id))) {
    return Response.json({ error: "You can review a product after it has been delivered to you." }, { status: 403 });
  }

  const key = { productId: product.id, userId: customer.id };
  const review = await prisma.$transaction(async (transaction) => {
    const saved = await transaction.review.upsert({ where: { productId_userId: key }, create: { ...key, ...result.data }, update: result.data });
    await refreshProductRating(transaction, product.id);
    return saved;
  });
  return Response.json({ review: { id: review.id, rating: review.rating, comment: review.comment } }, { status: 201 });
}
