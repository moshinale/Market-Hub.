import { getCurrentUser } from "@/backend/auth/session";
import { cancelOrder } from "@/backend/services/order-cancellation";
import { hideStaffNames } from "@/backend/services/order-history";

type CancelRouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: CancelRouteContext) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to cancel this order." }, { status: 401 });
  const { id: idText } = await context.params;
  const id = Number(idText);
  if (!Number.isSafeInteger(id) || id < 1) {
    return Response.json({ error: "A valid order ID is required." }, { status: 400 });
  }

  // Customers can cancel their own order until staff confirm it.
  const result = await cancelOrder(id, { actorId: user.id, userId: user.id, allowedStatuses: ["awaiting_payment", "placed"] });
  if ("error" in result) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ order: hideStaffNames(result.order) });
}
