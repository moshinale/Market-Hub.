import { z } from "zod";
import { MAX_ORDER_QUANTITY } from "@/shared/order-quantity";

const imageUrl = z.string().trim().min(1, "Choose an image.").refine((value) => {
  if (value.startsWith("/") && !value.startsWith("//") && !value.split("/").includes("..")) return true;
  try {
    const protocol = new URL(value).protocol;
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}, "Use an http/https image URL or a path to an image inside public/.");

const productFields = {
  title: z.string().trim().min(2, "Enter a product name with at least 2 characters.").max(120, "Use at most 120 characters."),
  description: z.string().trim().min(5, "Describe the product in at least 5 characters.").max(2_000, "Use at most 2,000 characters."),
  category: z.string().trim().min(2, "Enter a category.").max(80, "Use at most 80 characters."),
  brand: z.string().trim().max(100).transform((value) => value || null).optional(),
  sku: z.string().trim().max(64).transform((value) => value || null).optional(),
  price: z.coerce.number("Enter a price.").min(0.01, "Enter a price of at least $0.01.").max(1_000_000, "Enter a price of at most $1,000,000."),
  discountPercentage: z.coerce.number("Enter a discount, or 0 for none.").min(0, "A discount cannot be below 0%.").max(100, "A discount cannot be more than 100%."),
  minimumOrderQuantity: z.coerce.number("Enter a minimum order quantity.").int("Use a whole number.").min(1, "The minimum order must be at least 1.").max(MAX_ORDER_QUANTITY, `The minimum order cannot be more than ${MAX_ORDER_QUANTITY}.`),
  thumbnail: imageUrl,
  images: z.array(imageUrl).max(10),
  shippingInformation: z.string().trim().max(300).transform((value) => value || null).optional(),
  warrantyInformation: z.string().trim().max(300).transform((value) => value || null).optional(),
  returnPolicy: z.string().trim().max(300).transform((value) => value || null).optional(),
  isActive: z.boolean(),
};

// New catalog entries start with zero stock. Staff update stock on the separate Inventory page.
export const adminProductInputSchema = z.object({
  ...productFields,
  images: productFields.images.default([]),
  isActive: productFields.isActive.default(true),
  minimumOrderQuantity: productFields.minimumOrderQuantity.default(1),
  stock: z.coerce.number().int().min(0).max(1_000_000).default(0),
});

// Product edits cannot change stock; that field belongs to the inventory workflow.
export const adminProductUpdateSchema = z.object(productFields).partial().strict().refine(
  (fields) => Object.keys(fields).length > 0,
  "Provide at least one product detail to update."
);

export type AdminProductInput = z.infer<typeof adminProductInputSchema>;
export type AdminProductUpdate = z.infer<typeof adminProductUpdateSchema>;

// Prisma stores image arrays as JSON text because this project uses SQLite.
export function toProductWriteData(input: AdminProductInput) {
  const { images, ...fields } = input;
  return {
    ...fields,
    imagesJson: JSON.stringify(images.length ? images : [input.thumbnail]),
  };
}

export function toProductUpdateData(input: AdminProductUpdate) {
  const { images, ...fields } = input;
  return {
    ...fields,
    ...(images !== undefined
      ? { imagesJson: JSON.stringify(images.length ? images : input.thumbnail ? [input.thumbnail] : []) }
      : {}),
  };
}

export function isUniqueConstraintError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
