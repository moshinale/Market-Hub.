import { z } from "zod";
import { CouponError, findUsableCoupon, getCouponDiscount } from "@/lib/coupons";
import { requireCustomerApi } from "@/lib/customer-api";
import { getPricedOrderItems, ProductServiceError } from "@/lib/order-checkout";
import { orderItemsSchema } from "@/lib/order-input";
import { getOrderTotals } from "@/lib/order-totals";

export const runtime = "nodejs";

const checkSchema = z.object({ code: z.string().trim().min(1).max(30), items: orderItemsSchema });

// Preview a discount at checkout. The order route checks the coupon again before using it.
export async function POST(request: Request) {
  const { customer, denied } = await requireCustomerApi();
  if (denied) return denied;
  const result = checkSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return Response.json({ error: "Enter a coupon code." }, { status: 400 });

  try {
    const { subtotal } = getOrderTotals(await getPricedOrderItems(result.data.items));
    const coupon = await findUsableCoupon(result.data.code, customer.id);
    return Response.json({ code: coupon.code, discount: getCouponDiscount(coupon, subtotal) });
  } catch (error) {
    if (error instanceof CouponError || error instanceof ProductServiceError) {
      return Response.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
