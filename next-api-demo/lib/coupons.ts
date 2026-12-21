import { prisma } from "@/lib/prisma";
import type { Coupon, Prisma } from "@/generated/prisma/client";

export class CouponError extends Error {}

type CouponDatabase = Pick<Prisma.TransactionClient, "coupon" | "order">;
const formatPrice = (value: number) => `$${value.toFixed(2)}`;

export const normalizeCouponCode = (code: string) => code.trim().toUpperCase();

export function getCouponDiscount(coupon: Pick<Coupon, "code" | "type" | "value" | "minimumSubtotal">, subtotal: number) {
  if (subtotal < coupon.minimumSubtotal) {
    throw new CouponError(`Coupon ${coupon.code} needs an order of at least ${formatPrice(coupon.minimumSubtotal)}.`);
  }
  const amount = coupon.type === "percent" ? subtotal * (coupon.value / 100) : coupon.value;
  // A discount can never be larger than the items it applies to.
  return Math.round(Math.min(amount, subtotal) * 100) / 100;
}

// Check a code for one customer without using it up.
export async function findUsableCoupon(code: string, userId: number, database: CouponDatabase = prisma) {
  const coupon = await database.coupon.findUnique({ where: { code: normalizeCouponCode(code) } });
  if (!coupon || !coupon.isActive) throw new CouponError("That coupon code is not valid.");
  if (coupon.expiresAt && coupon.expiresAt <= new Date()) throw new CouponError("That coupon has expired.");
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) throw new CouponError("That coupon has been fully used.");
  const alreadyUsed = await database.order.count({ where: { userId, couponCode: coupon.code, status: { not: "cancelled" } } });
  if (alreadyUsed > 0) throw new CouponError("You have already used that coupon.");
  return coupon;
}

// Count one use inside the order transaction. The condition stops two customers taking the last use.
export async function claimCoupon(coupon: Coupon, database: Pick<Prisma.TransactionClient, "coupon">) {
  const claimed = await database.coupon.updateMany({
    where: { id: coupon.id, isActive: true, ...(coupon.maxUses === null ? {} : { usedCount: { lt: coupon.maxUses } }) },
    data: { usedCount: { increment: 1 } },
  });
  if (claimed.count !== 1) throw new CouponError("That coupon has been fully used.");
}
