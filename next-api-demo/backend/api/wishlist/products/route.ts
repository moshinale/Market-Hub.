import { requireCustomerApi } from "@/backend/auth/customer-api";
import { getProductsByIds } from "@/backend/services/catalog";
import { getWishlistIds } from "@/backend/services/wishlist";

// The saved products themselves, newest first, for the wishlist page.
export async function GET() {
  const { customer, denied } = await requireCustomerApi();
  if (denied) return denied;
  return Response.json({ products: await getProductsByIds(await getWishlistIds(customer.id)) });
}
