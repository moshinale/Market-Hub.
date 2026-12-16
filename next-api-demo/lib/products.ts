import "server-only";

import { prisma } from "@/lib/prisma";
import { importSampleCatalogIfEmpty } from "@/lib/sample-catalog";
import type { Product } from "@/types/product";
import type { Product as DatabaseProduct } from "@/generated/prisma/client";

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
    rating: product.rating,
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

export async function loadMarketplaceProducts(): Promise<{
  products: Product[];
  error: string;
}> {
  try {
    let records = await prisma.product.findMany({
      where: { isActive: true },
      orderBy: { id: "asc" },
    });

    // Keep local demo installs ready to browse: seed once if no products have been added.
    // Production catalogs remain explicitly managed by administrators.
    if (records.length === 0 && process.env.NODE_ENV === "development") {
      await importSampleCatalogIfEmpty();
      records = await prisma.product.findMany({
        where: { isActive: true },
        orderBy: { id: "asc" },
      });
    }

    return { products: records.map(toProductView), error: "" };
  } catch {
    return {
      products: [],
      error: "Products could not be loaded from the shop database.",
    };
  }
}

export async function getActiveProductById(id: number) {
  const record = await prisma.product.findFirst({ where: { id, isActive: true } });
  return record ? toProductView(record) : null;
}
