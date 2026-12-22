"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import CartPanel from "@/frontend/components/CartPanel";
import CheckoutDialog from "@/frontend/components/CheckoutDialog";
import Pagination from "@/frontend/components/Pagination";
import ProductCard from "@/frontend/components/ProductCard";
import RecentOrders from "@/frontend/components/RecentOrders";
import StoreFooter from "@/frontend/components/StoreFooter";
import StoreHeader from "@/frontend/components/StoreHeader";
import { addressesQuery, recentOrdersQuery, shopQuery } from "@/frontend/data/queries";
import { useCart } from "@/frontend/hooks/useCart";
import { useCoupon } from "@/frontend/hooks/useCoupon";
import { getMinimumQuantity, MAX_ORDER_QUANTITY } from "@/shared/order-quantity";
import { getCatalogParams } from "@/shared/catalog-filters";
import type { CatalogFilters } from "@/shared/catalog-filters";
import type { RecentOrder, ShopCatalog } from "@/shared/types/api";
import type { Product } from "@/shared/types/product";
import type { SavedAddress, StoreUser } from "@/shared/types/store";

// The products, orders and addresses come from the API through TanStack Query.
// The page only passes who is signed in, the filters from the address, and the card setting.
type StorefrontProps = { user: StoreUser; filters: CatalogFilters; cardPaymentsEnabled: boolean };

const noOrders: RecentOrder[] = [];
const noAddresses: SavedAddress[] = [];
const emptyShop: ShopCatalog = { catalog: { products: [], total: 0, page: 1, pageCount: 1 }, categories: [], biggestDiscount: 0, error: "" };

// Filters live in the URL, so results can be shared, bookmarked, and reached with the Back button.
function getCatalogHref(filters: Partial<CatalogFilters>) {
  const query = getCatalogParams(filters);
  return `/shop${query ? `?${query}` : ""}`;
}

