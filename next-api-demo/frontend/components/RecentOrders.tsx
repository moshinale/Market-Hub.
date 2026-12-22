import Link from "next/link";
import { formatDate } from "@/shared/date-format";
import { formatPrice } from "@/shared/money";

export type RecentOrder = {
  id: number; status: string; total: number; createdAt: Date;
  items: Array<{ id: number; title: string; quantity: number }>;
};

export default function RecentOrders({ orders }: { orders: RecentOrder[] }) {
  return (
    <section className="orderHistory" aria-labelledby="orders-heading">
      <div className="orderHistoryHeading"><div><p className="marketEyebrow">YOUR PURCHASES</p><h2 id="orders-heading">Recent orders</h2></div></div>
      {orders.length === 0 ? <p className="mutedText">Your orders will appear here after checkout.</p> : (
        <div className="orderList">
          {orders.map((order) => (
            <details className="orderCard" key={order.id}>
              <summary>
                <span><b>Order #{order.id}</b><small>{formatDate(order.createdAt)}</small></span>
                <span className={`orderStatus status-${order.status}`}>{order.status.replaceAll("_", " ")}</span>
                <strong>{formatPrice(order.total)}</strong>
              </summary>
              <ul>{order.items.map((item) => <li key={item.id}>{item.title} × {item.quantity}</li>)}</ul>
              <Link className="orderTrackLink" href={`/orders/${order.id}`}>Track or edit order <span aria-hidden="true">→</span></Link>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
