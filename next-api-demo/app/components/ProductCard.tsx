"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import WishlistButton from "@/app/components/WishlistButton";
import { shouldOptimizeProductImage } from "@/lib/image-optimization";
import { formatPrice } from "@/lib/money";
import { canBuyProduct, getMinimumQuantity } from "@/lib/order-quantity";
import { getSalePrice } from "@/lib/order-totals";
import type { Product } from "@/types/product";
import type { StoreUser } from "@/types/store";

function ProductCardImage({ product, loadFirst }: { product: Product; loadFirst: boolean }) {
  const candidates = Array.from(new Set([...(product.images ?? []), product.thumbnail]))
    .filter((url): url is string => typeof url === "string" && url.length > 0);
  const [imageIndex, setImageIndex] = useState(0);
  // After the last photo fails to load, the placeholder is shown.
  const source = candidates[imageIndex];
  if (!source) return <Image src="/product-placeholder.svg" alt={`Image unavailable for ${product.title}`} width={400} height={300} />;
  return <Image src={source} alt={product.title} width={400} height={300} loading={loadFirst ? "eager" : "lazy"} unoptimized={!shouldOptimizeProductImage(source)} onError={() => setImageIndex((index) => index + 1)} />;
}

type ProductCardProps = {
  product: Product;
  user: StoreUser;
  saved: boolean;
  // Staff see the card without the cart button.
  onAdd?: (product: Product) => void;
  addDisabled?: boolean;
  // Set for the cards at the top of the page, so their photos do not wait for scrolling.
  loadImageFirst?: boolean;
  onWishlistChange?: (saved: boolean) => void;
};

export default function ProductCard({ product, user, saved, onAdd, addDisabled = false, loadImageFirst = false, onWishlistChange }: ProductCardProps) {
  const buyable = canBuyProduct(product);
  const minimum = getMinimumQuantity(product);
  return (
    <article className="marketProductCard">
      <div className="marketProductMedia">
        <Link className="marketProductImage" href={`/products/${product.id}`} aria-label={`View ${product.title}`}>
          {product.discountPercentage > 0 && <span className="discountBadge">-{Math.round(product.discountPercentage)}%</span>}
          <ProductCardImage product={product} loadFirst={loadImageFirst} />
        </Link>
        <WishlistButton user={user} product={product} initialSaved={saved} onChange={onWishlistChange} />
      </div>
      <div className="marketProductInfo">
        <span className="marketProductCategory">{product.category.replaceAll("-", " ")}</span>
        <h3><Link className="marketProductTitle" href={`/products/${product.id}`}>{product.title}</Link></h3>
        <p className="marketProductDescription">{product.description}</p>
        <div className="marketRating"><span>★</span> {product.rating.toFixed(1)} <small>{product.reviewCount ? `${product.reviewCount} verified` : "sample rating"}</small></div>
        <div className="marketPriceRow">
          <strong>{formatPrice(getSalePrice(product))}</strong>
          {product.discountPercentage > 0 && <del>{formatPrice(product.price)}</del>}
        </div>
        {minimum > 1 && <p className="marketMinimumOrder">Minimum order: {minimum}</p>}
        <Link className="detailsLink" href={`/products/${product.id}`}>View product details <span aria-hidden="true">→</span></Link>
        {onAdd && <button className="addCartButton" type="button" onClick={() => onAdd(product)} disabled={!buyable || addDisabled}>
          {buyable ? "Add to cart" : product.stock < 1 ? "Out of stock" : "Not enough stock"} <span aria-hidden="true">{buyable ? "＋" : "–"}</span>
        </button>}
      </div>
    </article>
  );
}
