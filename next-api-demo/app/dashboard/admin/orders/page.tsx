import StaffOrders from "@/app/components/StaffOrders";
import { requireRole } from "@/lib/session";

export default async function AdminOrdersPage() {
  await requireRole("admin");
  return <StaffOrders embedded />;
}
