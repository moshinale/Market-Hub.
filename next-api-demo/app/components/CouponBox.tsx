"use client";

import { useId, useState } from "react";
import type { CartCoupon } from "@/app/components/useCoupon";

export default function CouponBox({ coupon }: { coupon: CartCoupon }) {
  const inputId = useId();
  // null shows the saved code. Typing replaces it.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? coupon.code;

  function apply() {
    if (!text.trim()) return;
    coupon.apply(text);
    setDraft(null);
  }

  if (coupon.code && !coupon.error) return (
    <div className="couponBox">
      <span className="couponLabel">Coupon code</span>
      <div className={`couponApplied${coupon.isApplied ? "" : " waiting"}`} role="status">
        <span>{coupon.isApplied ? `${coupon.code} applied` : coupon.waitsForSignIn ? `${coupon.code} saved` : `Checking ${coupon.code}…`}</span>
        <button type="button" onClick={coupon.remove}>Remove</button>
      </div>
      {coupon.waitsForSignIn && <small>Sign in and we will check this code and take off the discount.</small>}
    </div>
  );

  return (
    <div className="couponBox">
      <label className="couponLabel" htmlFor={inputId}>Have a coupon code?</label>
      <div className="couponRow">
        <input
          id={inputId} autoComplete="off" autoCapitalize="characters" maxLength={30} placeholder="Enter code" value={text}
          aria-invalid={Boolean(coupon.error) || undefined}
          onChange={(event) => { setDraft(event.target.value); if (coupon.code) coupon.remove(); }}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); apply(); } }}
        />
        <button type="button" onClick={apply} disabled={!text.trim()}>Apply</button>
      </div>
      {coupon.error && <p className="checkoutError" role="alert">{coupon.error}</p>}
    </div>
  );
}
