import type { Metadata } from "next";
import Storefront from "@/app/components/Storefront";
import { getCategories, parseCatalogFilters, searchCatalog, seedDemoCatalog } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { isStripeConfigured } from "@/lib/stripe-payments";

export const metadata: Metadata = {
  title: "MarketHub | Shop",
  description: "Browse everyday finds from MarketHub. No account needed to look around.",
};

async function loadCatalog(filters: ReturnType<typeof parseCatalogFilters>) {
  try {
    let categories = await getCategories();
    if (categories.length === 0) {
      await seedDemoCatalog();
      categories = await getCategories();
    }
    return { catalog: await searchCatalog(filters), categories, error: "" };
  } catch (error) {
    console.error("[/shop] Could not load the catalog:", error);
    return { catalog: { products: [], total: 0, page: 1, pageCount: 1 }, categories: [], error: "Products could not be loaded from the shop database." };
  }
}

// The public storefront. Anyone can browse; only customers see their own orders and addresses.
export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const filters = parseCatalogFilters(await searchParams);
  const user = await getCurrentUser();
  const customerId = user?.role === "customer" ? user.id : null;

  const [{ catalog, categories, error }, wishlist, recentOrders, addresses] = await Promise.all([
    loadCatalog(filters),
    customerId ? prisma.wishlistItem.findMany({ where: { userId: customerId }, select: { productId: true } }) : [],
    customerId ? prisma.order.findMany({
      where: { userId: customerId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, status: true, total: true, createdAt: true, items: { select: { id: true, title: true, quantity: true } } },
    }) : [],
    customerId ? prisma.address.findMany({
      where: { userId: customerId },
      orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
      select: { id: true, label: true, recipientName: true, streetAddress: true, city: true, phone: true, isDefault: true },
    }) : [],
  ]);

  return (
    <Storefront
      user={user && { id: user.id, name: user.name, role: user.role }}
      filters={filters}
      catalog={catalog}
      categories={categories}
      error={error}
      wishlistIds={wishlist.map((item) => item.productId)}
      recentOrders={recentOrders}
      addresses={addresses}
      cardPaymentsEnabled={isStripeConfigured()}
    />
  );
}
