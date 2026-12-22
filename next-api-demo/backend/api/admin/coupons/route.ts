import { requireAdminApi } from "@/backend/auth/admin-api";
import { isUniqueConstraintError } from "@/shared/admin-product-input";
import { couponInputSchema } from "@/shared/coupon-input";
import { getCoupons } from "@/backend/services/coupons";
import { prisma } from "@/backend/database/prisma";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;
  return Response.json({ coupons: await getCoupons() });
}

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  const result = couponInputSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return Response.json({ error: result.error.issues[0]?.message ?? "Check the coupon details." }, { status: 400 });

  const { lastDay, ...coupon } = result.data;
  // The coupon works through the end of its last day (UTC).
  const expiresAt = lastDay ? new Date(Date.parse(`${lastDay}T00:00:00Z`) + 24 * 60 * 60 * 1000) : null;
  if (expiresAt && expiresAt <= new Date()) return Response.json({ error: "Choose a last day that is not in the past." }, { status: 400 });
  try {
    return Response.json({ coupon: await prisma.coupon.create({ data: { ...coupon, expiresAt } }) }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) return Response.json({ error: "A coupon with that code already exists." }, { status: 409 });
    throw error;
  }
}
