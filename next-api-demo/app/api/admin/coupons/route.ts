import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-api";
import { isUniqueConstraintError } from "@/lib/admin-product-input";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const couponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,20}$/, "Use 3 to 20 letters, numbers, or dashes for the code."),
  type: z.enum(["percent", "fixed"]),
  value: z.number("Enter a discount.").positive("Enter a discount above zero.").max(100_000),
  minimumSubtotal: z.number().min(0).max(1_000_000).default(0),
  maxUses: z.number().int().min(1).max(1_000_000).nullable().default(null),
  // The last day the coupon works, as YYYY-MM-DD.
  lastDay: z.iso.date("Choose a valid last day.").nullable().default(null),
}).refine((coupon) => coupon.type === "fixed" || coupon.value <= 100, "A percentage discount cannot be more than 100.");

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  const result = couponSchema.safeParse(await request.json().catch(() => null));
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
