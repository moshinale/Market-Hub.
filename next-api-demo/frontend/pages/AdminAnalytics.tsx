"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import QueryNotice from "@/frontend/components/QueryNotice";
import RevenueChart from "@/frontend/components/RevenueChart";
import { analyticsQuery } from "@/frontend/data/queries";
import { analyticsRanges } from "@/shared/analytics-ranges";
import type { AnalyticsRange } from "@/shared/analytics-ranges";
import { formatPrice } from "@/shared/money";

const readable = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replaceAll("-", " ");

function Change({ current, previous }: { current: number; previous: number }) {
  if (previous === 0) return <span>No earlier data to compare</span>;
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return <span>Same as the previous period</span>;
  return <span className={percent > 0 ? "changeUp" : "changeDown"}>{percent > 0 ? "▲ +" : "▼ "}{percent}% vs previous period</span>;
}

type BarRow = { key: string | number; label: string; value: number; text: string; note?: string };
function BarList({ rows, empty }: { rows: BarRow[]; empty: string }) {
  const largest = Math.max(0, ...rows.map((row) => row.value));
  if (largest === 0) return <p className="adminProductEmpty">{empty}</p>;
  return (
    <ul className="analyticsBars">
      {rows.map((row) => (
        <li key={row.key}>
          <span className="analyticsBarLabel" title={row.label}>{row.label}</span>
          <span className="analyticsBarValue">{row.note && <small>{row.note}</small>}<strong>{row.text}</strong></span>
          <span className="analyticsBarTrack" aria-hidden="true"><span style={{ width: `${(row.value / largest) * 100}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

// The numbers come from the API. The links below change the range in the address, and the page asks again for that range.
export default function AdminAnalytics({ range }: { range: AnalyticsRange }) {
  const analytics = useQuery(analyticsQuery(range));
  if (!analytics.data) return <QueryNotice error={analytics.error} onRetry={() => void analytics.refetch()} />;
  const data = analytics.data;
  const { current, previous } = data;
  const cards = [
    { label: "Revenue", text: formatPrice(current.revenue), current: current.revenue, previous: previous.revenue },
    { label: "Paid orders", text: current.paidOrders.toLocaleString("en-US"), current: current.paidOrders, previous: previous.paidOrders },
    { label: "Average order", text: formatPrice(current.averageOrder), current: current.averageOrder, previous: previous.averageOrder },
    { label: "New customers", text: current.newCustomers.toLocaleString("en-US"), current: current.newCustomers, previous: previous.newCustomers },
  ];

  return (
    <main className="adminHomeContent">
      <section className="adminProductsIntro">
        <div>
          <p className="adminProductsEyebrow">STORE PERFORMANCE</p>
          <h1>Sales analytics</h1>
          <p>Revenue counts orders that are paid and not cancelled, by order date (UTC).</p>
        </div>
      </section>

      <nav className="analyticsRanges" aria-label="Date range">
        {analyticsRanges.map((item) => (
          <Link key={item.key} href={`/dashboard/admin/analytics?range=${item.key}`} className={item.key === range ? "selected" : undefined} aria-current={item.key === range ? "page" : undefined}>{item.label}</Link>
        ))}
      </nav>

      <section className="adminStatsGrid" aria-label="Key numbers">
        {cards.map((card) => (
          <article className="adminStatCard analyticsStat" key={card.label}>
            <p>{card.label}</p>
            <strong>{card.text}</strong>
            <Change current={card.current} previous={card.previous} />
          </article>
        ))}
      </section>

      <section className="adminHomePanel">
        <div className="adminPanelHeader">
          <div><p className="adminHomeEyebrow">REVENUE OVER TIME</p><h2>{range === "12m" ? "Monthly revenue" : "Daily revenue"}</h2></div>
          {data.cashToCollect > 0 && <p className="analyticsPending">{formatPrice(data.cashToCollect)} in cash still to collect</p>}
        </div>
        <RevenueChart key={range} points={data.series} />
      </section>

      <div className="analyticsPanels">
        <section className="adminHomePanel">
          <div className="adminPanelHeader"><div><p className="adminHomeEyebrow">BEST SELLERS</p><h2>Top products</h2></div></div>
          <BarList empty="No paid orders in this period." rows={data.topProducts.map((product) => ({ key: product.id, label: product.title, value: product.revenue, text: formatPrice(product.revenue), note: `${product.units} sold` }))} />
        </section>
        <section className="adminHomePanel">
          <div className="adminPanelHeader"><div><p className="adminHomeEyebrow">WHERE SALES COME FROM</p><h2>Sales by category</h2></div></div>
          <BarList empty="No paid orders in this period." rows={data.categories.map((category) => ({ key: category.name, label: readable(category.name), value: category.revenue, text: formatPrice(category.revenue) }))} />
        </section>
        <section className="adminHomePanel">
          <div className="adminPanelHeader"><div><p className="adminHomeEyebrow">ALL ORDERS</p><h2>Orders by status</h2></div></div>
          <BarList empty="No orders in this period." rows={data.statuses.map((item) => ({ key: item.status, label: readable(item.status), value: item.count, text: String(item.count) }))} />
        </section>
      </div>
      <p className="analyticsFootnote">Product and category totals are item prices only, before delivery fees and discounts.</p>
    </main>
  );
}
