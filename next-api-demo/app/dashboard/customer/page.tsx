import MarketplaceDashboard from "@/app/components/MarketplaceDashboard";
import { requireRole } from "@/lib/session";
import { loadMarketplaceProducts } from "@/lib/products";
import { isStripeConfigured } from "@/lib/stripe-payments";
import { prisma } from "@/lib/prisma";

export default async function CustomerDashboard() {
  const user = await requireRole("customer");
  const [{ products, error }, addresses] = await Promise.all([
    loadMarketplaceProducts(),
    prisma.address.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
      select: { id: true, label: true, recipientName: true, streetAddress: true, city: true, phone: true, isDefault: true },
    }),
  ]);

  return (
    <MarketplaceDashboard
      user={{ id: user.id, name: user.name }}
      initialProducts={products}
      initialProductError={error}
      cardPaymentsEnabled={isStripeConfigured()}
      savedAddresses={addresses}
    />
  );
}
