"use client";

import Link from "next/link";
import { useState } from "react";
import ProductCard from "@/frontend/components/ProductCard";
import StoreFooter from "@/frontend/components/StoreFooter";
import StoreHeader from "@/frontend/components/StoreHeader";
import { useCart } from "@/frontend/hooks/useCart";
import { useWishlist } from "@/frontend/hooks/useWishlist";
import { getMinimumQuantity, MAX_ORDER_QUANTITY } from "@/shared/order-quantity";
import type { Product } from "@/shared/types/product";
import type { StoreUser } from "@/shared/types/store";

export default function WishlistPage({ user, initialProducts }: { user: StoreUser; initialProducts: Product[] }) {
  const cart = useCart(user);
  const { productIds } = useWishlist(user);
  // A product leaves the page as soon as its heart is cleared.
  const products = initialProducts.filter((product) => productIds.includes(product.id));
  const [message, setMessage] = useState("");

  function addToCart(product: Product) {
    const current = cart.lines.find((line) => line.id === product.id)?.quantity ?? 0;
    cart.setQuantity(product, Math.min(Math.max(current + 1, getMinimumQuantity(product)), product.stock, MAX_ORDER_QUANTITY));
    setMessage(`${product.title} added to cart.`);
  }

  return (
    <main className="marketplace">
      <StoreHeader user={user} cartCount={cart.count} />
      <div className="marketContainer wishlistContainer">
        <div className="wishlistHeading"><p className="marketEyebrow">SAVED FOR LATER</p><h1>Your wishlist</h1></div>
        {cart.error && <p className="checkoutError" role="alert">{cart.error}</p>}
        {message && !cart.error && <p className="cartNotice" role="status">{message}</p>}
        {products.length === 0 ? (
          <div className="emptyCatalog">Nothing saved yet. Select the heart on any product to keep it here. <Link href="/shop">Browse products</Link></div>
        ) : (
          <div className="marketProductGrid">
            {products.map((product, index) => (
              <ProductCard key={product.id} product={product} user={user} onAdd={addToCart} addDisabled={!cart.ready} loadImageFirst={index < 4} />
            ))}
          </div>
        )}
      </div>
      <StoreFooter user={user} />
    </main>
  );
}
