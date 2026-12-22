import { isUniqueConstraintError, adminProductUpdateSchema, toProductUpdateData } from "@/shared/admin-product-input";
import { requireAdminApi } from "@/backend/auth/admin-api";
import { toProductView } from "@/backend/services/products";
import { prisma } from "@/backend/database/prisma";

function parseId(value: string) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function PATCH(request: Request, context: RouteContext<"/api/admin/products/[id]">) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id: idText } = await context.params;
  const id = parseId(idText);
  if (!id) return Response.json({ error: "A valid product ID is required." }, { status: 400 });

  const body = await request.json().catch(() => null);
  const result = adminProductUpdateSchema.safeParse(body);
  if (!result.success) {
    return Response.json(
      { error: result.error.issues[0]?.message ?? "Check the product details." },
      { status: 400 }
    );
  }

  try {
    const product = await prisma.product.update({
      where: { id },
      data: toProductUpdateData(result.data),
    });
    return Response.json({ product: toProductView(product) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return Response.json({ error: "That SKU is already assigned to another product." }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") {
      return Response.json({ error: "Product not found." }, { status: 404 });
    }
    console.error(`[PATCH /api/admin/products/${id}] Failed to update product:`, error);
    return Response.json({ error: "The product could not be updated." }, { status: 500 });
  }
}

// Permanently delete only products that have never appeared in an order.
export async function DELETE(_request: Request, context: RouteContext<"/api/admin/products/[id]">) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id: idText } = await context.params;
  const id = parseId(idText);
  if (!id) return Response.json({ error: "A valid product ID is required." }, { status: 400 });

  try {
    const outcome = await prisma.$transaction(async (transaction) => {
      const product = await transaction.product.findUnique({ where: { id }, select: { id: true } });
      if (!product) return { error: "Product not found.", status: 404 as const };

      const orderReferences = await transaction.orderItem.count({ where: { productId: id } });
      if (orderReferences > 0) {
        return {
          error: "This product appears in order history. Archive it instead to preserve those records.",
          status: 409 as const,
        };
      }

      await transaction.product.delete({ where: { id } });
      return { deletedId: id };
    });
    if ("error" in outcome) return Response.json({ error: outcome.error }, { status: outcome.status });
    return Response.json({ deletedId: outcome.deletedId });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") {
      return Response.json({ error: "Product not found." }, { status: 404 });
    }
    console.error(`[DELETE /api/admin/products/${id}] Failed to delete product:`, error);
    return Response.json({ error: "The product could not be deleted." }, { status: 500 });
  }
}
