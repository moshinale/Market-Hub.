import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-api";
import { parseId } from "@/lib/customer-api";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// Coupons are switched off rather than deleted, because past orders refer to them.
export async function PATCH(request: Request, context: RouteContext<"/api/admin/coupons/[id]">) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  const id = parseId((await context.params).id);
  const result = z.object({ isActive: z.boolean() }).safeParse(await request.json().catch(() => null));
  if (!id || !result.success) return Response.json({ error: "Choose whether the coupon is on or off." }, { status: 400 });
  const changed = await prisma.coupon.updateMany({ where: { id }, data: { isActive: result.data.isActive } });
  if (changed.count !== 1) return Response.json({ error: "Coupon not found." }, { status: 404 });
  return Response.json({ id, isActive: result.data.isActive });
}
