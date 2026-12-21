import { z } from "zod";

// Shared by the coupon form and the API.
export const couponInputSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,20}$/, "Use 3 to 20 letters, numbers, or dashes for the code."),
  type: z.enum(["percent", "fixed"]),
  value: z.number("Enter a discount.").positive("Enter a discount above zero.").max(100_000, "Enter a smaller discount."),
  minimumSubtotal: z.number("Enter an amount, or leave this empty.").min(0, "The minimum cannot be below zero.").max(1_000_000, "Enter a smaller minimum.").default(0),
  maxUses: z.number("Enter a number, or leave this empty.").int("Enter a whole number.").min(1, "Allow at least 1 use.").max(1_000_000, "Enter a smaller number.").nullable().default(null),
  // The last day the coupon works, as YYYY-MM-DD.
  lastDay: z.iso.date("Choose a valid last day.").nullable().default(null),
}).refine((coupon) => coupon.type === "fixed" || coupon.value <= 100, { message: "A percentage discount cannot be more than 100.", path: ["value"] });
