"use client";

import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import QueryNotice from "@/frontend/components/QueryNotice";
import ReviewSection from "@/frontend/components/ReviewSection";
import StoreFooter from "@/frontend/components/StoreFooter";
import StoreHeader from "@/frontend/components/StoreHeader";
import { productQuery } from "@/frontend/data/queries";
import { useCart } from "@/frontend/hooks/useCart";
import WishlistButton from "@/frontend/components/WishlistButton";
import { shouldOptimizeProductImage } from "@/frontend/utils/image-optimization";
import { formatPrice } from "@/shared/money";
import { canBuyProduct, getMinimumQuantity, MAX_ORDER_QUANTITY } from "@/shared/order-quantity";
import { getSalePrice } from "@/shared/order-totals";
import type { Product } from "@/shared/types/product";
import type { StoreUser } from "@/shared/types/store";

// The product comes from the API through TanStack Query. The server page puts the first copy in the cache.
export default function ProductDetail({ productId, user }: { productId: number; user: StoreUser }) {
  const query = useQuery(productQuery(productId));
  if (!query.data) return <QueryNotice error={query.error} onRetry={() => void query.refetch()} />;
  return <ProductView product={query.data} user={user} />;
}

function ProductView({ product, user }: { product: Product; user: StoreUser }) {
  const minQuantity = getMinimumQuantity(product);
  const available = canBuyProduct(product);
  const cart = useCart(user);
  const [quantity, setQuantity] = useState(String(minQuantity));
  const [activeImage, setActiveImage] = useState(product.thumbnail);
  const [notice, setNotice] = useState("");
  const images = Array.from(new Set([product.thumbnail, ...(product.images ?? [])]));
  const maxQuantity = Math.min(Math.max(0, product.stock), MAX_ORDER_QUANTITY);
  const categoryHref = `/shop?category=${encodeURIComponent(product.category)}`;

  function addToCart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedQuantity = Number(quantity);
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < minQuantity || parsedQuantity > maxQuantity) {
      setNotice(`Choose a whole number from ${minQuantity} to ${maxQuantity}.`);
      return;
    }
    const inCart = cart.lines.find((line) => line.id === product.id)?.quantity ?? 0;
    const finalQuantity = Math.min(inCart + parsedQuantity, maxQuantity);
    cart.setQuantity(product, finalQuantity);
    setNotice(`Cart updated. You now have ${finalQuantity} × ${product.title}.`);
  }

  return (
    <main className="productPage">
      <StoreHeader user={user} cartCount={cart.count} />

      <div className="productPageContainer">
        <nav className="productBreadcrumb" aria-label="Breadcrumb">
          <Link href="/shop">Shop</Link><span>/</span>
          <Link href={categoryHref}>{product.category.replaceAll("-", " ")}</Link><span>/</span>
          <span aria-current="page">{product.title}</span>
        </nav>

        <article className="productDetailCard">
          <section className="productGallery" aria-label="Product photos">
            <div className="productMainImage">
              {product.discountPercentage > 0 && <span className="discountBadge">-{Math.round(product.discountPercentage)}% today</span>}
              <WishlistButton user={user} product={product} />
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
            <p className="detailRating">{product.rating > 0 && <span>★ {product.rating.toFixed(1)}</span>} <a href="#product-reviews">{product.rating > 0 ? "See customer reviews" : "No reviews yet"}</a> <span className="ratingDivider">·</span> Item #{product.id}</p>
            <p className="productLongDescription">{product.description}</p>

            <div className="detailPriceBlock">
              <span className="detailPrice">{formatPrice(getSalePrice(product))}</span>
              {product.discountPercentage > 0 && <><del>{formatPrice(product.price)}</del><span className="detailSavings">Save {Math.round(product.discountPercentage)}%</span></>}
              <small>Sample catalog price · USD</small>
            </div>

            <div className={`stockStatus ${available ? "inStock" : "outOfStock"}`}>
              <span aria-hidden="true">●</span> {!available ? "Currently unavailable" : product.stock < 10 ? `Only ${product.stock} left` : `In stock · ${product.stock} available`}
            </div>

            {cart.canShop && <form className="detailAddForm" onSubmit={addToCart}>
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
              <button className="detailAddButton" type="submit" disabled={!available || !cart.ready}>Add to cart</button>
            </form>}
            {cart.error ? <p className="checkoutError" role="alert">{cart.error}</p> : notice && <p className="cartNotice" role="status">{notice} <Link href="/shop#shopping-cart">View cart</Link></p>}

            <div className="deliveryDetails">
              <div><span aria-hidden="true">🚚</span><p><b>Delivery</b><small>{product.shippingInformation || "Usually 3–5 business days after your order is confirmed."}</small></p></div>
              <div><span aria-hidden="true">↩</span><p><b>Returns</b><small>{product.returnPolicy || "No return policy listed for this product."}</small></p></div>
              <div><span aria-hidden="true">🛡</span><p><b>Warranty</b><small>{product.warrantyInformation || "No warranty listed for this product."}</small></p></div>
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
            {minQuantity > 1 && <div><dt>Minimum order</dt><dd>{minQuantity} items</dd></div>}
            <div><dt>Weight</dt><dd>{product.weight ? `${product.weight} g` : "Not specified"}</dd></div>
            <div><dt>Dimensions</dt><dd>{product.dimensions ? `${product.dimensions.width} × ${product.dimensions.height} × ${product.dimensions.depth} cm` : "Not specified"}</dd></div>
            <div><dt>Item number</dt><dd>{product.id}</dd></div>
          </dl>
        </section>

        <ReviewSection product={product} user={user} />

        <Link className="backToMarket" href="/shop">← Continue browsing products</Link>
      </div>
      <StoreFooter user={user} />
    </main>
  );
}
