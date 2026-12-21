import type { Metadata } from "next";
import { redirect } from "next/navigation";
import WishlistPage from "@/app/wishlist/WishlistPage";
import { getProductsByIds } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "MarketHub | Wishlist" };

export default async function Wishlist() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/wishlist");
  if (user.role !== "customer") redirect(`/dashboard/${user.role}`);
  const items = await prisma.wishlistItem.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { productId: true } });
  return <WishlistPage user={{ id: user.id, name: user.name, role: user.role }} initialProducts={await getProductsByIds(items.map((item) => item.productId))} />;
}
