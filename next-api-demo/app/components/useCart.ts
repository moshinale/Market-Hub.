"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_ORDER_QUANTITY } from "@/lib/order-quantity";
import type { Product } from "@/types/product";
import type { CartLine, StoreUser } from "@/types/store";

const GUEST_CART_KEY = "markethub-cart-guest";
type SavedLine = { id: number; quantity: number };

// Browser storage can be edited or out of date, so keep only entries that make sense.
function readSavedLines(key: string): SavedLine[] {
  try {
    const lines = JSON.parse(localStorage.getItem(key) ?? "[]") as SavedLine[];
    return Array.isArray(lines)
      ? lines.filter((line) => Number.isInteger(line?.id) && line.id > 0 && Number.isInteger(line.quantity) && line.quantity > 0).slice(0, 50)
          .map((line) => ({ id: line.id, quantity: Math.min(line.quantity, MAX_ORDER_QUANTITY) }))
      : [];
  } catch {
    return [];
  }
}

function saveGuestCart(lines: CartLine[]) {
  try {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(lines.map(({ id, quantity }) => ({ id, quantity }))));
  } catch {
    // The cart still works on this page when browser storage is unavailable.
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  const data = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error || "The cart could not be saved.");
  return data;
}
const sendJson = (method: string, body: object): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

// Guests keep product IDs in the browser; current prices are loaded from the server.
async function loadGuestCart(): Promise<CartLine[]> {
  const saved = readSavedLines(GUEST_CART_KEY);
  if (saved.length === 0) return [];
  const { products } = await request<{ products: Product[] }>(`/api/products?ids=${saved.map((line) => line.id).join(",")}`);
  const quantities = new Map(saved.map((line) => [line.id, line.quantity]));
  return products.map((product) => ({ ...product, quantity: quantities.get(product.id) ?? 1 }));
}

// Signed-in customers keep their cart in the database, so it follows them to any device.
async function loadCustomerCart(customerId: number): Promise<CartLine[]> {
  // The second key is where this browser kept a customer's cart before carts were saved to accounts.
  const oldKeys = [GUEST_CART_KEY, `markethub-cart-${customerId}`];
  const items = new Map(oldKeys.flatMap(readSavedLines).map((line) => [line.id, line.quantity]));
  if (items.size === 0) return (await request<{ lines: CartLine[] }>("/api/cart")).lines;

  const body = { items: [...items].slice(0, 50).map(([productId, quantity]) => ({ productId, quantity })) };
  const { lines } = await request<{ lines: CartLine[] }>("/api/cart", sendJson("POST", body));
  for (const key of oldKeys) localStorage.removeItem(key);
  return lines;
}

export function useCart(user: StoreUser) {
  const customerId = user?.role === "customer" ? user.id : null;
  const canShop = !user || customerId !== null;
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  // Saves run one after another so quick clicks cannot arrive out of order.
  const saving = useRef<Promise<void>>(Promise.resolve());

  const load = useCallback(
    () => customerId === null ? loadGuestCart() : loadCustomerCart(customerId),
    [customerId],
  );

  useEffect(() => {
    if (!canShop) return;
    let active = true;
    load()
      .then((loaded) => {
        if (!active) return;
        setLines(loaded);
        setReady(true);
      })
      .catch(() => { if (active) setError("Your cart could not be loaded. Refresh the page to try again."); });
    return () => { active = false; };
  }, [canShop, load]);

  function setQuantity(product: Product, quantity: number) {
    const next = quantity <= 0
      ? lines.filter((line) => line.id !== product.id)
      : lines.some((line) => line.id === product.id)
        ? lines.map((line) => line.id === product.id ? { ...line, quantity } : line)
        : [...lines, { ...product, quantity }];
    setLines(next);
    setError("");
    if (customerId === null) {
      saveGuestCart(next);
      return;
    }
    saving.current = saving.current
      .then(async () => { await request("/api/cart", sendJson("PUT", { productId: product.id, quantity: Math.max(0, quantity) })); })
      .catch(async (reason) => {
        setError(reason instanceof Error ? reason.message : "The cart could not be saved.");
        // Show what is really saved instead of a change that did not go through.
        await load().then(setLines).catch(() => undefined);
      });
  }

  return {
    lines, ready, error, canShop,
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    setQuantity,
    // Checkout waits for this so a late save cannot put ordered items back in the cart.
    waitUntilSaved: () => saving.current,
    clear: () => setLines([]),
  };
}
