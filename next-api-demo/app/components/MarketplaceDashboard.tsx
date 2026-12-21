"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@/types/product";
import { formatDate } from "@/lib/date-format";
import { shouldOptimizeProductImage } from "@/lib/image-optimization";
import { canBuyProduct, getMinimumQuantity, MAX_ORDER_QUANTITY } from "@/lib/order-quantity";
import { useAuth } from "@/app/components/AuthContext";

type CartLine = Product & { quantity: number };
type Order = {
  id: number;
  status: string;
  total: number;
  createdAt: string;
  trackingCode: string | null;
  paymentMethod: string;
  items: { id: number; title: string; quantity: number; unitPrice: number }[];
};
type MarketplaceProps = {
  user: { id: number; name: string };
  initialProducts: Product[];
  initialProductError: string;
  cardPaymentsEnabled: boolean;
  savedAddresses: SavedAddress[];
};
type SortMode = "featured" | "price-low" | "price-high" | "rating";
type SavedAddress = { id: number; label: string; recipientName: string; streetAddress: string; city: string; phone: string | null; isDefault: boolean };

const formatPrice = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
const salePrice = (product: Product) =>
  Math.round(product.price * (1 - product.discountPercentage / 100) * 100) / 100;

function ProductCardImage({ product }: { product: Product }) {
  const candidates = Array.from(new Set([...(product.images ?? []), product.thumbnail]))
    .filter((url): url is string => typeof url === "string" && url.length > 0);
  const [imageIndex, setImageIndex] = useState(0);
  const [allImagesFailed, setAllImagesFailed] = useState(false);

  if (allImagesFailed || candidates.length === 0) {
    return <Image src="/product-placeholder.svg" alt={`Image unavailable for ${product.title}`} width={400} height={300} />;
  }

  return (
    <Image
      src={candidates[imageIndex]}
      alt={product.title}
      width={400}
      height={300}
      unoptimized={!shouldOptimizeProductImage(candidates[imageIndex])}
      onError={() => {
        if (imageIndex < candidates.length - 1) setImageIndex((index) => index + 1);
        else setAllImagesFailed(true);
      }}
    />
  );
}

