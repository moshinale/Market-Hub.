import { redirect } from "next/navigation";
import StaffOrders from "@/app/components/StaffOrders";
import { getCurrentUser } from "@/lib/session";

export default async function StaffOrdersPage() {
  const user = await getCurrentUser();
  if (!user || (user.role !== "staff" && user.role !== "admin")) redirect("/login");
  return <StaffOrders />;
}
