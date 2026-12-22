import "server-only";

import { getCurrentUser } from "@/backend/auth/session";

// Every admin API route is checked on the server: products, stock, coupons, customers, and team.
export async function requireAdminApi() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to manage the store." }, { status: 401 });
  if (user.role !== "admin") {
    return Response.json({ error: "Only administrators can do this." }, { status: 403 });
  }
  return null;
}
