"use client";

import Image from "next/image";
import Link from "next/link";
import { formatDate } from "@/lib/date-format";
import { shouldOptimizeProductImage } from "@/lib/image-optimization";
import { canBuyProduct, getMinimumQuantity, MAX_ORDER_QUANTITY } from "@/lib/order-quantity";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

type ProductReview = {
  rating: number;
  comment: string;
  date: string;
  reviewerName: string;
};

export type ProductDetailData = {
  id: number;
  title: string;
  description: string;
  category: string;
  brand?: string | null;
  sku?: string | null;
  price: number;
  discountPercentage: number;
  rating: number;
  stock: number;
  availabilityStatus?: string;
  thumbnail: string;
  images?: string[];
  warrantyInformation?: string | null;
  shippingInformation?: string | null;
  returnPolicy?: string | null;
  minimumOrderQuantity?: number;
  weight?: number | null;
  dimensions?: { width: number; height: number; depth: number } | null;
  reviews?: ProductReview[];
};

type User = { id: number; name: string };
type CartLine = ProductDetailData & { quantity: number };

const formatPrice = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
const currentPrice = (product: ProductDetailData) =>
  Math.round(product.price * (1 - product.discountPercentage / 100) * 100) / 100;

export default function ProductDetail({ product, user }: { product: ProductDetailData; user: User }) {
  const minQuantity = getMinimumQuantity(product);
  const available = canBuyProduct(product);
  const [quantity, setQuantity] = useState(String(minQuantity));
  const [activeImage, setActiveImage] = useState(product.thumbnail);
  const [cartCount, setCartCount] = useState(0);
  const [notice, setNotice] = useState("");
  const storageKey = `markethub-cart-${user.id}`;
  const images = Array.from(new Set([product.thumbnail, ...(product.images ?? [])]));
  const maxQuantity = Math.min(Math.max(0, product.stock), MAX_ORDER_QUANTITY);

  useEffect(() => {
    let active = true;
    async function readCartCount() {
      try {
        const saved = localStorage.getItem(storageKey);
        await Promise.resolve();
        if (!active || !saved) return;
        const lines = JSON.parse(saved) as CartLine[];
        if (Array.isArray(lines)) {
          setCartCount(lines.reduce((sum, line) => sum + (Number.isInteger(line.quantity) && line.quantity > 0 ? line.quantity : 0), 0));
        }
      } catch {
        localStorage.removeItem(storageKey);
      }
    }
    void readCartCount();
    return () => { active = false; };
  }, [storageKey]);

  function addToCart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedQuantity = Number(quantity);
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < minQuantity || parsedQuantity > maxQuantity) {
      setNotice(`Choose a whole number from ${minQuantity} to ${maxQuantity}.`);
      return;
    }

    try {
      const saved = localStorage.getItem(storageKey);
      const existingLines = saved ? JSON.parse(saved) as CartLine[] : [];
      const lines = Array.isArray(existingLines) ? existingLines : [];
      const existing = lines.find((line) => line.id === product.id);
      const updated = existing
        ? lines.map((line) => line.id === product.id
          ? { ...product, quantity: Math.min(line.quantity + parsedQuantity, maxQuantity) }
          : line)
        : [...lines, { ...product, quantity: parsedQuantity }];
      const updatedCount = updated.reduce((sum, line) => sum + line.quantity, 0);
      localStorage.setItem(storageKey, JSON.stringify(updated));
      setCartCount(updatedCount);
      const finalQuantity = updated.find((line) => line.id === product.id)?.quantity ?? parsedQuantity;
      setNotice(`Cart updated. You now have ${finalQuantity} × ${product.title}.`);
    } catch {
      setNotice("Your browser could not save the cart. Check storage settings and try again.");
    }
  }

  return (
    <main className="productPage">
      <header className="productHeader">
        <Link className="marketBrand" href="/dashboard/customer"><span>Market</span>Hub</Link>
        <span className="productGreeting">Welcome, {user.name}</span>
        <Link className="productCartLink" href="/dashboard/customer#shopping-cart">🛒 Cart <b>{cartCount}</b></Link>
      </header>

      <div className="productPageContainer">
        <nav className="productBreadcrumb" aria-label="Breadcrumb">
          <Link href="/dashboard/customer">Marketplace</Link><span>/</span>
          <Link href="/dashboard/customer">{product.category.replaceAll("-", " ")}</Link><span>/</span>
          <span aria-current="page">{product.title}</span>
        </nav>

        <article className="productDetailCard">
          <section className="productGallery" aria-label="Product photos">
            <div className="productMainImage">
              {product.discountPercentage > 0 && <span className="discountBadge">-{Math.round(product.discountPercentage)}% today</span>}
              <Image src={activeImage} alt={product.title} width={720} height={600} priority unoptimized={!shouldOptimizeProductImage(activeImage)} />
            </div>
            {images.length > 1 && <div className="productThumbnails">
              {images.map((image, index) => (
                <button className={activeImage === image ? "active" : ""} key={image} type="button" onClick={() => setActiveImage(image)} aria-label={`Show product photo ${index + 1}`}>
                  <Image src={image} alt="" width={88} height={88} unoptimized={!shouldOptimizeProductImage(image)} />
                </button>
              ))}
            </div>}
          </section>

          <section className="productPurchase">
            <p className="marketEyebrow">{product.brand || product.category.replaceAll("-", " ")}</p>
            <h1>{product.title}</h1>
            <p className="detailRating"><span>★ {product.rating.toFixed(1)}</span> <a href="#product-reviews">See customer reviews</a> <span className="ratingDivider">·</span> Item #{product.id}</p>
            <p className="productLongDescription">{product.description}</p>

            <div className="detailPriceBlock">
              <span className="detailPrice">{formatPrice(currentPrice(product))}</span>
              {product.discountPercentage > 0 && <><del>{formatPrice(product.price)}</del><span className="detailSavings">Save {Math.round(product.discountPercentage)}%</span></>}
              <small>Sample catalog price · USD</small>
            </div>

            <div className={`stockStatus ${available ? "inStock" : "outOfStock"}`}>
              <span aria-hidden="true">●</span> {available ? `${product.availabilityStatus || "In stock"} · ${product.stock} available` : "Currently unavailable"}
            </div>

            <form className="detailAddForm" onSubmit={addToCart}>
              <label htmlFor="product-quantity">Quantity</label>
              <input
                id="product-quantity"
                type="number"
                min={available ? minQuantity : undefined}
                max={available ? maxQuantity : undefined}
                step={1}
                inputMode="numeric"
                value={quantity}
                onChange={(event) => { setQuantity(event.target.value); setNotice(""); }}
                disabled={!available}
                required
              />
              <small>{available ? `Choose ${minQuantity} to ${maxQuantity} items.` : product.stock > 0 ? `Only ${product.stock} left, which is below the minimum order of ${minQuantity}.` : "This product is out of stock."}</small>
              <button className="detailAddButton" type="submit" disabled={!available}>Add to cart</button>
            </form>
            {notice && <p className="cartNotice" role="status">{notice}</p>}

            <div className="deliveryDetails">
              <div><span aria-hidden="true">🚚</span><p><b>Delivery</b><small>{product.shippingInformation || "Delivery details provided at checkout."}</small></p></div>
              <div><span aria-hidden="true">↩</span><p><b>Returns</b><small>{product.returnPolicy || "See the return policy at checkout."}</small></p></div>
              <div><span aria-hidden="true">🛡</span><p><b>Warranty</b><small>{product.warrantyInformation || "Warranty information unavailable."}</small></p></div>
            </div>
          </section>
        </article>

        <section className="productProperties" aria-labelledby="properties-heading">
          <div className="detailSectionHeading"><p className="marketEyebrow">THE DETAILS</p><h2 id="properties-heading">Features &amp; properties</h2></div>
          <p className="propertyDescription">A closer look at the product specifications and ordering information.</p>
          <dl className="propertyGrid">
            <div><dt>Brand</dt><dd>{product.brand || "Not specified"}</dd></div>
            <div><dt>Category</dt><dd>{product.category.replaceAll("-", " ")}</dd></div>
            <div><dt>SKU</dt><dd>{product.sku || `MH-${product.id}`}</dd></div>
            <div><dt>Availability</dt><dd>{product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}</dd></div>
            <div><dt>Minimum order</dt><dd>{product.minimumOrderQuantity || 1} item(s)</dd></div>
            <div><dt>Weight</dt><dd>{product.weight ? `${product.weight} g` : "Not specified"}</dd></div>
            <div><dt>Dimensions</dt><dd>{product.dimensions ? `${product.dimensions.width} × ${product.dimensions.height} × ${product.dimensions.depth} cm` : "Not specified"}</dd></div>
            <div><dt>Item number</dt><dd>{product.id}</dd></div>
          </dl>
        </section>

        {product.reviews && product.reviews.length > 0 && <section className="productReviews" id="product-reviews" aria-labelledby="reviews-heading">
          <div className="detailSectionHeading"><p className="marketEyebrow">SHOPPER VOICES</p><h2 id="reviews-heading">Customer reviews</h2></div>
          <div className="reviewSummary"><strong>★ {product.rating.toFixed(1)}</strong><span>out of 5 · {product.reviews.length} sample reviews</span></div>
          <div className="reviewGrid">
            {product.reviews.slice(0, 3).map((review, index) => <article className="reviewCard" key={`${review.reviewerName}-${index}`}>
              <div className="reviewStars" aria-label={`${review.rating} out of 5 stars`}>{"★".repeat(Math.max(0, Math.min(5, review.rating)))}</div>
              <p>“{review.comment}”</p>
              <small>{review.reviewerName} · {formatDate(review.date)}</small>
            </article>)}
          </div>
        </section>}

        <Link className="backToMarket" href="/dashboard/customer">← Continue browsing products</Link>
      </div>
      <footer className="marketFooter"><Link className="marketBrand" href="/dashboard/customer"><span>Market</span>Hub</Link><p>Everyday finds, all in one place.</p></footer>
    </main>
  );
}
