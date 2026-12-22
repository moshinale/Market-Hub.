import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCustomer } from "@/backend/services/customers";
import { formatDate } from "@/shared/date-format";
import { formatPrice } from "@/shared/money";
import { requireRole } from "@/backend/auth/session";

export const metadata: Metadata = { title: "MarketHub Admin | Customer" };

export default async function CustomerPage({ params }: PageProps<"/dashboard/admin/customers/[id]">) {
  await requireRole("admin");
  const { id } = await params;
  const customer = /^\d{1,15}$/.test(id) ? await getCustomer(Number(id)) : null;
  if (!customer) notFound();

  return (
    <main className="adminProductsPage">
      <div className="adminProductsContainer">
        <Link className="adminTableLink" href="/dashboard/admin/customers">← All customers</Link>
        <section className="adminProductsIntro">
          <div>
            <p className="adminProductsEyebrow">CUSTOMER SINCE {formatDate(customer.createdAt).toUpperCase()}</p>
            <h1>{customer.name}</h1>
            <p>{customer.email} · {customer.emailVerifiedAt ? "Email verified" : "Email not verified"}</p>
          </div>
          <div className="adminProductSummary"><strong>{formatPrice(customer.spent)}</strong><span>total spent</span></div>
        </section>
        <section className="adminProductCatalog">
          <div className="adminProductSectionHeading"><div><p className="adminProductsEyebrow">PURCHASES</p><h2>Order history <span>{customer.orderCount}</span></h2></div></div>
          {customer.orders.length === 0 ? <p className="adminProductEmpty">This customer has not ordered yet.</p> : (
            <div className="adminProductTableWrap">
              <table className="adminProductTable">
                <thead><tr><th>Order</th><th>Date</th><th>Products</th><th>Status</th><th>Payment</th><th>Total</th></tr></thead>
                <tbody>{customer.orders.map((order) => (
                  <tr key={order.id}>
                    <td><Link className="adminTableLink" href={`/orders/${order.id}`}>#{order.id}</Link></td>
                    <td>{formatDate(order.createdAt)}</td>
                    <td>{order._count.items}</td>
                    <td><span className={`orderStatus status-${order.status}`}>{order.status}</span></td>
                    <td>{order.paymentStatus.replaceAll("_", " ")}</td>
                    <td>{formatPrice(order.total)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          {customer.orderCount > customer.orders.length && <p className="adminProductEmpty">Showing the latest {customer.orders.length} of {customer.orderCount} orders.</p>}
        </section>
      </div>
    </main>
  );
}
