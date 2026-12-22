import "server-only";

import { getCurrentUser } from "@/backend/auth/session";

type CustomerCheck =
  | { customer: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>; denied?: undefined }
  | { customer?: undefined; denied: Response };

// Carts, wishlists, coupons, and reviews belong to customer accounts only.
export async function requireCustomerApi(): Promise<CustomerCheck> {
  const user = await getCurrentUser();
  if (!user) return { denied: Response.json({ error: "Sign in to continue." }, { status: 401 }) };
  if (user.role !== "customer") return { denied: Response.json({ error: "This is only available to customer accounts." }, { status: 403 }) };
  return { customer: user };
}

export function parseId(value: string) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
