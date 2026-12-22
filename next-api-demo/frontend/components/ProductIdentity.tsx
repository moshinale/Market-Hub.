import Image from "next/image";
import { shouldOptimizeProductImage } from "@/frontend/utils/image-optimization";
import type { Product } from "@/shared/types/product";

// Admin tables search and sort by this text. The name comes first, so sorting is alphabetical by name.
export const getProductSearchText = (product: Product) => `${product.title} ${product.category} ${product.sku ?? ""}`;

export default function ProductIdentity({ product }: { product: Product }) {
  return (
    <div className="adminProductIdentity">
      <Image src={product.thumbnail} alt="" width={54} height={54} unoptimized={!shouldOptimizeProductImage(product.thumbnail)} />
      <div><b>{product.title}</b><small>{product.category}{product.sku ? ` · ${product.sku}` : ""}</small></div>
    </div>
  );
}
