"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import ThemeSwitcher from "@/frontend/components/ThemeSwitcher";
import { useDebounced } from "@/frontend/hooks/useDebounced";
import { formatPrice } from "@/shared/money";
import { getSalePrice } from "@/shared/order-totals";
import { productSuggestionsQuery } from "@/frontend/data/queries";
import type { StoreUser } from "@/shared/types/store";

type StoreHeaderProps = { user: StoreUser; cartCount: number; initialSearch?: string };

export default function StoreHeader({ user, cartCount, initialSearch = "" }: StoreHeaderProps) {
  const router = useRouter();
  const { logout } = useAuth();
  const [search, setSearch] = useState(initialSearch);
  const [open, setOpen] = useState(false);
  const query = search.trim();
  const isCustomer = user?.role === "customer";

  // Ask the server for a few matches shortly after the customer stops typing.
  const settledQuery = useDebounced(query, 180);
  const { data: suggestions } = useQuery({ ...productSuggestionsQuery(settledQuery), enabled: open && settledQuery.length >= 2 });

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setOpen(false);
    router.push(`/shop${query ? `?search=${encodeURIComponent(query)}` : ""}#catalog`);
  }

  return (
    <header className="marketHeader">
      <Link className="marketBrand" href="/shop"><span>Market</span>Hub</Link>
      <form className="marketSearchContainer" role="search" action="/shop" onSubmit={submitSearch} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
        <div className="marketSearch">
          <label className="srOnly" htmlFor="store-search">Search products</label>
          <input id="store-search" name="search" type="search" placeholder="Search products, brands and more" autoComplete="off" maxLength={100} value={search} onFocus={() => setOpen(true)} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }} onChange={(event) => { setSearch(event.target.value); setOpen(true); }} />
          <button type="submit" aria-label="Search">⌕</button>
        </div>
        {open && query.length >= 2 && settledQuery === query && suggestions && (
          <div className="marketSearchSuggestions">
            {suggestions.length > 0 ? (
              <ul>
                {suggestions.map((product) => (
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
          </> : user ? <>
            <Link className="marketTextButton" href={`/dashboard/${user.role}`}>Back to dashboard</Link>
            <button className="marketTextButton" type="button" onClick={() => void logout()}>Sign out</button>
          </> : <>
            <Link className="marketTextButton" href="/login">Sign in</Link>
            <Link className="marketTextButton" href="/signup">Create account</Link>
          </>}
        </div>
      </div>
      <Link className="marketHeaderAccountLink" href={isCustomer ? "/account" : user ? `/dashboard/${user.role}` : "/login"}>{isCustomer ? "Account" : user ? "Dashboard" : "Sign in"}</Link>
      <ThemeSwitcher />
      {(!user || isCustomer) && <Link className="marketCartLink" href="/shop#shopping-cart" aria-label={`Shopping cart with ${cartCount} items`}>
        <span aria-hidden="true">🛒</span><span>Cart</span><b>{cartCount}</b>
      </Link>}
    </header>
  );
}
