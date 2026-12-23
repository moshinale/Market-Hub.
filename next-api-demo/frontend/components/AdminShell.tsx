"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTransition } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import { Icon } from "@/frontend/components/NavIcon";
import ThemeSwitcher from "@/frontend/components/ThemeSwitcher";
import { notificationsQuery } from "@/frontend/data/queries";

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
  const { data: notifications } = useQuery(notificationsQuery);
  const displayName = adminName.trim() || "Administrator";
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  // A red number on a menu item means that many things are waiting for someone.
  const badges: Record<string, number> = { "/dashboard/admin/orders": notifications?.newOrders ?? 0 };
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
                  {badges[link.href] > 0 && <span className="adminNavBadge" role="status" aria-label={`${badges[link.href]} new`}>{badges[link.href] > 99 ? "99+" : badges[link.href]}</span>}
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
