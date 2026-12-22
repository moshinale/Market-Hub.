import { requireCustomerApi } from "@/backend/auth/customer-api";
import { getWishlistIds } from "@/backend/services/wishlist";

export async function GET() {
  const { customer, denied } = await requireCustomerApi();
  if (denied) return denied;
  return Response.json({ productIds: await getWishlistIds(customer.id) });
}
