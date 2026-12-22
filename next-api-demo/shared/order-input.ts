import { z } from "zod";
import { MAX_ORDER_QUANTITY } from "@/shared/order-quantity";

// These rules are used twice: by the checkout form for quick feedback, and by the API,
// which never trusts what the browser sends.
export const deliverySchema = z.object({
  shippingName: z.string().trim().min(2, "Enter the full name of the person receiving the order.").max(100, "Use at most 100 characters."),
  shippingAddress: z.string().trim().min(5, "Enter a street address with at least 5 characters.").max(240, "Use at most 240 characters."),
  shippingCity: z.string().trim().min(2, "Enter a city.").max(100, "Use at most 100 characters."),
});

export const orderItemsSchema = z.array(z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(MAX_ORDER_QUANTITY),
})).min(1).max(50);

export const orderInputSchema = z.object({
  ...deliverySchema.shape,
  paymentMethod: z.enum(["cod", "card", "card_demo"]),
  couponCode: z.string().trim().max(30).optional(),
  items: orderItemsSchema,
}).superRefine((value, context) => {
  const ids = value.items.map((item) => item.productId);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", message: "Your order contains duplicate products." });
  }
});
