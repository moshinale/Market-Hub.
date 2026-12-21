import { requireCustomerApi } from "@/lib/customer-api";
import { getWishlistIds } from "@/lib/wishlist";

export async function GET() {
  const { customer, denied } = await requireCustomerApi();
  if (denied) return denied;
  return Response.json({ productIds: await getWishlistIds(customer.id) });
}
