import "server-only";

import { prisma } from "@/backend/database/prisma";
import type { Product } from "@/shared/types/product";
import type { Product as DatabaseProduct } from "@/backend/generated/prisma/client";

export function parseImages(json: string) {
  const images = parseJson<unknown>(json, []);
  return Array.isArray(images) ? images.filter((image): image is string => typeof image === "string") : [];
}

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

// Convert the SQLite row into the product shape used by customer and admin pages.
export function toProductView(product: DatabaseProduct): Product {
  return {
    id: product.id,
    title: product.title,
    description: product.description,
    category: product.category,
    brand: product.brand,
    sku: product.sku,
    price: product.price,
    discountPercentage: product.discountPercentage,
    // Real customer ratings replace the sample rating as soon as there is one.
    rating: product.reviewAverage ?? product.rating,
    reviewCount: product.reviewCount,
    stock: product.stock,
    thumbnail: product.thumbnail,
    images: parseJson<string[]>(product.imagesJson, [product.thumbnail]),
    availabilityStatus: product.stock === 0
      ? "Out of stock"
      : product.stock < 10
        ? `Only ${product.stock} left`
        : "In stock",
    warrantyInformation: product.warrantyInformation,
    shippingInformation: product.shippingInformation,
    returnPolicy: product.returnPolicy,
    minimumOrderQuantity: product.minimumOrderQuantity,
    weight: product.weight,
    dimensions: product.dimensionsJson
      ? parseJson<{ width: number; height: number; depth: number } | null>(product.dimensionsJson, null)
      : null,
    reviews: parseJson<Product["reviews"]>(product.reviewsJson, []),
    isActive: product.isActive,
  };
}

// The whole catalog, archived products included, for the admin pages.
export async function getAdminProducts() {
  const records = await prisma.product.findMany({ orderBy: [{ isActive: "desc" }, { title: "asc" }] });
  return records.map((record) => ({ ...toProductView(record), reviews: undefined }));
}

export async function getActiveProductById(id: number) {
  const record = await prisma.product.findFirst({ where: { id, isActive: true } });
  return record ? toProductView(record) : null;
}
