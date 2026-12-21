import Link from "next/link";
import type { ReactNode } from "react";

type IconName = "overview" | "products" | "orders" | "store" | "arrow";

type AdminDashboardProps = {
  adminName: string;
  metrics: {
    activeProducts: number;
    lowStockCount: number;
    outOfStockCount: number;
    openOrders: number;
  };
  recentOrders: Array<{
    id: number;
    customerName: string;
    customerEmail: string;
    total: number;
    status: string;
    trackingCode: string | null;
    createdAt: string;
  }>;
  stockAlerts: Array<{
    id: number;
    title: string;
    category: string;
    stock: number;
    sku: string | null;
  }>;
};

function Icon({ name }: { name: IconName }) {
  const shapes: Record<IconName, ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    products: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v9" /></>,
    orders: <><path d="M6 3h12a2 2 0 0 1 2 2v16l-4-2-4 2-4-2-4 2V5a2 2 0 0 1 2-2Z" /><path d="M8 8h8M8 12h8" /></>,
    store: <><path d="M3 10h18l-1.5-6h-15L3 10Z" /><path d="M5 10v10h14V10M9 20v-6h6v6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
  };

  return <svg aria-hidden="true" className="adminIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>;
}

function formatPrice(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

function readableStatus(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default function AdminDashboard({
  adminName,
  metrics,
  recentOrders,
  stockAlerts,
}: AdminDashboardProps) {
  const displayName = adminName.trim() || "Administrator";
  const nameParts = displayName.split(/\s+/);
  const firstName = nameParts[0];

  const statCards = [
    { label: "Products", value: metrics.activeProducts, note: "Active in the shop", icon: "products" as const, tone: "orange", href: "/dashboard/admin/products" },
    { label: "Open orders", value: metrics.openOrders, note: "Awaiting fulfillment", icon: "orders" as const, tone: "blue", href: "/dashboard/admin/orders" },
    { label: "Low stock", value: metrics.lowStockCount, note: "1 to 5 units left", icon: "overview" as const, tone: "amber", href: "/dashboard/admin/inventory?filter=low" },
    { label: "Out of stock", value: metrics.outOfStockCount, note: "Need replenishment", icon: "store" as const, tone: "red", href: "/dashboard/admin/inventory?filter=out" },
  ];

  return (
    <div className="adminHomeContent">
          <section className="adminHomeWelcome">
            <div>
              <p className="adminHomeEyebrow">STORE OVERVIEW</p>
              <h1>Welcome, {firstName}</h1>
              <p>Manage your products, stock, and customer orders from one place.</p>
            </div>
            <Link className="adminPrimaryAction" href="/dashboard/admin/products#product-editor">Add a product <Icon name="arrow" /></Link>
          </section>

          <section className="adminStatsGrid" aria-label="Store summary">
            {statCards.map((card) => (
              <Link className="adminStatCard adminStatCardLink" href={card.href} key={card.label}>
                <div className={`adminStatIcon ${card.tone}`}><Icon name={card.icon} /></div>
                <p>{card.label}</p>
                <strong>{card.value.toLocaleString("en-US")}</strong>
                <span>{card.note}</span>
              </Link>
            ))}
          </section>

          <div className="adminHomePanels">
            <section className="adminHomePanel adminRecentPanel">
              <div className="adminPanelHeader">
                <div><p className="adminHomeEyebrow">LATEST ACTIVITY</p><h2>Recent orders</h2></div>
                <Link href="/dashboard/admin/orders">View order queue <Icon name="arrow" /></Link>
              </div>

              {recentOrders.length === 0 ? (
                <div className="adminHomeEmpty">
                  <span className="adminEmptyMark"><Icon name="orders" /></span>
                  <strong>No orders yet</strong>
                  <p>New customer orders will appear here.</p>
                  <Link href="/shop">Preview the storefront</Link>
                </div>
              ) : (
                <div className="adminOrderTableWrap">
                  <table className="adminOrderTable">
                    <thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Date</th><th>Total</th></tr></thead>
                    <tbody>{recentOrders.map((order) => (
                      <tr key={order.id}>
                        <td><Link className="adminTableLink" href={`/orders/${order.id}`}>#{order.id}</Link><small>{order.trackingCode || "No tracking code"}</small></td>
                        <td><strong>{order.customerName}</strong><small>{order.customerEmail}</small></td>
                        <td><span className={`adminOrderStatus status-${order.status.toLowerCase().replace(/[^a-z0-9-]/g, "")}`}>{readableStatus(order.status)}</span></td>
                        <td>{order.createdAt}</td>
                        <td className="adminOrderTotal">{formatPrice(order.total)}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="adminHomePanel adminStockPanel">
              <div className="adminPanelHeader">
                <div><p className="adminHomeEyebrow">INVENTORY HEALTH</p><h2>Stock alerts</h2></div>
                <Link href="/dashboard/admin/inventory">Manage <Icon name="arrow" /></Link>
              </div>

              {stockAlerts.length === 0 ? (
                <div className="adminStockAllGood"><span>✓</span><strong>Stock looks good</strong><p>No active products need restocking right now.</p></div>
              ) : (
                <ul className="adminStockList">{stockAlerts.map((product) => (
                  <li key={product.id}>
                    <span className={`adminStockProductMark ${product.stock === 0 ? "empty" : "low"}`}>{product.title.charAt(0).toUpperCase()}</span>
                    <span className="adminStockProductInfo"><strong>{product.title}</strong><small>{product.category}{product.sku ? ` · ${product.sku}` : ""}</small></span>
                    <span className={`adminStockCount ${product.stock === 0 ? "empty" : "low"}`}>{product.stock === 0 ? "Out" : `${product.stock} left`}</span>
                  </li>
                ))}</ul>
              )}
              <Link className="adminStockFooterLink" href="/dashboard/admin/inventory">Open inventory <span>→</span></Link>
            </section>
          </div>
    </div>
  );
}
