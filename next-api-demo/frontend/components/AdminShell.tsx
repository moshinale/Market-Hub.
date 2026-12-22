"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import ThemeSwitcher from "@/frontend/components/ThemeSwitcher";

type IconName = "overview" | "products" | "orders" | "store" | "users" | "chart" | "coupon" | "refresh";

function Icon({ name }: { name: IconName }) {
  const shapes: Record<IconName, ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    products: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v9" /></>,
    orders: <><path d="M6 3h12a2 2 0 0 1 2 2v16l-4-2-4 2-4-2-4 2V5a2 2 0 0 1 2-2Z" /><path d="M8 8h8M8 12h8" /></>,
    store: <><path d="M3 10h18l-1.5-6h-15L3 10Z" /><path d="M5 10v10h14V10M9 20v-6h6v6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    chart: <><path d="M4 4v16h16" /><path d="M8.5 16v-4M13 16V8M17.5 16v-6" /></>,
    coupon: <><path d="M3 9V6h18v3a3 3 0 0 0 0 6v3H3v-3a3 3 0 0 0 0-6Z" /><path d="M10 9v6" /></>,
    refresh: <><path d="M20 7v5h-5" /><path d="M4.9 9a7.5 7.5 0 0 1 12.4-2L20 12M4 17v-5h5" /><path d="M19.1 15a7.5 7.5 0 0 1-12.4 2L4 12" /></>,
  };

  return <svg aria-hidden="true" className="adminIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>;
}

function activeLink(pathname: string, href: string) {
  if (href === "/dashboard/admin") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function pageTitle(pathname: string) {
  if (pathname.startsWith("/dashboard/admin/analytics")) return "Sales analytics";
  if (pathname.startsWith("/dashboard/admin/coupons")) return "Coupons";
  if (pathname.startsWith("/dashboard/admin/customers")) return "Customers";
  if (pathname.startsWith("/dashboard/admin/products")) return "Products";
  if (pathname.startsWith("/dashboard/admin/inventory")) return "Inventory";
  if (pathname.startsWith("/dashboard/admin/orders")) return "Customer orders";
  if (pathname.startsWith("/dashboard/admin/account")) return "Account details";
  if (pathname.startsWith("/dashboard/admin/team")) return "Team accounts";
  return "Overview";
}

export default function AdminShell({ adminName, children }: { adminName: string; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();
  const [isRefreshing, startRefresh] = useTransition();
  const displayName = adminName.trim() || "Administrator";
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  const links = [
    { href: "/dashboard/admin", label: "Overview", icon: "overview" as const },
    { href: "/dashboard/admin/analytics", label: "Analytics", icon: "chart" as const },
    { href: "/dashboard/admin/products", label: "Products", icon: "products" as const },
    { href: "/dashboard/admin/inventory", label: "Inventory", icon: "store" as const },
    { href: "/dashboard/admin/orders", label: "Customer orders", icon: "orders" as const },
    { href: "/dashboard/admin/coupons", label: "Coupons", icon: "coupon" as const },
    { href: "/dashboard/admin/customers", label: "Customers", icon: "users" as const },
    { href: "/dashboard/admin/team", label: "Team", icon: "users" as const },
  ];

  return (
    <div className="adminHomePage">
      <aside className="adminHomeSidebar">
        <Link href="/dashboard/admin" className="adminHomeBrand" aria-label="MarketHub admin overview">
          <span className="adminHomeBrandMark">M</span>
          <span>Market<span>Hub</span></span>
        </Link>

        <div className="adminHomeNavGroup">
          <p className="adminHomeNavLabel">STORE</p>
          <nav className="adminHomeNav" aria-label="Admin navigation">
            {links.map((link) => {
              const selected = activeLink(pathname, link.href);
              return (
                <Link key={link.href} className={selected ? "selected" : undefined} href={link.href} aria-current={selected ? "page" : undefined}>
                  <Icon name={link.icon} />{link.label}
                </Link>
              );
            })}
            <Link href="/shop" target="_blank" rel="noopener noreferrer"><Icon name="store" />Visit storefront</Link>
          </nav>
        </div>

        <div className="adminHomeSidebarBottom">
          <Link className={`adminHomeProfile${pathname.startsWith("/dashboard/admin/account") ? " selected" : ""}`} href="/dashboard/admin/account" aria-current={pathname.startsWith("/dashboard/admin/account") ? "page" : undefined} aria-label={`Open account details for ${displayName}`}>
            <span className="adminHomeAvatar">{initials || "A"}</span>
            <span><strong>{displayName}</strong><small>{pathname.startsWith("/dashboard/admin/account") ? "Account details" : "Administrator"}</small></span>
          </Link>
        </div>
      </aside>

      <section className="adminHomeMain">
        <header className="adminHomeTopbar">
          <div><span className="adminHomeBreadcrumb">Store management</span><span className="adminHomeBreadcrumbSlash">/</span><strong>{pageTitle(pathname)}</strong></div>
          <div className="adminHomeTopbarActions">
            <div className="adminHomeTopbarUser"><span className="adminHomeOnlineDot" />Admin workspace</div>
            <ThemeSwitcher />
            <button className="adminRefreshButton" type="button" onClick={() => startRefresh(() => router.refresh())} disabled={isRefreshing}>
              <Icon name="refresh" />{isRefreshing ? "Refreshing" : "Refresh data"}
            </button>
            {/* In the top bar, so it stays on screen however long the menu gets. */}
            <button className="adminHomeSignOut" type="button" onClick={() => void logout()}>Sign out</button>
          </div>
        </header>
        {children}
      </section>
    </div>
  );
}
