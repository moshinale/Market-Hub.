import { isUniqueConstraintError, adminProductInputSchema, toProductWriteData } from "@/lib/admin-product-input";
import { requireAdminApi } from "@/lib/admin-api";
import { toProductView } from "@/lib/products";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const records = await prisma.product.findMany({ orderBy: [{ isActive: "desc" }, { title: "asc" }] });
  return Response.json({ products: records.map(toProductView) });
}

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const body = await request.json().catch(() => null);
  const result = adminProductInputSchema.safeParse(body);
  if (!result.success) {
    return Response.json(
      { error: result.error.issues[0]?.message ?? "Check the product details." },
      { status: 400 }
    );
  }

  try {
    const product = await prisma.product.create({
      data: {
        ...toProductWriteData(result.data),
        rating: 0,
        minimumOrderQuantity: 1,
        reviewsJson: "[]",
      },
    });
    return Response.json({ product: toProductView(product) }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return Response.json({ error: "That SKU is already assigned to another product." }, { status: 409 });
    }
    console.error("[POST /api/admin/products] Failed to create product:", error);
    return Response.json({ error: "The product could not be saved." }, { status: 500 });
  }
}
