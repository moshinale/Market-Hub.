import { getCurrentUser } from "@/backend/auth/session";
import { getUnreadOrderUpdates } from "@/backend/services/order-history";

// The orders with news for the signed-in customer. This is the red number in the customer menu.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to see your order updates." }, { status: 401 });
  if (user.role !== "customer") return Response.json({ updates: [] });
  return Response.json({ updates: await getUnreadOrderUpdates(user.id) });
}
