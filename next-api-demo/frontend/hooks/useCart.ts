"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { apiRequest } from "@/frontend/data/api-client";
import { saveGuestCart } from "@/frontend/data/guest-cart";
import { cartQuery } from "@/frontend/data/queries";
import type { Product } from "@/shared/types/product";
import type { CartLine, StoreUser } from "@/shared/types/store";

const SAVE_CART = ["save-cart"];
const noLines: CartLine[] = [];

function changeLine(lines: CartLine[], product: Product, quantity: number) {
  if (quantity <= 0) return lines.filter((line) => line.id !== product.id);
  return lines.some((line) => line.id === product.id)
    ? lines.map((line) => line.id === product.id ? { ...line, quantity } : line)
    : [...lines, { ...product, quantity }];
}

export function useCart(user: StoreUser) {
  const queryClient = useQueryClient();
  const customerId = user?.role === "customer" ? user.id : null;
  const canShop = !user || customerId !== null;
  const { queryKey, ...options } = cartQuery(customerId);
  const cart = useQuery({ ...options, queryKey, enabled: canShop });
  const [saveError, setSaveError] = useState("");
  const lastSave = useRef<Promise<unknown>>(Promise.resolve());

  const { mutateAsync: saveLine } = useMutation({
    mutationKey: SAVE_CART,
    // Changes with the same scope are sent one after another, so quick clicks cannot arrive out of order.
    scope: { id: "cart" },
    mutationFn: (line: { productId: number; quantity: number }) => apiRequest("/api/cart", { method: "PUT", body: line }),
    onError: (error) => setSaveError(error.message),
    // After the last change, show what is really saved.
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: SAVE_CART }) === 1) void queryClient.invalidateQueries({ queryKey });
    },
  });

  function showLines(update: (lines: CartLine[]) => CartLine[]) {
    // Stop a load that is still running, or its older answer would replace this change.
    void queryClient.cancelQueries({ queryKey });
    return queryClient.setQueryData(queryKey, (lines = noLines) => update(lines)) ?? noLines;
  }

  function setQuantity(product: Product, quantity: number) {
    setSaveError("");
    // Show the change at once, then save it.
    const next = showLines((lines) => changeLine(lines, product, quantity));
    if (customerId === null) saveGuestCart(next);
    else lastSave.current = saveLine({ productId: product.id, quantity: Math.max(0, quantity) }).catch(() => undefined);
  }

  const lines = cart.data ?? noLines;
  return {
    lines, canShop,
    ready: cart.isSuccess,
    error: saveError || (cart.isError && !cart.data ? "Your cart could not be loaded. Refresh the page to try again." : ""),
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    setQuantity,
    // Checkout waits for this so a late save cannot put ordered items back in the cart.
    waitUntilSaved: () => lastSave.current,
    clear: () => { showLines(() => []); },
  };
}
