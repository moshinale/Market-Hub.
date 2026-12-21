import "server-only";

import { prisma } from "@/lib/prisma";

const PAGE_SIZE = 20;
// "Spent" matches the analytics page: paid orders that were not cancelled.
const paidOrder = { paymentStatus: "paid", status: { not: "cancelled" } };
const visibleOrder = { status: { notIn: ["awaiting_payment", "cancellation_pending"] } };

export async function findCustomers(search: string, requestedPage: number) {
  const where = {
    role: "customer",
    ...(search ? { OR: [{ name: { contains: search } }, { email: { contains: search } }] } : {}),
  };
  const total = await prisma.user.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, requestedPage), pageCount);

  const users = await prisma.user.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: { id: true, name: true, email: true, createdAt: true },
  });
  const ids = users.map((user) => user.id);
  // Let the database add up each customer's orders instead of loading them all.
  const [orders, payments] = await Promise.all([
    prisma.order.groupBy({ by: ["userId"], where: { userId: { in: ids }, ...visibleOrder }, _count: { _all: true }, _max: { createdAt: true } }),
    prisma.order.groupBy({ by: ["userId"], where: { userId: { in: ids }, ...paidOrder }, _sum: { total: true } }),
  ]);
  const ordersByUser = new Map(orders.map((row) => [row.userId, row]));
  const spentByUser = new Map(payments.map((row) => [row.userId, row._sum.total ?? 0]));

  return {
    total, page, pageCount,
    customers: users.map((user) => ({
      ...user,
      orderCount: ordersByUser.get(user.id)?._count._all ?? 0,
      lastOrderAt: ordersByUser.get(user.id)?._max.createdAt ?? null,
      spent: spentByUser.get(user.id) ?? 0,
    })),
  };
}

export async function getCustomer(id: number) {
  const customer = await prisma.user.findFirst({
    where: { id, role: "customer" },
    select: { id: true, name: true, email: true, createdAt: true, emailVerifiedAt: true },
  });
  if (!customer) return null;
  const [orders, orderCount, payments] = await Promise.all([
    prisma.order.findMany({
      where: { userId: id, ...visibleOrder },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, status: true, paymentStatus: true, total: true, createdAt: true, _count: { select: { items: true } } },
    }),
    prisma.order.count({ where: { userId: id, ...visibleOrder } }),
    prisma.order.aggregate({ where: { userId: id, ...paidOrder }, _sum: { total: true } }),
  ]);
  return { ...customer, orders, orderCount, spent: payments._sum.total ?? 0 };
}
