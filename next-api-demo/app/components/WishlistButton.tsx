"use client";

import Link from "next/link";
import { useState } from "react";
import type { StoreUser } from "@/types/store";

type WishlistButtonProps = {
  user: StoreUser;
  product: { id: number; title: string };
  initialSaved: boolean;
  onChange?: (saved: boolean) => void;
};

export default function WishlistButton({ user, product, initialSaved, onChange }: WishlistButtonProps) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);

  if (!user) return <Link className="wishlistButton" href={`/login?next=/products/${product.id}`} aria-label={`Sign in to save ${product.title}`} title="Sign in to save this product">♡</Link>;
  if (user.role !== "customer") return null;

  async function toggle() {
    const next = !saved;
    setSaved(next);
    setBusy(true);
    try {
      const response = await fetch(`/api/wishlist/${product.id}`, { method: next ? "PUT" : "DELETE" });
      if (!response.ok) throw new Error("not saved");
      onChange?.(next);
    } catch {
      setSaved(!next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className={`wishlistButton${saved ? " saved" : ""}`} type="button" aria-pressed={saved} aria-label={`Save ${product.title} to wishlist`} title={saved ? "Remove from wishlist" : "Save to wishlist"} disabled={busy} onClick={() => void toggle()}>
      {saved ? "♥" : "♡"}
    </button>
  );
}
