import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";

// Customers shop at /shop. This address stays for old links and role redirects.
export default async function CustomerDashboard() {
  await requireRole("customer");
  redirect("/shop");
}
