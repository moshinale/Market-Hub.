"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { formatPrice } from "@/lib/money";
import { getOrderTotals, getSalePrice } from "@/lib/order-totals";
import type { CartLine, SavedAddress } from "@/types/store";

type CheckoutDialogProps = {
  customerName: string;
  lines: CartLine[];
  addresses: SavedAddress[];
  cardPaymentsEnabled: boolean;
  waitUntilSaved: () => Promise<void>;
  onClose: () => void;
  onOrderPlaced: () => void;
};

const focusableElements = "button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]";

export default function CheckoutDialog({ customerName, lines, addresses, cardPaymentsEnabled, waitUntilSaved, onClose, onOrderPlaced }: CheckoutDialogProps) {
  const router = useRouter();
  const preferredAddress = addresses.find((address) => address.isDefault) ?? addresses[0];
  const [shippingName, setShippingName] = useState(preferredAddress?.recipientName ?? customerName);
  const [shippingAddress, setShippingAddress] = useState(preferredAddress?.streetAddress ?? "");
  const [shippingCity, setShippingCity] = useState(preferredAddress?.city ?? "");
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponError, setCouponError] = useState("");
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);

  const items = lines.map((line) => ({ productId: line.id, quantity: line.quantity }));
  const { delivery, discount, total } = getOrderTotals(lines.map((line) => ({ unitPrice: getSalePrice(line), quantity: line.quantity })), coupon?.discount ?? 0);

  // Keep keyboard focus inside the open dialog and give it back afterwards.
  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.querySelector<HTMLElement>(focusableElements)?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") return onClose();
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(focusableElements));
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
    // The dialog is mounted only while it is open, so this runs once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function applyCoupon() {
    if (!couponInput.trim()) return;
    setCheckingCoupon(true);
    setCouponError("");
    try {
      const response = await fetch("/api/coupons/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponInput, items }),
      });
      const data = await response.json();
      if (!response.ok) setCouponError(data.error || "That coupon could not be applied.");
      else setCoupon({ code: data.code, discount: data.discount });
    } catch {
      setCouponError("Could not reach the server. Try again.");
    } finally {
      setCheckingCoupon(false);
    }
  }

  async function placeOrder(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setSubmitting(true);
    try {
      await waitUntilSaved();
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shippingName, shippingAddress, shippingCity, paymentMethod, items, ...(coupon ? { couponCode: coupon.code } : {}) }),
      });
      const data = await response.json().catch(() => null) as { error?: string; order?: { id: number }; checkoutUrl?: string } | null;
      if (!response.ok) {
        setMessage(data?.error || "The order could not be placed. Please try again.");
      } else if (!data?.order?.id) {
        setMessage("The server responded, but did not confirm the order. Check Recent orders before trying again.");
      } else if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
      } else {
        onOrderPlaced();
        router.push(`/orders/${data.order.id}`);
      }
    } catch {
      setMessage("Could not reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="checkoutBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} className="checkoutDialog" role="dialog" aria-modal="true" aria-labelledby="checkout-heading" aria-busy={submitting}>
        <button className="closeCheckout" type="button" aria-label="Close checkout" onClick={onClose}>×</button>
        <p className="marketEyebrow">ALMOST YOURS</p>
        <h2 id="checkout-heading">Delivery details</h2>
        <p>Review your delivery details and choose how to pay.</p>
        <form onSubmit={(event) => void placeOrder(event)} className="checkoutForm">
          {addresses.length > 0 && <label htmlFor="savedAddressChoice">Use a saved address
            <select id="savedAddressChoice" defaultValue={preferredAddress?.id} onChange={(event) => {
              const address = addresses.find((item) => item.id === Number(event.target.value));
              if (!address) return;
              setShippingName(address.recipientName);
              setShippingAddress(address.streetAddress);
              setShippingCity(address.city);
            }}>
              {addresses.map((address) => <option key={address.id} value={address.id}>{address.label}{address.isDefault ? " · Default" : ""}</option>)}
            </select>
          </label>}
          <label htmlFor="shippingName">Full name</label>
          <input id="shippingName" autoComplete="name" value={shippingName} onChange={(event) => setShippingName(event.target.value)} minLength={2} maxLength={100} required />
          <label htmlFor="shippingAddress">Street address</label>
          <input id="shippingAddress" autoComplete="street-address" value={shippingAddress} onChange={(event) => setShippingAddress(event.target.value)} minLength={5} maxLength={240} required />
          <label htmlFor="shippingCity">City</label>
          <input id="shippingCity" autoComplete="address-level2" value={shippingCity} onChange={(event) => setShippingCity(event.target.value)} minLength={2} maxLength={100} required />
          <Link className="checkoutAddressLink" href="/account">Manage saved addresses</Link>
          <fieldset className="paymentChoices">
            <legend>Payment method</legend>
            <label><input type="radio" name="paymentMethod" checked={paymentMethod === "cod"} onChange={() => setPaymentMethod("cod")} /> <span><b>Cash on delivery</b><small>Pay when your parcel arrives.</small></span></label>
            <label className={!cardPaymentsEnabled ? "paymentUnavailable" : ""}>
              <input type="radio" name="paymentMethod" checked={paymentMethod === "card"} onChange={() => setPaymentMethod("card")} disabled={!cardPaymentsEnabled} />
              <span><b>Card payment {!cardPaymentsEnabled && <em>Unavailable</em>}</b><small>{cardPaymentsEnabled ? "Secure checkout opens with Stripe. Your card details stay with Stripe." : "The store has not configured secure card checkout yet."}</small></span>
            </label>
          </fieldset>
          <label htmlFor="couponCode">Coupon code</label>
          {coupon ? (
            <div className="couponApplied" role="status"><span>{coupon.code} applied</span><button type="button" onClick={() => { setCoupon(null); setCouponInput(""); }}>Remove</button></div>
          ) : (
            <div className="couponRow">
              <input id="couponCode" autoComplete="off" autoCapitalize="characters" maxLength={30} placeholder="Optional" value={couponInput} onChange={(event) => { setCouponInput(event.target.value); setCouponError(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void applyCoupon(); } }} />
              <button type="button" onClick={() => void applyCoupon()} disabled={checkingCoupon || !couponInput.trim()}>{checkingCoupon ? "Checking…" : "Apply"}</button>
            </div>
          )}
          {couponError && <p className="checkoutError" role="alert">{couponError}</p>}
          <div className="checkoutBreakdown">
            {discount > 0 && <p><span>Discount</span><b>−{formatPrice(discount)}</b></p>}
            <p><span>Delivery</span><b>{delivery === 0 ? "Free" : formatPrice(delivery)}</b></p>
          </div>
          <div className="checkoutTotal"><span>Order total</span><strong>{formatPrice(total)}</strong></div>
          {message && <p className="checkoutError" role="alert">{message}</p>}
          <button className="checkoutButton" type="submit" disabled={submitting}>{submitting ? "Starting checkout…" : `Place order · ${formatPrice(total)}`}</button>
          <small>For card payments, MarketHub redirects to Stripe-hosted checkout. The store does not collect card numbers.</small>
        </form>
      </section>
    </div>
  );
}
