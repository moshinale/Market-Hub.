"use client";

import Link from "next/link";
import { useWishlist } from "@/frontend/hooks/useWishlist";
import type { StoreUser } from "@/shared/types/store";

type WishlistButtonProps = { user: StoreUser; product: { id: number; title: string } };

export default function WishlistButton({ user, product }: WishlistButtonProps) {
  const { productIds, toggle } = useWishlist(user);
  const saved = productIds.includes(product.id);

  if (!user) return <Link className="wishlistButton" href={`/login?next=/products/${product.id}`} aria-label={`Sign in to save ${product.title}`} title="Sign in to save this product">♡</Link>;
  if (user.role !== "customer") return null;

  return (
    <button className={`wishlistButton${saved ? " saved" : ""}`} type="button" aria-pressed={saved} aria-label={`Save ${product.title} to wishlist`} title={saved ? "Remove from wishlist" : "Save to wishlist"} disabled={toggle.isPending} onClick={() => toggle.mutate({ productId: product.id, saved: !saved })}>
      {saved ? "♥" : "♡"}
    </button>
  );
}
