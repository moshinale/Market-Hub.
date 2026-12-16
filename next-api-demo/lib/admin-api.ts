import "server-only";

import { getCurrentUser } from "@/lib/session";

// Every catalog write and admin catalog read is checked on the server.
export async function requireAdminApi() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to manage products." }, { status: 401 });
  if (user.role !== "admin") {
    return Response.json({ error: "Only administrators can manage products." }, { status: 403 });
  }
  return null;
}
