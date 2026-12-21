"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "@/app/components/AuthContext";
import { formatPrice } from "@/lib/money";
import { getSalePrice } from "@/lib/order-totals";
import type { Product } from "@/types/product";
import type { StoreUser } from "@/types/store";

type StoreHeaderProps = { user: StoreUser; cartCount: number; initialSearch?: string };

export default function StoreHeader({ user, cartCount, initialSearch = "" }: StoreHeaderProps) {
  const router = useRouter();
  const { logout } = useAuth();
  const [search, setSearch] = useState(initialSearch);
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<{ query: string; products: Product[] }>({ query: "", products: [] });
  const query = search.trim();
  const isCustomer = user?.role === "customer";

  // Ask the server for a few matches shortly after the customer stops typing.
  useEffect(() => {
    if (!open || query.length < 2) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      fetch(`/api/products?limit=6&search=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then((response) => response.ok ? response.json() : null)
        .then((data) => { if (data) setResults({ query, products: data.products }); })
        .catch(() => undefined);
    }, 180);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [open, query]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setOpen(false);
    router.push(`/shop${query ? `?search=${encodeURIComponent(query)}` : ""}#catalog`);
  }

  return (
    <header className="marketHeader">
      <Link className="marketBrand" href="/shop"><span>Market</span>Hub</Link>
      <form className="marketSearchContainer" role="search" onSubmit={submitSearch} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
        <div className="marketSearch">
          <label className="srOnly" htmlFor="store-search">Search products</label>
          <input id="store-search" type="search" placeholder="Search products, brands and more" autoComplete="off" maxLength={100} value={search} onFocus={() => setOpen(true)} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }} onChange={(event) => { setSearch(event.target.value); setOpen(true); }} />
          <button type="submit" aria-label="Search">⌕</button>
        </div>
        {open && query.length >= 2 && results.query === query && (
          <div className="marketSearchSuggestions">
            {results.products.length > 0 ? (
              <ul>
                {results.products.map((product) => (
                  <li key={product.id}>
                    <Link href={`/products/${product.id}`} onClick={() => setOpen(false)}>
                      <span>{product.title}</span>
                      <small>{product.category.replaceAll("-", " ")} · {formatPrice(getSalePrice(product))}</small>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p>No matching products yet.</p>}
          </div>
        )}
      </form>
      <div className="marketAccount">
        <span className="marketWelcome">{isCustomer ? `Hello, ${user.name}` : user ? "Store preview" : "Welcome"}</span>
        <div className="marketAccountLinks">
          {isCustomer ? <>
            <Link className="marketTextButton" href="/account">My account</Link>
            <Link className="marketTextButton" href="/wishlist">Wishlist</Link>
            <button className="marketTextButton" type="button" onClick={() => void logout("/shop")}>Sign out</button>
          </> : user ? <Link className="marketTextButton" href={`/dashboard/${user.role}`}>Back to dashboard</Link> : <>
            <Link className="marketTextButton" href="/login">Sign in</Link>
            <Link className="marketTextButton" href="/signup">Create account</Link>
          </>}
        </div>
      </div>
      <Link className="marketHeaderAccountLink" href={isCustomer ? "/account" : user ? `/dashboard/${user.role}` : "/login"}>{isCustomer ? "Account" : user ? "Dashboard" : "Sign in"}</Link>
      {(!user || isCustomer) && <Link className="marketCartLink" href="/shop#shopping-cart" aria-label={`Shopping cart with ${cartCount} items`}>
        <span aria-hidden="true">🛒</span><span>Cart</span><b>{cartCount}</b>
      </Link>}
    </header>
  );
}
