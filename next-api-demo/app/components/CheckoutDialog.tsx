"use client";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { focusFirstError, useAppForm } from "@/app/components/form";
import { apiRequest } from "@/lib/api-client";
import { getFieldErrors } from "@/lib/form-errors";
import { formatPrice } from "@/lib/money";
import { deliverySchema } from "@/lib/order-input";
import { getOrderTotals, getSalePrice } from "@/lib/order-totals";
import type { CartLine, SavedAddress } from "@/types/store";

type CheckoutDialogProps = {
  customerName: string;
  lines: CartLine[];
  addresses: SavedAddress[];
  cardPaymentsEnabled: boolean;
  waitUntilSaved: () => Promise<unknown>;
  onClose: () => void;
  onOrderPlaced: () => void;
};

const focusableElements = "button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]";

export default function CheckoutDialog({ customerName, lines, addresses, cardPaymentsEnabled, waitUntilSaved, onClose, onOrderPlaced }: CheckoutDialogProps) {
  const router = useRouter();
  const preferredAddress = addresses.find((address) => address.isDefault) ?? addresses[0];
  const [couponInput, setCouponInput] = useState("");
  const dialogRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const items = lines.map((line) => ({ productId: line.id, quantity: line.quantity }));
  const checkCoupon = useMutation({
    mutationFn: (code: string) => apiRequest<{ code: string; discount: number }>("/api/coupons/check", { method: "POST", body: { code, items } }),
  });
  const coupon = checkCoupon.data;

  const order = useMutation({
    mutationFn: async (delivery: typeof form.state.values) => {
      await waitUntilSaved();
      return apiRequest<{ order?: { id: number }; checkoutUrl?: string }>("/api/orders", {
        method: "POST",
        body: { ...delivery, items, ...(coupon ? { couponCode: coupon.code } : {}) },
      });
    },
    onSuccess: ({ order: placed, checkoutUrl }) => {
      if (!placed?.id) throw new Error("The server responded, but did not confirm the order. Check Recent orders before trying again.");
      if (checkoutUrl) window.location.assign(checkoutUrl);
      else {
        onOrderPlaced();
        router.push(`/orders/${placed.id}`);
      }
    },
  });

  const form = useAppForm({
    defaultValues: {
      shippingName: preferredAddress?.recipientName ?? customerName,
      shippingAddress: preferredAddress?.streetAddress ?? "",
      shippingCity: preferredAddress?.city ?? "",
      paymentMethod: "cod",
    },
    // Check on submit first, then again on every change, so nobody sees errors while still typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(deliverySchema, value) },
    onSubmitInvalid: () => focusFirstError(formRef.current),
    onSubmit: async ({ value }) => { await order.mutateAsync(value).catch(() => undefined); },
  });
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

  function applyCoupon() {
    if (couponInput.trim()) checkCoupon.mutate(couponInput);
  }

  return (
    <div className="checkoutBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} className="checkoutDialog" role="dialog" aria-modal="true" aria-labelledby="checkout-heading" aria-busy={order.isPending}>
        <button className="closeCheckout" type="button" aria-label="Close checkout" onClick={onClose}>×</button>
        <p className="marketEyebrow">ALMOST YOURS</p>
        <h2 id="checkout-heading">Delivery details</h2>
        <p>Review your delivery details and choose how to pay.</p>
        <form ref={formRef} noValidate onSubmit={(event) => { event.preventDefault(); void form.handleSubmit(); }} className="checkoutForm">
          {addresses.length > 0 && <label htmlFor="savedAddressChoice">Use a saved address
            <select id="savedAddressChoice" defaultValue={preferredAddress?.id} onChange={(event) => {
              const address = addresses.find((item) => item.id === Number(event.target.value));
              if (!address) return;
              form.setFieldValue("shippingName", address.recipientName);
              form.setFieldValue("shippingAddress", address.streetAddress);
              form.setFieldValue("shippingCity", address.city);
            }}>
              {addresses.map((address) => <option key={address.id} value={address.id}>{address.label}{address.isDefault ? " · Default" : ""}</option>)}
            </select>
          </label>}
          <form.AppField name="shippingName">{(field) => <field.TextField id="shippingName" label="Full name" autoComplete="name" maxLength={100} />}</form.AppField>
          <form.AppField name="shippingAddress">{(field) => <field.TextField id="shippingAddress" label="Street address" autoComplete="street-address" maxLength={240} />}</form.AppField>
          <form.AppField name="shippingCity">{(field) => <field.TextField id="shippingCity" label="City" autoComplete="address-level2" maxLength={100} />}</form.AppField>
          <Link className="checkoutAddressLink" href="/account">Manage saved addresses</Link>
          <form.Field name="paymentMethod">{(field) => <fieldset className="paymentChoices">
            <legend>Payment method</legend>
            <label><input type="radio" name="paymentMethod" checked={field.state.value === "cod"} onChange={() => field.handleChange("cod")} /> <span><b>Cash on delivery</b><small>Pay when your parcel arrives.</small></span></label>
            <label className={!cardPaymentsEnabled ? "paymentUnavailable" : ""}>
              <input type="radio" name="paymentMethod" checked={field.state.value === "card"} onChange={() => field.handleChange("card")} disabled={!cardPaymentsEnabled} />
              <span><b>Card payment {!cardPaymentsEnabled && <em>Unavailable</em>}</b><small>{cardPaymentsEnabled ? "Secure checkout opens with Stripe. Your card details stay with Stripe." : "The store has not configured secure card checkout yet."}</small></span>
            </label>
          </fieldset>}</form.Field>
          <label htmlFor="couponCode">Coupon code</label>
          {coupon ? (
            <div className="couponApplied" role="status"><span>{coupon.code} applied</span><button type="button" onClick={() => { checkCoupon.reset(); setCouponInput(""); }}>Remove</button></div>
          ) : (
            <div className="couponRow">
              <input id="couponCode" autoComplete="off" autoCapitalize="characters" maxLength={30} placeholder="Optional" value={couponInput} onChange={(event) => { setCouponInput(event.target.value); checkCoupon.reset(); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyCoupon(); } }} />
              <button type="button" onClick={applyCoupon} disabled={checkCoupon.isPending || !couponInput.trim()}>{checkCoupon.isPending ? "Checking…" : "Apply"}</button>
            </div>
          )}
          {checkCoupon.isError && <p className="checkoutError" role="alert">{checkCoupon.error.message}</p>}
          <div className="checkoutBreakdown">
            {discount > 0 && <p><span>Discount</span><b>−{formatPrice(discount)}</b></p>}
            <p><span>Delivery</span><b>{delivery === 0 ? "Free" : formatPrice(delivery)}</b></p>
          </div>
          <div className="checkoutTotal"><span>Order total</span><strong>{formatPrice(total)}</strong></div>
          {order.isError && <p className="checkoutError" role="alert">{order.error.message}</p>}
          <button className="checkoutButton" type="submit" disabled={order.isPending}>{order.isPending ? "Starting checkout…" : `Place order · ${formatPrice(total)}`}</button>
          <small>For card payments, MarketHub redirects to Stripe-hosted checkout. The store does not collect card numbers.</small>
        </form>
      </section>
    </div>
  );
}
