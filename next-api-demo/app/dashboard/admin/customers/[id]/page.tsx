import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/backend/auth/session";
import { getCustomer } from "@/backend/services/customers";
import AdminCustomer from "@/frontend/pages/AdminCustomer";

export const metadata: Metadata = { title: "MarketHub Admin | Customer" };

export default async function CustomerPage({ params }: PageProps<"/dashboard/admin/customers/[id]">) {
  await requireRole("admin");
  const { id } = await params;
  const customer = /^\d{1,15}$/.test(id) ? await getCustomer(Number(id)) : null;
  if (!customer) notFound();
  return <AdminCustomer customer={customer} />;
}
