"use client";

import Image from "next/image";
import Link from "next/link";
import CouponBox from "@/frontend/components/CouponBox";
import type { CartCoupon } from "@/frontend/hooks/useCoupon";
import { shouldOptimizeProductImage } from "@/frontend/utils/image-optimization";
import { formatPrice } from "@/shared/money";
import { getMinimumQuantity, MAX_ORDER_QUANTITY } from "@/shared/order-quantity";
import { getOrderTotals, getSalePrice } from "@/shared/order-totals";
import type { Product } from "@/shared/types/product";
import type { CartLine } from "@/shared/types/store";

type CartPanelProps = {
  lines: CartLine[];
  count: number;
  error: string;
  coupon: CartCoupon;
  signedIn: boolean;
  onQuantityChange: (product: Product, quantity: number) => void;
  onCheckout: () => void;
};

export default function CartPanel({ lines, count, error, coupon, signedIn, onQuantityChange, onCheckout }: CartPanelProps) {
  const { subtotal, discount, delivery, total } = getOrderTotals(lines.map((line) => ({ unitPrice: getSalePrice(line), quantity: line.quantity })), coupon.discount);

  return (
    <aside className="cartPanel" id="shopping-cart" aria-label="Shopping cart">
      <div className="cartPanelHeading"><div><p className="marketEyebrow">READY WHEN YOU ARE</p><h2>Your cart</h2></div><span className="cartCountPill">{count}</span></div>
      {error && <p className="checkoutError" role="alert">{error}</p>}
      {lines.length === 0 ? (
        <div className="emptyCart"><div aria-hidden="true">🛍️</div><h3>Your cart is waiting</h3><p>Add something you love and it will show up here.</p><a href="#catalog">Browse products</a></div>
      ) : (
        <>
          <ul className="cartItems">
            {lines.map((line) => {
              const minimum = getMinimumQuantity(line);
              const maximum = Math.min(line.stock, MAX_ORDER_QUANTITY);
              return (
                <li className="cartItem" key={line.id}>
                  <Image src={line.thumbnail} alt="" width={72} height={72} unoptimized={!shouldOptimizeProductImage(line.thumbnail)} />
                  <div className="cartItemInfo"><h3>{line.title}</h3><strong>{formatPrice(getSalePrice(line))}</strong>
                    <div className="quantityControl" role="group" aria-label={`Quantity for ${line.title}`}>
                      <button type="button" aria-label={`Decrease quantity of ${line.title}`} onClick={() => onQuantityChange(line, line.quantity - 1)} disabled={minimum > 1 && line.quantity <= minimum}>−</button>
                      <span>{line.quantity}</span>
                      <button type="button" aria-label={`Increase quantity of ${line.title}`} onClick={() => onQuantityChange(line, Math.max(line.quantity + 1, minimum))} disabled={line.quantity >= maximum}>+</button>
                      <button className="removeCartItem" type="button" aria-label={`Remove ${line.title} from cart`} onClick={() => onQuantityChange(line, 0)}>Remove</button>
                    </div>
                    {minimum > 1 && <small className="marketMinimumOrder">Minimum order: {minimum}</small>}
                    {line.quantity > line.stock && <small className="cartStockWarning">{line.stock > 0 ? `Only ${line.stock} left. Lower the quantity to check out.` : "Out of stock. Remove it to check out."}</small>}
                  </div>
                </li>
              );
            })}
          </ul>
          <CouponBox coupon={coupon} />
          <div className="cartTotals">
            <p><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></p>
            {discount > 0 && <p className="cartDiscount"><span>Discount</span><strong>−{formatPrice(discount)}</strong></p>}
            <p><span>Delivery</span><strong>{delivery === 0 ? "Free" : formatPrice(delivery)}</strong></p>
            {delivery > 0 && <small>Free delivery on orders over $50.</small>}
            <p className="cartGrandTotal"><span>Total</span><strong>{formatPrice(total)}</strong></p>
          </div>
          {signedIn
            ? <button className="checkoutButton" type="button" onClick={onCheckout}>Continue to checkout <span aria-hidden="true">→</span></button>
            : <><Link className="checkoutButton checkoutSignIn" href="/login?next=/shop%23shopping-cart">Sign in to check out <span aria-hidden="true">→</span></Link><p className="secureCheckout">Your cart comes with you when you sign in.</p></>}
        </>
      )}
    </aside>
  );
}
