"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatDateTime } from "@/lib/date-format";
import ResilientProductImage from "@/app/components/ResilientProductImage";

type FulfillmentOrder = {
  id: number;
  trackingCode: string | null;
  status: string;
  total: number;
  paymentMethod: string;
  paymentStatus: string;
  shippingName: string;
  shippingAddress: string;
  shippingCity: string;
  createdAt: string;
  user: { name: string; email: string };
  items: { id: number; title: string; quantity: number; thumbnail: string }[];
};

const nextStep: Record<string, { status: string; label: string }> = {
  placed: { status: "confirmed", label: "Confirm order" },
  confirmed: { status: "processing", label: "Start processing" },
  processing: { status: "shipped", label: "Mark as shipped" },
  shipped: { status: "delivered", label: "Mark as delivered" },
};

const isPaidCard = (order: FulfillmentOrder) => order.paymentMethod === "card" && order.paymentStatus === "paid";

function paymentLabel(order: FulfillmentOrder) {
  if (order.paymentMethod === "card") return `Card · ${order.paymentStatus.replaceAll("_", " ")}`;
  if (order.paymentMethod === "cod") return `Cash on delivery${order.paymentStatus === "paid" ? " · paid" : ""}`;
  return "Card · demo";
}

export default function StaffOrders({ embedded = false }: { embedded?: boolean } = {}) {
  const [orders, setOrders] = useState<FulfillmentOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const latestRequest = useRef(0);

  const loadOrders = useCallback(async (searchTerm: string) => {
    const requestNumber = ++latestRequest.current;
    setLoading(true);
    try {
      const query = searchTerm.trim();
      const url = query ? `/api/staff/orders?search=${encodeURIComponent(query)}` : "/api/staff/orders";
      const response = await fetch(url, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load orders.");
      if (requestNumber === latestRequest.current) {
        setOrders(data.orders as FulfillmentOrder[]);
        setMessage("");
      }
    } catch (error) {
      if (requestNumber === latestRequest.current) {
        setOrders([]);
        setMessage(error instanceof Error ? error.message : "Could not load orders.");
      }
    } finally {
      if (requestNumber === latestRequest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const delay = search.trim() ? 220 : 0;
    const timeout = window.setTimeout(() => void loadOrders(search), delay);
    return () => window.clearTimeout(timeout);
  }, [loadOrders, search]);

  async function updateStatus(order: FulfillmentOrder, status: string) {
    if (status === "cancelled" && !window.confirm(isPaidCard(order)
      ? `Cancel order #${order.id} and refund the customer’s card? This cannot be undone.`
      : `Cancel order #${order.id}? This cannot be undone.`)) return;
    setBusyId(order.id);
    setMessage("");
    try {
      const response = await fetch("/api/staff/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, status }),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error || "Could not update this order.");
        return;
      }
      setOrders((current) => current.map((item) => item.id === order.id ? { ...item, status: data.order.status, paymentStatus: data.order.paymentStatus } : item));
      if (data.order.paymentStatus === "refund_failed") setMessage(`Order #${order.id} is cancelled, but Stripe could not complete the refund. Refund it from the Stripe dashboard.`);
    } catch {
      setMessage("Could not reach the server. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className={`staffOrdersPage${embedded ? " embeddedStaffOrdersPage" : ""}`}>
      {!embedded && <header className="orderHeader"><Link className="marketBrand" href="/dashboard/staff"><span>Market</span>Hub</Link><Link href="/dashboard/staff">Back to staff dashboard</Link></header>}
      <div className="staffOrdersContainer">
        <div className="staffOrdersTitle">
          <div><p className="marketEyebrow">FULFILLMENT DESK</p><h1>Customer orders</h1><p>Move each order through its next fulfillment step. Customers can see status updates on their tracking page.</p></div>
          <label className="staffOrderSearch">Find an order
            <input type="search" placeholder="Order number or customer email" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <button className="refreshStatus" type="button" onClick={() => void loadOrders(search)} disabled={loading}>↻ Refresh</button>
        </div>
        {message && <p className="orderPageMessage" role="alert">{message}</p>}
        {loading ? <p className="staffOrdersEmpty" role="status">{search.trim() ? "Searching orders…" : "Loading orders…"}</p> : orders.length === 0 ? <p className="staffOrdersEmpty">{message ? "Orders could not be loaded. Select Refresh to try again." : search.trim() ? "No orders match that order number or email." : "No customer orders yet."}</p> : <div className="staffOrderList" aria-live="polite">
          {orders.map((order) => <article className="staffOrderCard" key={order.id}>
            <div className="staffOrderCardHead"><div><p className="marketEyebrow">{order.trackingCode || `ORDER ${order.id}`}</p><h2>Order #{order.id}</h2><span>{formatDateTime(order.createdAt)}</span></div><span className={`orderStatus status-${order.status}`}>{order.status}</span></div>
            <div className="staffOrderDetails"><div><b>Customer</b><span>{order.user.name}</span><small>{order.user.email}</small></div><div><b>Deliver to</b><span>{order.shippingName}</span><small>{order.shippingAddress}, {order.shippingCity}</small></div><div><b>Payment</b><span>{paymentLabel(order)}</span><small>{new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(order.total)}</small></div></div>
            <ul className="staffOrderItems">{order.items.map((item) => <li key={item.id}><ResilientProductImage sources={[item.thumbnail]} alt={item.title} width={44} height={44} /><span>{item.title} × {item.quantity}</span></li>)}</ul>
            <div className="staffOrderActions">
              {nextStep[order.status] && <button type="button" onClick={() => updateStatus(order, nextStep[order.status].status)} disabled={busyId === order.id}>{busyId === order.id ? "Updating…" : nextStep[order.status].label}</button>}
              {["placed", "confirmed", "processing"].includes(order.status) && <button className="staffCancelOrder" type="button" onClick={() => updateStatus(order, "cancelled")} disabled={busyId === order.id}>{isPaidCard(order) ? "Cancel and refund" : "Cancel order"}</button>}
              <Link href={`/orders/${order.id}`}>Open tracking page →</Link>
            </div>
          </article>)}
        </div>}
      </div>
    </main>
  );
}
