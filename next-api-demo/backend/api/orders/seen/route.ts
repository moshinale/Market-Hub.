import { z } from "zod";
import { getCurrentUser } from "@/backend/auth/session";
import { markOrdersSeen } from "@/backend/services/order-history";

// Send an order number to mark that order as read, or nothing to mark every order as read.
const seenSchema = z.object({ orderId: z.coerce.number().int().positive().optional() });

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to see your order updates." }, { status: 401 });
  if (user.role !== "customer") return Response.json({ marked: 0 });
  const result = seenSchema.safeParse(await request.json().catch(() => ({})));
  if (!result.success) return Response.json({ error: "Choose a valid order." }, { status: 400 });
  // Only the customer's own orders are touched, whatever number is sent.
  return Response.json({ marked: await markOrdersSeen(user.id, result.data.orderId) });
}
