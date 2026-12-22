import { parseId } from "@/backend/auth/customer-api";
import { getActiveProductById } from "@/backend/services/products";

// One product for its page. Archived and unknown products are not found.
export async function GET(_request: Request, context: RouteContext<"/api/products/[id]">) {
  const id = parseId((await context.params).id);
  const product = id ? await getActiveProductById(id) : null;
  if (!product) return Response.json({ error: "Product not found." }, { status: 404 });
  return Response.json({ product });
}
