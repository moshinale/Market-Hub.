import MarketplaceDashboard from "@/app/components/MarketplaceDashboard";
import { requireRole } from "@/lib/session";
import { loadMarketplaceProducts } from "@/lib/products";

export default async function ShopPage() {
  const user = await requireRole("customer");
  const { products, error } = await loadMarketplaceProducts();

  return (
    <MarketplaceDashboard
      user={{ id: user.id, name: user.name }}
      initialProducts={products}
      initialProductError={error} cardPaymentsEnabled={false} savedAddresses={[]}    />
  );
}
