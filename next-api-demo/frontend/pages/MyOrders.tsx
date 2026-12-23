"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { apiRequest } from "@/frontend/data/api-client";
import { orderUpdatesQuery, recentOrdersQuery } from "@/frontend/data/queries";
import { formatDate } from "@/shared/date-format";
import { formatPrice } from "@/shared/money";

const newsText: Record<string, string> = {
  confirmed: "Your order was confirmed.",
  processing: "Your order is being packed.",
  shipped: "Your order is on its way.",
  delivered: "Your order was delivered.",
  cancelled: "Your order was cancelled.",
};

function statusName(status: string) {
  return status.replaceAll("_", " ");
}

// The customer's own orders. Orders with news from the store are marked "New" until the customer opens them.
export default function MyOrders({ userId }: { userId: number }) {
  const queryClient = useQueryClient();
  const { data: orders = [] } = useQuery(recentOrdersQuery(userId));
  const { data: updates = [] } = useQuery(orderUpdatesQuery(userId));
  const newsByOrder = new Map(updates.map((update) => [update.orderId, update]));
  const markAll = useMutation({
    mutationFn: () => apiRequest("/api/orders/seen", { method: "POST", body: {} }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["order-updates"] }),
  });

  return (
    <main className="customerPage">
      <div className="customerPageHeading">
        <div><p className="marketEyebrow">YOUR PURCHASES</p><h1>My orders</h1></div>
        {updates.length > 0 && (
          <button className="customerMarkRead" type="button" disabled={markAll.isPending} onClick={() => markAll.mutate()}>Mark all as read</button>
        )}
      </div>

      {updates.length > 0 && (
        <p className="customerNewsBanner" role="status">
          <span aria-hidden="true" className="customerNewsDot" />
          {updates.length === 1 ? "1 of your orders has news." : `${updates.length} of your orders have news.`}
        </p>
      )}

      {orders.length === 0 ? (
        <div className="customerEmpty">
          <strong>No orders yet</strong>
          <p>Your orders will appear here after checkout.</p>
          <Link href="/shop">Browse products</Link>
        </div>
      ) : (
        <ul className="customerOrderList">
          {orders.map((order) => {
            const news = newsByOrder.get(order.id);
            return (
              <li key={order.id}>
                <Link className={`customerOrderCard${news ? " hasNews" : ""}`} href={`/orders/${order.id}`}>
                  <div className="customerOrderTop">
                    <span><b>Order #{order.id}</b><small>{formatDate(order.createdAt)}</small></span>
                    {news && <span className="customerNewTag">New</span>}
                    <span className={`orderStatus status-${order.status}`}>{statusName(order.status)}</span>
                  </div>
                  <p className="customerOrderItems">{order.items.map((item) => `${item.title} × ${item.quantity}`).join(", ")}</p>
                  {news && <p className="customerOrderNews">{newsText[news.status] ?? `Your order is now ${statusName(news.status)}.`}</p>}
                  <div className="customerOrderBottom"><strong>{formatPrice(order.total)}</strong><span>Track order <span aria-hidden="true">→</span></span></div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
