"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import { Icon } from "@/frontend/components/NavIcon";
import type { IconName } from "@/frontend/components/NavIcon";
import ThemeSwitcher from "@/frontend/components/ThemeSwitcher";
import { orderUpdatesQuery } from "@/frontend/data/queries";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function pageTitle(pathname: string) {
  if (pathname.startsWith("/orders/")) return "Order tracking";
  if (pathname.startsWith("/orders")) return "My orders";
  if (pathname.startsWith("/wishlist")) return "Wishlist";
  if (pathname.startsWith("/account")) return "Account settings";
  return "My MarketHub";
}

// The parts of the Account page. They are always in the menu, so the customer can jump to one from any page.
const accountOptions: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/account#account-details", label: "Personal details", icon: "user" },
  { href: "/account#account-password", label: "Change password", icon: "lock" },
  { href: "/account#account-addresses", label: "Saved addresses", icon: "pin" },
  { href: "/account#account-orders", label: "Order history", icon: "orders" },
];

// The customer's menu on the left. It stays in place while the customer moves between these pages.
export default function CustomerShell({ user, children }: { user: { id: number; name: string }; children: ReactNode }) {
  const pathname = usePathname();
  const { logout } = useAuth();
  const { data: updates = [] } = useQuery(orderUpdatesQuery(user.id));
  const displayName = user.name.trim() || "Customer";
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const news = updates.length;

  const links: Array<{ href: string; label: string; icon: IconName; badge?: number; external?: boolean }> = [
    { href: "/shop", label: "Shop", icon: "store", external: true },
    { href: "/orders", label: "My orders", icon: "orders", badge: news },
    { href: "/wishlist", label: "Wishlist", icon: "heart" },
    { href: "/shop#shopping-cart", label: "Cart", icon: "cart", external: true },
    { href: "/account", label: "Account", icon: "user" },
  ];

  return (
    <div className="adminHomePage customerHomePage">
      <aside className="adminHomeSidebar">
        <Link href="/shop" className="adminHomeBrand" aria-label="MarketHub shop">
          <span className="adminHomeBrandMark">M</span>
          <span>Market<span>Hub</span></span>
        </Link>

        <div className="adminHomeNavGroup">
          <p className="adminHomeNavLabel">MY MARKETHUB</p>
          <nav className="adminHomeNav" aria-label="Customer navigation">
            {links.map((link) => {
              const selected = !link.external && isActive(pathname, link.href);
              return (
                <Link key={link.href} className={selected ? "selected" : undefined} href={link.href} aria-current={selected ? "page" : undefined}>
                  <Icon name={link.icon} />{link.label}
                  {link.badge ? <span className="adminNavBadge" role="status" aria-label={`${link.badge} new`}>{link.badge > 99 ? "99+" : link.badge}</span> : null}
                </Link>
              );
            })}
          </nav>

          <p className="adminHomeNavLabel customerSubLabel">MY ACCOUNT</p>
          <nav className="adminHomeNav customerSubNav" aria-label="Account options">
            {accountOptions.map((option) => <Link key={option.href} href={option.href}><Icon name={option.icon} />{option.label}</Link>)}
          </nav>

          {news > 0 && (
            <Link className="customerNoticeCard" href="/orders">
              <strong>{news === 1 ? "1 order has news" : `${news} orders have news`}</strong>
              <span>See what changed <span aria-hidden="true">→</span></span>
            </Link>
          )}
        </div>

        <div className="adminHomeSidebarBottom">
          <Link className={`adminHomeProfile${pathname.startsWith("/account") ? " selected" : ""}`} href="/account" aria-label={`Open account settings for ${displayName}`}>
            <span className="adminHomeAvatar">{initials || "C"}</span>
            <span><strong>{displayName}</strong><small>Customer</small></span>
          </Link>
        </div>
      </aside>

      <section className="adminHomeMain">
        <header className="adminHomeTopbar">
          <div><span className="adminHomeBreadcrumb">My MarketHub</span><span className="adminHomeBreadcrumbSlash">/</span><strong>{pageTitle(pathname)}</strong></div>
          <div className="adminHomeTopbarActions">
            <ThemeSwitcher />
            <Link className="adminRefreshButton" href="/shop">Continue shopping</Link>
            <button className="adminHomeSignOut" type="button" onClick={() => void logout("/shop")}>Sign out</button>
          </div>
        </header>
        {children}
      </section>
    </div>
  );
}
