const COUPON_KEY = "markethub-coupon";

// The coupon code a shopper typed. It stays in this browser tab, so a guest still has it after signing in.
export function loadSavedCoupon() {
  try {
    return sessionStorage.getItem(COUPON_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveCoupon(code: string) {
  try {
    if (code) sessionStorage.setItem(COUPON_KEY, code);
    else sessionStorage.removeItem(COUPON_KEY);
  } catch {
    // The code still works on this page when browser storage is unavailable.
  }
}
