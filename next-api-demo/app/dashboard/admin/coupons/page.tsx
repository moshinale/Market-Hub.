import type { Metadata } from "next";
import AdminCoupons from "@/app/components/AdminCoupons";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "MarketHub Admin | Coupons" };

export default async function CouponsPage() {
  await requireRole("admin");
  const coupons = await prisma.coupon.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }] });
  return <AdminCoupons coupons={coupons} now={new Date()} />;
}
