import { z } from "zod";
import { getSavedCart, MAX_CART_LINES, mergeIntoSavedCart, saveCartLine } from "@/lib/cart";
import { requireCustomerApi } from "@/lib/customer-api";
import { MAX_ORDER_QUANTITY } from "@/lib/order-quantity";

export const runtime = "nodejs";

const lineSchema = z.object({
  productId: z.number().int().positive(),
  // A quantity of zero removes the product.
  quantity: z.number().int().min(0).max(MAX_ORDER_QUANTITY),
});
const mergeSchema = z.object({ items: z.array(lineSchema.extend({ quantity: z.number().int().min(1).max(MAX_ORDER_QUANTITY) })).max(MAX_CART_LINES) });

export async function GET() {
  const { customer, denied } = await requireCustomerApi();
  if (denied) return denied;
  return Response.json({ lines: await getSavedCart(customer.id) });
}

export async function PUT(request: Request) {
  const { customer, denied } = await requireCustomerApi();
  if (denied) return denied;
  const result = lineSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return Response.json({ error: `Choose a quantity from 0 to ${MAX_ORDER_QUANTITY}.` }, { status: 400 });
  const error = await saveCartLine(customer.id, result.data);
  return error ? Response.json({ error }, { status: 409 }) : Response.json({ saved: true });
}

// Called once after sign-in to bring along whatever was added as a guest.
export async function POST(request: Request) {
  const { customer, denied } = await requireCustomerApi();
  if (denied) return denied;
  const result = mergeSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return Response.json({ error: "The saved cart could not be read." }, { status: 400 });
  await mergeIntoSavedCart(customer.id, result.data.items);
  return Response.json({ lines: await getSavedCart(customer.id) });
}
