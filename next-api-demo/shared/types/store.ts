import type { Product } from "@/shared/types/product";

// null means a guest. Staff and administrators can look at the shop but not buy.
export type StoreUser = { id: number; name: string; role: string } | null;
export type CartLine = Product & { quantity: number };
export type SavedAddress = { id: number; label: string; recipientName: string; streetAddress: string; city: string; phone: string | null; isDefault: boolean };
