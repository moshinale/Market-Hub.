import { parseId, requireCustomerApi } from "@/backend/auth/customer-api";
import { getCurrentUser } from "@/backend/auth/session";
import { prisma } from "@/backend/database/prisma";
import { getProductReviews, hasReceivedProduct, refreshProductRating } from "@/backend/services/reviews";
import { reviewSchema } from "@/shared/review-input";

// Anyone can read the reviews. A signed-in customer also learns if they may review and what they wrote.
export async function GET(_request: Request, context: RouteContext<"/api/products/[id]/reviews">) {
  const productId = parseId((await context.params).id);
  const product = productId ? await prisma.product.findFirst({ where: { id: productId, isActive: true }, select: { id: true } }) : null;
  if (!product) return Response.json({ error: "Product not found." }, { status: 404 });
  const user = await getCurrentUser();
  return Response.json(await getProductReviews(product.id, user?.role === "customer" ? user.id : null));
}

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
