import { redirect } from "next/navigation";
import AccountSettings from "@/frontend/pages/AccountSettings";
import { prisma } from "@/backend/database/prisma";
import { getCurrentUser } from "@/backend/auth/session";

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");

  const [account, addresses, orders] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { emailVerifiedAt: true },
    }),
    prisma.address.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
    }),
    prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, status: true, total: true, createdAt: true, trackingCode: true },
    }),
  ]);

  return (
    <AccountSettings
      initialUser={{ id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: Boolean(account?.emailVerifiedAt) }}
      initialAddresses={addresses.map((address) => ({ ...address, createdAt: address.createdAt.toISOString() }))}
      initialOrders={orders.map((order) => ({ ...order, createdAt: order.createdAt.toISOString() }))}
    />
  );
}
