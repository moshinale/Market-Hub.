"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import ResilientProductImage from "@/frontend/components/ResilientProductImage";
import { useDebounced } from "@/frontend/hooks/useDebounced";
import { apiRequest } from "@/frontend/data/api-client";
import { formatDateTime } from "@/shared/date-format";
import { formatPrice } from "@/shared/money";
import { adminProductsQuery, notificationsQuery, orderQuery, staffOrdersQuery } from "@/frontend/data/queries";
import type { StaffOrder } from "@/shared/types/api";

const nextStep: Record<string, { status: string; label: string }> = {
  placed: { status: "confirmed", label: "Confirm order" },
  confirmed: { status: "processing", label: "Start processing" },
  processing: { status: "shipped", label: "Mark as shipped" },
  shipped: { status: "delivered", label: "Mark as delivered" },
};

const isPaidCard = (order: StaffOrder) => order.paymentMethod === "card" && order.paymentStatus === "paid";

function paymentLabel(order: StaffOrder) {
  if (order.paymentMethod === "card") return `Card · ${order.paymentStatus.replaceAll("_", " ")}`;
  if (order.paymentMethod === "cod") return `Cash on delivery${order.paymentStatus === "paid" ? " · paid" : ""}`;
  return "Card · demo";
}

export default function StaffOrders({ embedded = false }: { embedded?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { logout } = useAuth();
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const { data: orders = [], error, isPending, isFetching, isPlaceholderData, refetch } = useQuery(staffOrdersQuery(useDebounced(search.trim(), 220)));

  const change = useMutation({
    mutationFn: ({ order, status }: { order: StaffOrder; status: string }) =>
      apiRequest<{ order: Pick<StaffOrder, "status" | "paymentStatus"> }>("/api/staff/orders", { method: "PATCH", body: { orderId: order.id, status } }),
    onMutate: () => setMessage(""),
    onError: (problem) => setMessage(problem.message),
    onSuccess: ({ order: { status, paymentStatus } }, { order }) => {
      if (paymentStatus === "refund_failed") setMessage(`Order #${order.id} is cancelled, but Stripe could not complete the refund. Refund it from the Stripe dashboard.`);
      // Cancelling returns stock, so the product list may be out of date too.
      if (status === "cancelled") void queryClient.invalidateQueries(adminProductsQuery);
    },
    // Load the queue again even after an error, because another staff member may have moved the order.
    onSettled: (_result, _problem, { order }) => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["staff-orders"] }),
      // Confirming an order removes it from the red number on the menu.
      queryClient.invalidateQueries(notificationsQuery),
      queryClient.invalidateQueries({ queryKey: orderQuery(order.id).queryKey }),
    ]),
  });
  const isChanging = (order: StaffOrder) => change.isPending && change.variables.order.id === order.id;

  function updateStatus(order: StaffOrder, status: string) {
    if (status === "cancelled" && !window.confirm(isPaidCard(order)
      ? `Cancel order #${order.id} and refund the customer’s card? This cannot be undone.`
      : `Cancel order #${order.id}? This cannot be undone.`)) return;
    change.mutate({ order, status });
  }

  return (
    <main className={`staffOrdersPage${embedded ? " embeddedStaffOrdersPage" : ""}`}>
      {!embedded && <header className="orderHeader"><Link className="marketBrand" href="/dashboard/staff"><span>Market</span>Hub</Link><nav aria-label="Staff navigation"><Link href="/dashboard/staff">Back to staff dashboard</Link><button type="button" onClick={() => void logout()}>Sign out</button></nav></header>}
      <div className="staffOrdersContainer">
        <div className="staffOrdersTitle">
          <div><p className="marketEyebrow">FULFILLMENT DESK</p><h1>Customer orders</h1><p>Move each order through its next fulfillment step. Customers can see status updates on their tracking page.</p></div>
          <label className="staffOrderSearch">Find an order
            <input type="search" placeholder="Order number or customer email" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <button className="refreshStatus" type="button" onClick={() => void refetch()} disabled={isFetching}>↻ Refresh</button>
        </div>
        {(message || error) && <p className="orderPageMessage" role="alert">{message || error?.message}</p>}
        {isPending ? <p className="staffOrdersEmpty" role="status">Loading orders…</p> : orders.length === 0 ? <p className="staffOrdersEmpty">{error ? "Orders could not be loaded. Select Refresh to try again." : search.trim() ? "No orders match that order number or email." : "No customer orders yet."}</p> : <div className="staffOrderList" aria-busy={isPlaceholderData}>
          {orders.map((order) => <article className="staffOrderCard" key={order.id}>
            <div className="staffOrderCardHead"><div><p className="marketEyebrow">{order.trackingCode || `ORDER ${order.id}`}</p><h2>Order #{order.id}</h2><span>{formatDateTime(order.createdAt)}</span></div><span className={`orderStatus status-${order.status}`}>{order.status}</span></div>
            <div className="staffOrderDetails"><div><b>Customer</b><span>{order.user.name}</span><small>{order.user.email}</small></div><div><b>Deliver to</b><span>{order.shippingName}</span><small>{order.shippingAddress}, {order.shippingCity}</small></div><div><b>Payment</b><span>{paymentLabel(order)}</span><small>{formatPrice(order.total)}</small></div></div>
            <ul className="staffOrderItems">{order.items.map((item) => <li key={item.id}><ResilientProductImage sources={[item.thumbnail]} alt={item.title} width={44} height={44} /><span>{item.title} × {item.quantity}</span></li>)}</ul>
            <div className="staffOrderActions">
              {nextStep[order.status] && <button type="button" onClick={() => updateStatus(order, nextStep[order.status].status)} disabled={isChanging(order)}>{isChanging(order) ? "Updating…" : nextStep[order.status].label}</button>}
              {["placed", "confirmed", "processing"].includes(order.status) && <button className="staffCancelOrder" type="button" onClick={() => updateStatus(order, "cancelled")} disabled={isChanging(order)}>{isPaidCard(order) ? "Cancel and refund" : "Cancel order"}</button>}
              <Link href={`/orders/${order.id}`}>Open tracking page →</Link>
            </div>
          </article>)}
        </div>}
      </div>
    </main>
  );
}
