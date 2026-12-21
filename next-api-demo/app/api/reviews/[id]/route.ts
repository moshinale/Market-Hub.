import { parseId } from "@/lib/customer-api";
import { prisma } from "@/lib/prisma";
import { refreshProductRating } from "@/lib/reviews";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";

// Customers can delete their own review. Administrators can remove any review.
export async function DELETE(_request: Request, context: RouteContext<"/api/reviews/[id]">) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to delete a review." }, { status: 401 });
  const id = parseId((await context.params).id);
  const deleted = id ? await prisma.$transaction(async (transaction) => {
    const review = await transaction.review.findFirst({ where: { id, ...(user.role === "admin" ? {} : { userId: user.id }) } });
    if (!review) return false;
    await transaction.review.delete({ where: { id: review.id } });
    await refreshProductRating(transaction, review.productId);
    return true;
  }) : false;
  if (!deleted) return Response.json({ error: "Review not found." }, { status: 404 });
  return Response.json({ deletedId: id });
}
