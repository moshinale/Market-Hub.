"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getOrderTotals, getSalePrice } from "@/shared/order-totals";
import { couponCheckQuery, savedCouponQuery } from "@/frontend/data/queries";
import { saveCoupon } from "@/frontend/data/saved-coupon";
import type { CartLine, StoreUser } from "@/shared/types/store";

// One coupon shared by the cart and the checkout. It is checked again whenever the cart changes.
export function useCoupon(user: StoreUser, lines: CartLine[]) {
  const queryClient = useQueryClient();
  const customerId = user?.role === "customer" ? user.id : null;
  const { data: code = "" } = useQuery(savedCouponQuery);
  const items = lines.map((line) => ({ productId: line.id, quantity: line.quantity }));
  // Only customers can use coupons, so a guest's code waits until they sign in.
  const canCheck = customerId !== null && code !== "" && items.length > 0;
  const check = useQuery({ ...couponCheckQuery(customerId, code, items), enabled: canCheck });
  const isApplied = canCheck && Boolean(check.data) && !check.isError;

  function setCode(next: string) {
    saveCoupon(next);
    queryClient.setQueryData(savedCouponQuery.queryKey, next);
  }

  // While a changed cart is checked again, the last discount stays on screen but never exceeds the items.
  const { subtotal } = getOrderTotals(lines.map((line) => ({ unitPrice: getSalePrice(line), quantity: line.quantity })));
  return {
    code,
    isApplied,
    isChecking: canCheck && (check.isPending || check.isPlaceholderData),
    waitsForSignIn: customerId === null && code !== "",
    discount: isApplied ? Math.min(check.data?.discount ?? 0, subtotal) : 0,
    error: canCheck && check.isError ? check.error.message : "",
    apply(typed: string) {
      const next = typed.trim().toUpperCase();
      if (next === code) void check.refetch();
      else setCode(next);
    },
    remove: () => setCode(""),
  };
}

export type CartCoupon = ReturnType<typeof useCoupon>;