export default function MarketplaceDashboard({
  user,
  initialProducts,
  initialProductError,
  cardPaymentsEnabled,
  savedAddresses,
}: MarketplaceProps) {
  const router = useRouter();
  const { logout: signOut } = useAuth();
  const products = initialProducts;
  const [cart, setCart] = useState<Record<number, CartLine>>({});
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchSuggestionsOpen, setSearchSuggestionsOpen] = useState(false);
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<SortMode>("featured");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [cartAnnouncement, setCartAnnouncement] = useState("");
  const error = initialProductError;
  const [cartReady, setCartReady] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const preferredAddress = savedAddresses.find((address) => address.isDefault) ?? savedAddresses[0];
  const [shippingName, setShippingName] = useState(preferredAddress?.recipientName ?? user.name);
  const [shippingAddress, setShippingAddress] = useState(preferredAddress?.streetAddress ?? "");
  const [shippingCity, setShippingCity] = useState(preferredAddress?.city ?? "");
  const [checkoutMessage, setCheckoutMessage] = useState("");
  const [orderMessage, setOrderMessage] = useState("");
  const checkoutDialogRef = useRef<HTMLElement>(null);
  const checkoutTriggerRef = useRef<HTMLButtonElement>(null);

  const cartKey = `markethub-cart-${user.id}`;

  useEffect(() => {
    let active = true;
    async function restoreCart() {
      try {
        const saved = localStorage.getItem(cartKey);
        await Promise.resolve();
        if (active && saved) {
          const lines = JSON.parse(saved) as CartLine[];
          if (Array.isArray(lines)) {
            setCart(Object.fromEntries(lines
              .filter((line) => Number.isInteger(line.id) && Number.isInteger(line.quantity) && line.quantity > 0)
              .map((line) => [line.id, line])));
          }
        }
      }
      catch {
        localStorage.removeItem(cartKey);
      } finally {
        if (active) setCartReady(true);
      }
    }
    void restoreCart();
    async function fetchOrders() {
      try {
        const response = await fetch("/api/orders");
        const data = await response.json();
        if (active && response.ok) setOrders(data.orders as Order[]);
      } catch {
        if (active) setOrderMessage("Order history could not be loaded.");
      } finally {
        if (active) setOrdersLoading(false);
      }
    }
    void fetchOrders();
    return () => { active = false; };
  }, [cartKey]);

  useEffect(() => {
    if (cartReady) localStorage.setItem(cartKey, JSON.stringify(Object.values(cart)));
  }, [cart, cartKey, cartReady]);

  useEffect(() => {
    if (!checkoutOpen) return;
    const dialog = checkoutDialogRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = dialog?.querySelector<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]");
    first?.focus();
    function keepFocusInside(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setCheckoutOpen(false);
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]"));
      if (!focusable.length) return;
      const firstElement = focusable[0];
      const lastElement = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }
    document.addEventListener("keydown", keepFocusInside);
    return () => {
      document.removeEventListener("keydown", keepFocusInside);
      previousFocus?.focus();
    };
  }, [checkoutOpen]);

  const categories = useMemo(
    () => Array.from(new Set(products.map((product) => product.category))).sort(),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = products.filter((product) =>
      (category === "all" || product.category === category) &&
      (!inStockOnly || product.stock > 0) &&
      (!discountedOnly || product.discountPercentage > 0) &&
      (!query || `${product.title} ${product.description} ${product.category} ${product.brand ?? ""} ${product.sku ?? ""}`.toLowerCase().includes(query))
    );
    if (sort === "price-low") filtered.sort((a, b) => salePrice(a) - salePrice(b));
    if (sort === "price-high") filtered.sort((a, b) => salePrice(b) - salePrice(a));
    if (sort === "rating") filtered.sort((a, b) => b.rating - a.rating);
    return filtered;
  }, [category, discountedOnly, inStockOnly, products, search, sort]);

  // Build a short live suggestion list so products appear as the customer types.
  const searchSuggestions = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    return products
      .filter((product) => `${product.title} ${product.description} ${product.category} ${product.brand ?? ""} ${product.sku ?? ""}`.toLowerCase().includes(query))
      .sort((a, b) => Number(!a.title.toLowerCase().startsWith(query)) - Number(!b.title.toLowerCase().startsWith(query)))
      .slice(0, 6);
  }, [products, search]);

  const cartLines = Object.values(cart);
  const cartCount = cartLines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = Math.round(cartLines.reduce((sum, line) => sum + salePrice(line) * line.quantity, 0) * 100) / 100;
  const delivery = subtotal === 0 || subtotal >= 50 ? 0 : 5.99;
  const total = Math.round((subtotal + delivery) * 100) / 100;

  function addToCart(product: Product) {
    setCart((current) => ({
      ...current,
      [product.id]: {
        ...product,
        // The first click adds the minimum order; later clicks add one more.
        quantity: Math.min(
          Math.max((current[product.id]?.quantity ?? 0) + 1, getMinimumQuantity(product)),
          product.stock,
          MAX_ORDER_QUANTITY,
        ),
      },
    }));
    setCartAnnouncement(`${product.title} added to cart.`);
    setCheckoutMessage("");
  }

  function changeQuantity(productId: number, delta: number) {
    const currentLine = cart[productId];
    if (currentLine) setCartAnnouncement(`${currentLine.title} quantity updated.`);
    setCart((current) => {
      const line = current[productId];
      if (!line) return current;
      const minimum = getMinimumQuantity(line);
      // A cart saved before minimums were enforced jumps up to the minimum on the next increase.
      const quantity = delta > 0 ? Math.max(line.quantity + delta, minimum) : line.quantity + delta;
      if (quantity <= 0) {
        const next = { ...current };
        delete next[productId];
        return next;
      }
      return { ...current, [productId]: { ...line, quantity: Math.min(quantity, MAX_ORDER_QUANTITY) } };
    });
  }

  function removeFromCart(productId: number) {
    const removed = cart[productId];
    if (removed) setCartAnnouncement(`${removed.title} removed from cart.`);
    setCart((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCheckoutMessage("");
    setCheckingOut(true);
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shippingName: formData.get("shippingName"),
          shippingAddress: formData.get("shippingAddress"),
          shippingCity: formData.get("shippingCity"),
          paymentMethod: formData.get("paymentMethod"),
          items: cartLines.map((line) => ({ productId: line.id, quantity: line.quantity })),
        }),
      });
      const data = await response.json().catch(() => null) as { error?: string; order?: Order; checkoutUrl?: string } | null;
      if (!response.ok) {
        setCheckoutMessage(
          data?.error || `The server could not place this order (HTTP ${response.status}). Check the terminal running the app for details.`
        );
        return;
      }
      if (!data?.order?.id) {
        setCheckoutMessage("The server responded, but did not confirm the order. Check Recent orders before trying again.");
        return;
      }
      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return;
      }
      localStorage.removeItem(cartKey);
      setCart({});
      setCheckoutOpen(false);
      router.push(`/orders/${data.order.id}`);
    } catch {
      setCheckoutMessage("Could not connect to the app server. Make sure the terminal running `npm run dev` is still open, then try again.");
    } finally {
      setCheckingOut(false);
    }
  }

  return (
    <main className="marketplace">
      <a className="skipToCatalog" href="#catalog">Skip to products</a>
      <p className="srOnly" role="status" aria-live="polite" aria-atomic="true">{cartAnnouncement}</p>
      <header className="marketHeader">
        <a className="marketBrand" href="/dashboard/customer"><span>Market</span>Hub</a>
        <div className="marketSearchContainer">
          <label className="marketSearch">
            <span className="srOnly">Search products</span>
            <input
              type="search"
              placeholder="Search products, brands and more"
              aria-controls="market-product-suggestions market-product-results"
              aria-autocomplete="list"
              value={search}
              onFocus={() => setSearchSuggestionsOpen(true)}
              onBlur={(event) => {
                if (!event.currentTarget.closest(".marketSearchContainer")?.contains(event.relatedTarget as Node | null)) {
                  setSearchSuggestionsOpen(false);
                }
              }}
              onChange={(event) => {
                setSearch(event.target.value);
                setSearchSuggestionsOpen(true);
              }}
            />
            <span aria-hidden="true">⌕</span>
          </label>
          {search.trim() && searchSuggestionsOpen && (
            <div className="marketSearchSuggestions" id="market-product-suggestions" aria-label="Matching products">
              {searchSuggestions.length > 0 ? (
                <ul>
                  {searchSuggestions.map((product) => (
                    <li key={product.id}>
                      <Link href={`/products/${product.id}`} onClick={() => setSearchSuggestionsOpen(false)}>
                        <span>{product.title}</span>
                        <small>{product.category.replaceAll("-", " ")} · {formatPrice(salePrice(product))}</small>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p>No matching products yet.</p>}
            </div>
          )}
        </div>
        <div className="marketAccount">
          <span className="marketWelcome">Hello, {user.name}</span>
          <Link className="marketTextButton" href="/account">My account</Link>
          <button className="marketTextButton" type="button" onClick={() => void signOut()}>Sign out</button>
        </div>
        <Link className="marketHeaderAccountLink" href="/account">Account</Link>
        <a className="marketCartLink" href="#shopping-cart" aria-label={`Shopping cart with ${cartCount} items`}>
          <span aria-hidden="true">🛒</span><span>Cart</span><b>{cartCount}</b>
        </a>
      </header>

      <div className="marketContainer">
        <section className="marketHero">
          <div>
            <p className="marketEyebrow">THE EVERYDAY MARKETPLACE</p>
            <h1>Good finds.<br />Great prices.</h1>
            <p>Explore customer favourites across all your favourite categories.</p>
            <a href="#catalog">Shop deals <span aria-hidden="true">→</span></a>
          </div>
          <div className="heroOrb heroOrbOne" aria-hidden="true" />
          <div className="heroOrb heroOrbTwo" aria-hidden="true" />
          <div className="heroSticker" aria-hidden="true"><span>UP TO</span><strong>40%</strong><span>OFF</span></div>
        </section>

        {orderMessage && <p className="orderSuccess" role="status">✓ {orderMessage}</p>}

        <div className="marketLayout">
          <section className="catalogSection" id="catalog">
            <div className="catalogHeading">
              <div>
                <p className="marketEyebrow">MADE FOR YOUR DAY</p>
                <h2>Discover products</h2>
                <p aria-live="polite" aria-atomic="true">{`${filteredProducts.length} products to explore`}</p>
              </div>
              <label className="sortControl">Sort by
                <select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value as SortMode)}>
                  <option value="featured">Featured</option>
                  <option value="rating">Top rated</option>
                  <option value="price-low">Price: low to high</option>
                  <option value="price-high">Price: high to low</option>
                </select>
              </label>
            </div>

            <div className="categoryChips" role="group" aria-label="Filter by category">
              <button className={category === "all" ? "selected" : ""} type="button" aria-pressed={category === "all"} onClick={() => setCategory("all")}>Everything</button>
              {categories.map((item) => (
                <button className={category === item ? "selected" : ""} key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>
                  {item.replaceAll("-", " ")}
                </button>
              ))}
            </div>

            <div className="catalogQuickFilters" role="group" aria-label="More product filters">
              <label><input type="checkbox" checked={inStockOnly} onChange={(event) => setInStockOnly(event.target.checked)} /> In stock</label>
              <label><input type="checkbox" checked={discountedOnly} onChange={(event) => setDiscountedOnly(event.target.checked)} /> On sale</label>
              {(search || category !== "all" || inStockOnly || discountedOnly) && <button type="button" onClick={() => { setSearch(""); setCategory("all"); setInStockOnly(false); setDiscountedOnly(false); }}>Clear filters</button>}
            </div>

            {error && <div className="marketNotice" role="alert">{error} <button type="button" onClick={() => window.location.reload()}>Try again</button></div>}
            {!error && filteredProducts.length === 0 && <div className="emptyCatalog" role="status" aria-live="polite">{products.length === 0 ? "The catalog is empty. A store admin can import sample products or add products from Products & inventory." : <>No products match your filters. Try a different search or <button type="button" onClick={() => { setSearch(""); setCategory("all"); setInStockOnly(false); setDiscountedOnly(false); }}>clear filters</button>.</>}</div>}

            <div className="marketProductGrid" id="market-product-results">
              {filteredProducts.map((product) => (
                <article className="marketProductCard" key={product.id}>
                  <Link className="marketProductImage" href={`/products/${product.id}`} aria-label={`View ${product.title}`}>
                    {product.discountPercentage > 0 && <span className="discountBadge">-{Math.round(product.discountPercentage)}%</span>}
                    <ProductCardImage product={product} />
                  </Link>
                  <div className="marketProductInfo">
                    <span className="marketProductCategory">{product.category.replaceAll("-", " ")}</span>
                    <h3><Link className="marketProductTitle" href={`/products/${product.id}`}>{product.title}</Link></h3>
                    <p className="marketProductDescription">{product.description}</p>
                    <div className="marketRating"><span>★</span> {product.rating.toFixed(1)} <small>customer rating</small></div>
                    <div className="marketPriceRow">
                      <strong>{formatPrice(salePrice(product))}</strong>
                      {product.discountPercentage > 0 && <del>{formatPrice(product.price)}</del>}
                    </div>
                    {getMinimumQuantity(product) > 1 && <p className="marketMinimumOrder">Minimum order: {getMinimumQuantity(product)}</p>}
                    <Link className="detailsLink" href={`/products/${product.id}`}>View product details <span aria-hidden="true">→</span></Link>
                    <button className="addCartButton" type="button" onClick={() => addToCart(product)} disabled={!canBuyProduct(product)}>
                      {canBuyProduct(product) ? "Add to cart" : product.stock < 1 ? "Out of stock" : "Not enough stock"} <span aria-hidden="true">{canBuyProduct(product) ? "＋" : "–"}</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <section className="orderHistory" aria-labelledby="orders-heading">
              <div className="orderHistoryHeading">
                <div><p className="marketEyebrow">YOUR PURCHASES</p><h2 id="orders-heading">Recent orders</h2></div>
                {orderMessage && <span className="orderHistoryStatus">{orderMessage}</span>}
              </div>
              {ordersLoading ? (
                <p className="mutedText" role="status">Loading your recent orders…</p>
              ) : orders.length === 0 ? (
                <p className="mutedText">Your orders will appear here after checkout.</p>
              ) : (
                <div className="orderList">
                  {orders.map((order) => (
                    <details className="orderCard" key={order.id}>
                      <summary>
                        <span><b>Order #{order.id}</b><small>{formatDate(order.createdAt)}</small></span>
                        <span className="orderStatus">{order.status}</span>
                        <strong>{formatPrice(order.total)}</strong>
                      </summary>
                      <ul>{order.items.map((item) => <li key={item.id}>{item.title} × {item.quantity}</li>)}</ul>
                      <Link className="orderTrackLink" href={`/orders/${order.id}`}>Track or edit order <span aria-hidden="true">→</span></Link>
                    </details>
                  ))}
                </div>
              )}
            </section>
          </section>

          <aside className="cartPanel" id="shopping-cart" aria-label="Shopping cart">
            <div className="cartPanelHeading"><div><p className="marketEyebrow">READY WHEN YOU ARE</p><h2>Your cart</h2></div><span className="cartCountPill">{cartCount}</span></div>
            {cartLines.length === 0 ? (
              <div className="emptyCart"><div aria-hidden="true">🛍️</div><h3>Your cart is waiting</h3><p>Add something you love and it will show up here.</p><a href="#catalog">Browse products</a></div>
            ) : (
              <>
                <ul className="cartItems">
                  {cartLines.map((line) => (
                    <li className="cartItem" key={line.id}>
                      <Image src={line.thumbnail} alt="" width={72} height={72} unoptimized={!shouldOptimizeProductImage(line.thumbnail)} />
                      <div className="cartItemInfo"><h3>{line.title}</h3><strong>{formatPrice(salePrice(line))}</strong>
                        <div className="quantityControl" aria-label={`Quantity for ${line.title}`}>
                          <button type="button" aria-label={`Decrease quantity of ${line.title}`} onClick={() => changeQuantity(line.id, -1)} disabled={getMinimumQuantity(line) > 1 && line.quantity <= getMinimumQuantity(line)}>−</button>
                          <span>{line.quantity}</span>
                          <button type="button" aria-label={`Increase quantity of ${line.title}`} onClick={() => changeQuantity(line.id, 1)}>+</button>
                          <button className="removeCartItem" type="button" aria-label={`Remove ${line.title} from cart`} onClick={() => removeFromCart(line.id)}>Remove</button>
                        </div>
                        {getMinimumQuantity(line) > 1 && <small className="marketMinimumOrder">Minimum order: {getMinimumQuantity(line)}</small>}
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="cartTotals">
                  <p><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></p>
                  <p><span>Delivery</span><strong>{delivery === 0 ? "Free" : formatPrice(delivery)}</strong></p>
                  {delivery > 0 && <small>Free delivery on orders over $50.</small>}
                  <p className="cartGrandTotal"><span>Total</span><strong>{formatPrice(total)}</strong></p>
                </div>
                <button ref={checkoutTriggerRef} className="checkoutButton" type="button" onClick={() => { setCheckoutMessage(""); setCheckoutOpen(true); }}>Continue to checkout <span aria-hidden="true">→</span></button>
                <p className="secureCheckout">🔒 Protected checkout</p>
              </>
            )}
          </aside>
        </div>
      </div>

      {checkoutOpen && (
        <div className="checkoutBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCheckoutOpen(false); }}>
          <section ref={checkoutDialogRef} className="checkoutDialog" role="dialog" aria-modal="true" aria-labelledby="checkout-heading" aria-busy={checkingOut}>
            <button className="closeCheckout" type="button" aria-label="Close checkout" onClick={() => setCheckoutOpen(false)}>×</button>
            <p className="marketEyebrow">ALMOST YOURS</p>
            <h2 id="checkout-heading">Delivery details</h2>
            <p>Review your delivery details and choose how to pay.</p>
            <form onSubmit={placeOrder} className="checkoutForm">
              {savedAddresses.length > 0 && <label htmlFor="savedAddressChoice">Use a saved address
                <select id="savedAddressChoice" defaultValue={preferredAddress?.id ?? ""} onChange={(event) => {
                  const address = savedAddresses.find((item) => item.id === Number(event.target.value));
                  if (!address) return;
                  setShippingName(address.recipientName);
                  setShippingAddress(address.streetAddress);
                  setShippingCity(address.city);
                }}>
                  {savedAddresses.map((address) => <option key={address.id} value={address.id}>{address.label}{address.isDefault ? " · Default" : ""}</option>)}
                </select>
              </label>}
              <label htmlFor="shippingName">Full name</label>
              <input id="shippingName" name="shippingName" autoComplete="name" value={shippingName} onChange={(event) => setShippingName(event.target.value)} minLength={2} maxLength={100} required />
              <label htmlFor="shippingAddress">Street address</label>
              <input id="shippingAddress" name="shippingAddress" autoComplete="street-address" value={shippingAddress} onChange={(event) => setShippingAddress(event.target.value)} minLength={5} maxLength={240} required />
              <label htmlFor="shippingCity">City</label>
              <input id="shippingCity" name="shippingCity" autoComplete="address-level2" value={shippingCity} onChange={(event) => setShippingCity(event.target.value)} minLength={2} maxLength={100} required />
              <Link className="checkoutAddressLink" href="/account">Manage saved addresses</Link>
              <fieldset className="paymentChoices">
                <legend>Payment method</legend>
                <label><input type="radio" name="paymentMethod" value="cod" defaultChecked /> <span><b>Cash on delivery</b><small>Pay when your parcel arrives.</small></span></label>
                <label className={!cardPaymentsEnabled ? "paymentUnavailable" : ""}>
                  <input type="radio" name="paymentMethod" value="card" disabled={!cardPaymentsEnabled} />
                  <span><b>Card payment {!cardPaymentsEnabled && <em>Unavailable</em>}</b><small>{cardPaymentsEnabled ? "Secure checkout opens with Stripe. Your card details stay with Stripe." : "The store has not configured secure card checkout yet."}</small></span>
                </label>
              </fieldset>
              <div className="checkoutTotal"><span>Order total</span><strong>{formatPrice(total)}</strong></div>
              {checkoutMessage && <p className="checkoutError" role="alert">{checkoutMessage}</p>}
              <button className="checkoutButton" type="submit" disabled={checkingOut}>
                {checkingOut ? "Starting checkout…" : `Place order · ${formatPrice(total)}`}
              </button>
              <small>For card payments, MarketHub redirects to Stripe-hosted checkout. The store does not collect card numbers.</small>
            </form>
          </section>
        </div>
      )}

      <footer className="marketFooter"><a className="marketBrand" href="#top"><span>Market</span>Hub</a><p>Everyday finds, all in one place.</p><button className="marketTextButton" type="button" onClick={() => void signOut()}>Sign out</button></footer>
    </main>
  );
}
