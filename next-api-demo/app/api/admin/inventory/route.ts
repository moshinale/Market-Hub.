import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-api";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const stockQuantity = z.union([
  z.number(),
  z.string().trim().min(1).regex(/^\d+$/, "Stock must be a whole number.").transform(Number),
]).pipe(z.number().int().min(0).max(1_000_000));

const inventoryUpdateSchema = z.object({
  productId: z.number().int().positive(),
  stock: stockQuantity,
}).strict();

// Inventory changes have their own endpoint so catalog edits cannot overwrite stock.
export async function PATCH(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const body = await request.json().catch(() => null);
  const result = inventoryUpdateSchema.safeParse(body);
  if (!result.success) {
    return Response.json(
      { error: result.error.issues[0]?.message ?? "Enter a whole stock quantity from 0 to 1,000,000." },
      { status: 400 }
    );
  }

  try {
    const product = await prisma.product.update({
      where: { id: result.data.productId },
      data: { stock: result.data.stock },
      select: { id: true, stock: true },
    });
    return Response.json({ product });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") {
      return Response.json({ error: "Product not found." }, { status: 404 });
    }
    console.error("[PATCH /api/admin/inventory] Failed to update stock:", error);
    return Response.json({ error: "The stock quantity could not be saved." }, { status: 500 });
  }
}
