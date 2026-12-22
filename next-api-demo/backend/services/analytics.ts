import "server-only";

import { prisma } from "@/backend/database/prisma";

export const analyticsRanges = [
  { key: "7d", label: "Last 7 days", days: 7 },
  { key: "30d", label: "Last 30 days", days: 30 },
  { key: "90d", label: "Last 90 days", days: 90 },
  { key: "12m", label: "Last 12 months", days: 365 },
] as const;
export type AnalyticsRange = (typeof analyticsRanges)[number]["key"];

const DAY = 24 * 60 * 60 * 1000;
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const round = (value: number) => Math.round(value * 100) / 100;

export function parseAnalyticsRange(value: unknown): AnalyticsRange {
  return analyticsRanges.find((range) => range.key === value)?.key ?? "30d";
}

// All dates are UTC so the numbers do not depend on the server's time zone.
function getPeriod(range: AnalyticsRange, now: Date) {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (range === "12m") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
    const previousStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 23, 1));
    const buckets = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + index, 1));
      return { key: date.toISOString().slice(0, 7), label: `${monthNames[date.getUTCMonth()]} ${date.getUTCFullYear()}` };
    });
    return { start, previousStart, buckets, keyLength: 7 };
  }
  const days = analyticsRanges.find((item) => item.key === range)!.days;
  const start = new Date(today - (days - 1) * DAY);
  const buckets = Array.from({ length: days }, (_, index) => {
    const date = new Date(start.getTime() + index * DAY);
    return { key: date.toISOString().slice(0, 10), label: `${monthNames[date.getUTCMonth()]} ${date.getUTCDate()}` };
  });
  return { start, previousStart: new Date(start.getTime() - days * DAY), buckets, keyLength: 10 };
}

type SalesOrder = { total: number; status: string; paymentStatus: string };
// Only money the shop has received and kept counts as revenue.
const isSale = (order: SalesOrder) => order.paymentStatus === "paid" && order.status !== "cancelled";

function summarize(orders: SalesOrder[]) {
  const sales = orders.filter(isSale);
  const revenue = round(sales.reduce((sum, order) => sum + order.total, 0));
  return { revenue, paidOrders: sales.length, averageOrder: sales.length ? round(revenue / sales.length) : 0 };
}

export async function getSalesAnalytics(range: AnalyticsRange, now = new Date()) {
  const { start, previousStart, buckets, keyLength } = getPeriod(range, now);
  const customersSince = (from: Date, before?: Date) =>
    prisma.user.count({ where: { role: "customer", createdAt: { gte: from, ...(before ? { lt: before } : {}) } } });

  const [orders, previousOrders, newCustomers, previousCustomers] = await Promise.all([
    prisma.order.findMany({
      where: { createdAt: { gte: start }, status: { notIn: ["awaiting_payment", "cancellation_pending"] } },
      select: {
        total: true, status: true, paymentStatus: true, paymentMethod: true, createdAt: true,
        items: { select: { productId: true, title: true, unitPrice: true, quantity: true } },
      },
    }),
    prisma.order.findMany({
      where: { createdAt: { gte: previousStart, lt: start } },
      select: { total: true, status: true, paymentStatus: true },
    }),
    customersSince(start),
    customersSince(previousStart, start),
  ]);

  const series = buckets.map((bucket) => ({ ...bucket, revenue: 0, orders: 0 }));
  const seriesByKey = new Map(series.map((point) => [point.key, point]));
  const products = new Map<number, { id: number; title: string; units: number; revenue: number }>();
  for (const order of orders.filter(isSale)) {
    const point = seriesByKey.get(order.createdAt.toISOString().slice(0, keyLength));
    if (point) {
      point.revenue = round(point.revenue + order.total);
      point.orders += 1;
    }
    for (const item of order.items) {
      const product = products.get(item.productId) ?? { id: item.productId, title: item.title, units: 0, revenue: 0 };
      product.units += item.quantity;
      product.revenue = round(product.revenue + item.unitPrice * item.quantity);
      products.set(item.productId, product);
    }
  }

  const catalog = await prisma.product.findMany({ where: { id: { in: [...products.keys()] } }, select: { id: true, category: true } });
  const categoryById = new Map(catalog.map((product) => [product.id, product.category]));
  const categories = new Map<string, number>();
  for (const product of products.values()) {
    const category = categoryById.get(product.id) ?? "no longer sold";
    categories.set(category, round((categories.get(category) ?? 0) + product.revenue));
  }

  const statuses = new Map<string, number>();
  for (const order of orders) statuses.set(order.status, (statuses.get(order.status) ?? 0) + 1);

  return {
    current: { ...summarize(orders), newCustomers },
    previous: { ...summarize(previousOrders), newCustomers: previousCustomers },
    // Cash orders still on their way are expected income, not revenue.
    cashToCollect: round(orders
      .filter((order) => order.paymentMethod === "cod" && order.paymentStatus === "pending" && order.status !== "cancelled")
      .reduce((sum, order) => sum + order.total, 0)),
    series,
    topProducts: [...products.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    categories: [...categories].map(([name, revenue]) => ({ name, revenue })).sort((a, b) => b.revenue - a.revenue).slice(0, 6),
    statuses: ["placed", "confirmed", "processing", "shipped", "delivered", "cancelled"]
      .map((status) => ({ status, count: statuses.get(status) ?? 0 })),
  };
}
