import type { Metadata } from "next";
import Link from "next/link";
import Pagination from "@/app/components/Pagination";
import { findCustomers } from "@/lib/customers";
import { formatDate } from "@/lib/date-format";
import { formatPrice } from "@/lib/money";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "MarketHub Admin | Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/dashboard/admin/customers">) {
  await requireRole("admin");
  const params = await searchParams;
  const search = (typeof params.search === "string" ? params.search : "").trim().slice(0, 100);
  const { customers, total, page, pageCount } = await findCustomers(search, Number.parseInt(String(params.page), 10) || 1);
  const pageHref = (target: number) =>
    `/dashboard/admin/customers?${new URLSearchParams({ ...(search ? { search } : {}), page: String(target) })}`;

  return (
    <main className="adminProductsPage">
      <div className="adminProductsContainer">
        <section className="adminProductsIntro">
          <div>
            <p className="adminProductsEyebrow">PEOPLE</p>
            <h1>Customers</h1>
            <p>See who shops here, how often they order, and how much they have paid.</p>
          </div>
          <div className="adminProductSummary"><strong>{total}</strong><span>{search ? "matching" : "customers"}</span></div>
        </section>
        <section className="adminProductCatalog">
          <form className="adminSearchForm" action="/dashboard/admin/customers" role="search">
            <label className="adminProductSearch">Search by name or email<input type="search" name="search" defaultValue={search} maxLength={100} /></label>
            <button className="adminSubtleButton" type="submit">Search</button>
          </form>
          {customers.length === 0 ? <p className="adminProductEmpty">{search ? "No customers match that search." : "Customers appear here after they sign up."}</p> : (
            <div className="adminProductTableWrap">
              <table className="adminProductTable">
                <thead><tr><th>Customer</th><th>Joined</th><th>Orders</th><th>Last order</th><th>Total spent</th><th><span className="srOnly">Details</span></th></tr></thead>
                <tbody>{customers.map((customer) => (
                  <tr key={customer.id}>
                    <td><b>{customer.name}</b><small>{customer.email}</small></td>
                    <td>{formatDate(customer.createdAt)}</td>
                    <td>{customer.orderCount}</td>
                    <td>{customer.lastOrderAt ? formatDate(customer.lastOrderAt) : "Never"}</td>
                    <td>{formatPrice(customer.spent)}</td>
                    <td><Link className="adminTableLink" href={`/dashboard/admin/customers/${customer.id}`} aria-label={`View ${customer.name}`}>View →</Link></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <Pagination page={page} pageCount={pageCount} hrefFor={pageHref} />
        </section>
      </div>
    </main>
  );
}
