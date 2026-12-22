import "server-only";

import { Prisma } from "@/backend/generated/prisma/client";
import { escapeLike } from "@/backend/services/catalog";
import { CUSTOMERS_PER_PAGE as PAGE_SIZE, defaultCustomerFilters } from "@/shared/customer-filters";
import type { CustomerFilters, CustomerSort } from "@/shared/customer-filters";
import type { CustomerDetails, CustomerPage } from "@/shared/types/api";
import { prisma } from "@/backend/database/prisma";

// "Spent" matches the analytics page: paid orders that were not cancelled.
const paidOrder = { paymentStatus: "paid", status: { not: "cancelled" } };
const visibleOrder = { status: { notIn: ["awaiting_payment", "cancellation_pending"] } };

const visibleSql = Prisma.sql`o."status" NOT IN ('awaiting_payment', 'cancellation_pending')`;
// Only these expressions can reach ORDER BY, so the sort in the address cannot inject SQL.
const sortColumns: Record<CustomerSort, Prisma.Sql> = {
  name: Prisma.sql`LOWER(u."name")`,
  joined: Prisma.sql`u."createdAt"`,
  orders: Prisma.sql`(SELECT COUNT(*) FROM "Order" o WHERE o."userId" = u."id" AND ${visibleSql})`,
  lastOrder: Prisma.sql`(SELECT MAX(o."createdAt") FROM "Order" o WHERE o."userId" = u."id" AND ${visibleSql})`,
  spent: Prisma.sql`(SELECT COALESCE(SUM(o."total"), 0) FROM "Order" o WHERE o."userId" = u."id" AND o."paymentStatus" = 'paid' AND o."status" <> 'cancelled')`,
};

// Sorting happens in the database, so it covers every customer and not only the page on screen.
export async function findCustomers(filters: Partial<CustomerFilters> = {}): Promise<CustomerPage> {
  const { search, page: requestedPage, sort, descending } = { ...defaultCustomerFilters, ...filters };
  const text = `%${escapeLike(search)}%`;
  const where = Prisma.sql`u."role" = 'customer'${search ? Prisma.sql` AND (u."name" LIKE ${text} ESCAPE '\\' OR u."email" LIKE ${text} ESCAPE '\\')` : Prisma.empty}`;
  const [{ total: rawTotal }] = await prisma.$queryRaw<[{ total: number | bigint }]>`SELECT COUNT(*) AS "total" FROM "User" u WHERE ${where}`;
  const total = Number(rawTotal);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, requestedPage), pageCount);

  const direction = descending ? Prisma.sql`DESC` : Prisma.sql`ASC`;
  const rows = await prisma.$queryRaw<Array<{ id: number | bigint }>>`
    SELECT u."id" FROM "User" u WHERE ${where}
    ORDER BY ${sortColumns[sort]} ${direction}, u."id" DESC
    LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`;
  const ids = rows.map((row) => Number(row.id));
  const accounts = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true, createdAt: true } });
  const users = ids.flatMap((id) => accounts.filter((account) => account.id === id));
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
      createdAt: user.createdAt.toISOString(),
      orderCount: ordersByUser.get(user.id)?._count._all ?? 0,
      lastOrderAt: ordersByUser.get(user.id)?._max.createdAt?.toISOString() ?? null,
      spent: spentByUser.get(user.id) ?? 0,
    })),
  };
}

export async function getCustomer(id: number): Promise<CustomerDetails | null> {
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
  return {
    ...customer,
    createdAt: customer.createdAt.toISOString(),
    emailVerifiedAt: customer.emailVerifiedAt?.toISOString() ?? null,
    orders: orders.map(({ _count, ...order }) => ({ ...order, createdAt: order.createdAt.toISOString(), itemCount: _count.items })),
    orderCount,
    spent: payments._sum.total ?? 0,
  };
}