export default function Storefront({ user, filters, cardPaymentsEnabled }: StorefrontProps) {
  const router = useRouter();
  const [isUpdating, startUpdate] = useTransition();
  // The controls show the new choice at once, while the server is still finding the products.
  const [chosen, setChosen] = useOptimistic(filters);
  const customerId = user?.role === "customer" ? user.id : null;
  const shop = useQuery(shopQuery(filters));
  const { data: recentOrders = noOrders } = useQuery(recentOrdersQuery(customerId));
  const { data: addresses = noAddresses } = useQuery(addressesQuery(customerId));
  const { catalog, categories, biggestDiscount } = shop.data ?? emptyShop;
  const error = shop.error?.message ?? shop.data?.error ?? "";
  const cart = useCart(user);
  const coupon = useCoupon(user, cart.lines);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const isCustomer = user?.role === "customer";
  const hasFilters = Boolean(filters.search || filters.category || filters.inStock || filters.onSale);

  // Changing a filter always goes back to the first page of results.
  function applyFilters(change: Partial<CatalogFilters>) {
    const next = { ...chosen, page: 1, ...change };
    startUpdate(() => {
      setChosen(next);
      router.push(getCatalogHref(next), { scroll: false });
    });
  }

  function addToCart(product: Product) {
    const current = cart.lines.find((line) => line.id === product.id)?.quantity ?? 0;
    // The first click adds the minimum order; later clicks add one more.
    cart.setQuantity(product, Math.min(Math.max(current + 1, getMinimumQuantity(product)), product.stock, MAX_ORDER_QUANTITY));
    setAnnouncement(`${product.title} added to cart.`);
  }

  function changeQuantity(product: Product, quantity: number) {
    cart.setQuantity(product, quantity);
    setAnnouncement(quantity > 0 ? `${product.title} quantity is now ${quantity}.` : `${product.title} removed from cart.`);
  }

  return (
    <main className="marketplace">
      <a className="skipToCatalog" href="#catalog">Skip to products</a>
      <p className="srOnly" role="status">{announcement}</p>
      <StoreHeader key={filters.search} user={user} cartCount={cart.count} initialSearch={filters.search} />

      <div className="marketContainer">
        {!hasFilters && filters.page === 1 && <section className="marketHero">
          <div>
            <p className="marketEyebrow">THE EVERYDAY MARKETPLACE</p>
            <h1>Good finds.<br />Great prices.</h1>
            <p>Explore customer favourites across all your favourite categories.</p>
            <a href="#catalog">Shop deals <span aria-hidden="true">→</span></a>
          </div>
          <div className="heroOrb heroOrbOne" aria-hidden="true" />
          <div className="heroOrb heroOrbTwo" aria-hidden="true" />
          {biggestDiscount > 0 && <div className="heroSticker" aria-hidden="true"><span>UP TO</span><strong>{biggestDiscount}%</strong><span>OFF</span></div>}
        </section>}

        <div className={`marketLayout${cart.canShop ? "" : " marketLayoutPreview"}`}>
          <section className="catalogSection" id="catalog">
            <div className="catalogHeading">
              <div>
                <p className="marketEyebrow">MADE FOR YOUR DAY</p>
                <h2>{filters.search ? `Results for “${filters.search}”` : "Discover products"}</h2>
                <p role="status">{catalog.total} {catalog.total === 1 ? "product" : "products"} to explore</p>
              </div>
              <label className="sortControl">Sort by
                <select value={chosen.sort} onChange={(event) => applyFilters({ sort: event.target.value as CatalogFilters["sort"] })}>
                  <option value="featured">{filters.search ? "Best match" : "Featured"}</option>
                  <option value="rating">Top rated</option>
                  <option value="price-low">Price: low to high</option>
                  <option value="price-high">Price: high to low</option>
                </select>
              </label>
            </div>

            <nav className="categoryChips" aria-label="Categories">
              {["", ...categories].map((category) => (
                <Link key={category} className={category === filters.category ? "selected" : undefined} aria-current={category === filters.category ? "page" : undefined} href={getCatalogHref({ ...filters, category, page: 1 })} scroll={false} prefetch={false}>
                  {category ? category.replaceAll("-", " ") : "Everything"}
                </Link>
              ))}
            </nav>

            <div className="catalogQuickFilters" role="group" aria-label="More product filters">
              <label><input type="checkbox" checked={chosen.inStock} onChange={(event) => applyFilters({ inStock: event.target.checked })} /> In stock</label>
              <label><input type="checkbox" checked={chosen.onSale} onChange={(event) => applyFilters({ onSale: event.target.checked })} /> On sale</label>
              {hasFilters && <Link href={getCatalogHref({ sort: filters.sort })} scroll={false}>Clear filters</Link>}
            </div>

            {error ? <div className="marketNotice" role="alert">{error} <button type="button" onClick={() => void shop.refetch()}>Try again</button></div>
              : catalog.products.length === 0 && <div className="emptyCatalog">{hasFilters ? "No products match your filters. Try a different search or clear the filters." : "The catalog is empty. A store admin can add products or import samples from the Products page."}</div>}

            <div className="marketProductGrid" aria-busy={isUpdating}>
              {catalog.products.map((product, index) => (
                <ProductCard key={product.id} product={product} user={user} onAdd={cart.canShop ? addToCart : undefined} addDisabled={!cart.ready} loadImageFirst={index < 4} />
              ))}
            </div>
            <Pagination page={catalog.page} pageCount={catalog.pageCount} hrefFor={(page) => `${getCatalogHref({ ...filters, page })}#catalog`} />

            {isCustomer && <RecentOrders orders={recentOrders} />}
          </section>

          {cart.canShop && <CartPanel lines={cart.lines} count={cart.count} error={cart.error} coupon={coupon} signedIn={isCustomer} onQuantityChange={changeQuantity} onCheckout={() => setCheckoutOpen(true)} />}
        </div>
      </div>

      {checkoutOpen && user && <CheckoutDialog customerName={user.name} lines={cart.lines} coupon={coupon} addresses={addresses} cardPaymentsEnabled={cardPaymentsEnabled} waitUntilSaved={cart.waitUntilSaved} onClose={() => setCheckoutOpen(false)} onOrderPlaced={cart.clear} />}
      <StoreFooter user={user} />
    </main>
  );
}
