import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";

// /shop is a short link to the one real storefront, so checkout options never differ between them.
export default async function ShopPage() {
  await requireRole("customer");
  redirect("/dashboard/customer");
}
