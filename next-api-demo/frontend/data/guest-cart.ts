import { apiRequest } from "@/frontend/data/api-client";
import { MAX_ORDER_QUANTITY } from "@/shared/order-quantity";
import type { Product } from "@/shared/types/product";
import type { CartLine } from "@/shared/types/store";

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

export function saveGuestCart(lines: CartLine[]) {
  try {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(lines.map(({ id, quantity }) => ({ id, quantity }))));
  } catch {
    // The cart still works on this page when browser storage is unavailable.
  }
}

// Guests keep product IDs in the browser; current prices are loaded from the server.
export async function loadGuestCart(): Promise<CartLine[]> {
  const saved = readSavedLines(GUEST_CART_KEY);
  if (saved.length === 0) return [];
  const { products } = await apiRequest<{ products: Product[] }>(`/api/products?ids=${saved.map((line) => line.id).join(",")}`);
  const quantities = new Map(saved.map((line) => [line.id, line.quantity]));
  return products.map((product) => ({ ...product, quantity: quantities.get(product.id) ?? 1 }));
}

// Signed-in customers keep their cart in the database, so it follows them to any device.
export async function loadCustomerCart(customerId: number): Promise<CartLine[]> {
  // The second key is where this browser kept a customer's cart before carts were saved to accounts.
  const oldKeys = [GUEST_CART_KEY, `markethub-cart-${customerId}`];
  const items = new Map(oldKeys.flatMap(readSavedLines).map((line) => [line.id, line.quantity]));
  if (items.size === 0) return (await apiRequest<{ lines: CartLine[] }>("/api/cart")).lines;

  // Merging the same cart twice is safe: the server keeps the larger quantity.
  const body = { items: [...items].slice(0, 50).map(([productId, quantity]) => ({ productId, quantity })) };
  const { lines } = await apiRequest<{ lines: CartLine[] }>("/api/cart", { method: "POST", body });
  for (const key of oldKeys) localStorage.removeItem(key);
  return lines;
}
