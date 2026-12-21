import { prisma } from "@/lib/prisma";
import { CouponError, getCouponDiscount } from "@/lib/coupons";
import { getOrderTotals } from "@/lib/order-totals";
import { hideStaffNames, orderTrackingInclude } from "@/lib/order-history";
import { isTeamRole } from "@/lib/roles";
import { getCurrentUser } from "@/lib/session";
import {
  getPricedOrderItems,
  InsufficientStockError,
  orderInputSchema,
  ProductServiceError,
} from "@/lib/order-checkout";

export const runtime = "nodejs";

function parseId(value: string) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

class OrderEditError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function GET(_request: Request, context: RouteContext<"/api/orders/[id]">) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to view this order." }, { status: 401 });
  const { id: idText } = await context.params;
  const id = parseId(idText);
  if (!id) return Response.json({ error: "A valid order ID is required." }, { status: 400 });

  // Staff can read any order; customers can only read their own.
  const order = await prisma.order.findFirst({
    where: isTeamRole(user.role) ? { id } : { id, userId: user.id },
    include: orderTrackingInclude,
  });
  if (!order) return Response.json({ error: "Order not found." }, { status: 404 });
  return Response.json({ order: isTeamRole(user.role) ? order : hideStaffNames(order) });
}

export async function PATCH(request: Request, context: RouteContext<"/api/orders/[id]">) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to edit this order." }, { status: 401 });
  const { id: idText } = await context.params;
  const id = parseId(idText);
  if (!id) return Response.json({ error: "A valid order ID is required." }, { status: 400 });

  const existingOrder = await prisma.order.findFirst({ where: { id, userId: user.id } });
  if (!existingOrder) return Response.json({ error: "Order not found." }, { status: 404 });
  if (existingOrder.status !== "placed") {
    return Response.json({ error: "This order can no longer be edited after fulfillment begins." }, { status: 409 });
  }
  if (existingOrder.paymentMethod === "card" && existingOrder.paymentStatus === "paid") {
    return Response.json({ error: "Paid card orders can no longer be edited. Cancel the order for a refund, then place a replacement order." }, { status: 409 });
  }

  const body = await request.json().catch(() => null);
  const result = orderInputSchema.safeParse(body);
  if (!result.success) {
    return Response.json(
      { error: result.error.issues[0]?.message ?? "Check the order details." },
      { status: 400 }
    );
  }
  if (result.data.paymentMethod !== existingOrder.paymentMethod) {
    return Response.json({ error: "Change the payment method by cancelling this order and placing a new one." }, { status: 400 });
  }

  try {
    const updatedOrder = await prisma.$transaction(async (transaction) => {
      const order = await transaction.order.findFirst({
        where: { id, userId: user.id, status: "placed" },
        include: { items: true },
      });
      if (!order) {
        throw new OrderEditError("This order can no longer be edited.", 409);
      }

      const previousQuantities = new Map<number, number>();
      const archivedSnapshots = new Map<number, { quantity: number; item: typeof order.items[number] }>();
      for (const item of order.items) {
        if (!item.inventoryReserved) continue;
        previousQuantities.set(
          item.productId,
          (previousQuantities.get(item.productId) ?? 0) + item.quantity
        );
        const previous = archivedSnapshots.get(item.productId);
        archivedSnapshots.set(item.productId, {
          quantity: (previous?.quantity ?? 0) + item.quantity,
          item: previous?.item ?? item,
        });
      }

      const requestedIds = result.data.items.map((item) => item.productId);
      const activeProducts = await transaction.product.findMany({
        where: { id: { in: requestedIds }, isActive: true },
        select: { id: true },
      });
      const activeIds = new Set(activeProducts.map((product) => product.id));
      const activePricedItems = await getPricedOrderItems(
        result.data.items.filter((item) => activeIds.has(item.productId)),
        transaction,
        new Map(order.items.map((item) => [item.productId, item.quantity]))
      );
      const activePricesById = new Map(activePricedItems.map((item) => [item.productId, item]));
      const pricedItems = result.data.items.map((requestedItem) => {
        const currentProduct = activePricesById.get(requestedItem.productId);
        if (currentProduct) return currentProduct;

        // Keep an already reserved archived item at its order-time snapshot price, but do not
        // let an order increase the quantity of something the shop no longer sells.
        const snapshot = archivedSnapshots.get(requestedItem.productId);
        if (!snapshot || requestedItem.quantity > snapshot.quantity) {
          throw new ProductServiceError("An archived product cannot be added or increased in this order.");
        }
        return {
          productId: requestedItem.productId,
          title: snapshot.item.title,
          unitPrice: snapshot.item.unitPrice,
          quantity: requestedItem.quantity,
          thumbnail: snapshot.item.thumbnail,
        };
      });
      const requestedQuantities = new Map(pricedItems.map((item) => [item.productId, item.quantity]));

      // Adjust only the quantity difference; the existing order already reserved its old items.
      const productIds = new Set([...previousQuantities.keys(), ...requestedQuantities.keys()]);
      for (const productId of productIds) {
        const difference = (requestedQuantities.get(productId) ?? 0) - (previousQuantities.get(productId) ?? 0);
        if (difference > 0) {
          const stockChange = await transaction.product.updateMany({
            where: { id: productId, isActive: true, stock: { gte: difference } },
            data: { stock: { decrement: difference } },
          });
          if (stockChange.count !== 1) {
            const product = await transaction.product.findUnique({ where: { id: productId } });
            if (!product || !product.isActive) throw new ProductServiceError("A product is no longer available.");
            throw new InsufficientStockError(`Only ${product.stock} of ${product.title} are currently available.`);
          }
        } else if (difference < 0) {
          // Restock items removed from the order, including archived products.
          await transaction.product.updateMany({
            where: { id: productId },
            data: { stock: { increment: Math.abs(difference) } },
          });
        }
      }

      // The coupon stays on the order, so its discount follows the new item total.
      const coupon = order.couponCode ? await transaction.coupon.findUnique({ where: { code: order.couponCode } }) : null;
      const discount = coupon ? getCouponDiscount(coupon, getOrderTotals(pricedItems).subtotal) : 0;
      const updateResult = await transaction.order.updateMany({
        where: { id, userId: user.id, status: "placed" },
        data: {
          shippingName: result.data.shippingName,
          shippingAddress: result.data.shippingAddress,
          shippingCity: result.data.shippingCity,
          paymentMethod: result.data.paymentMethod,
          discount,
          total: getOrderTotals(pricedItems, discount).total,
        },
      });
      if (updateResult.count !== 1) throw new OrderEditError("This order can no longer be edited.", 409);

      await transaction.orderItem.deleteMany({ where: { orderId: id } });
      await transaction.orderItem.createMany({
        data: pricedItems.map((item) => ({ ...item, orderId: id, inventoryReserved: true })),
      });

      const refreshedOrder = await transaction.order.findUnique({
        where: { id },
        include: orderTrackingInclude,
      });
      if (!refreshedOrder) throw new OrderEditError("Order not found.", 404);
      return refreshedOrder;
    });

    return Response.json({ order: hideStaffNames(updatedOrder) });
  } catch (error) {
    if (error instanceof OrderEditError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof InsufficientStockError || error instanceof ProductServiceError || error instanceof CouponError) {
      return Response.json({ error: error.message }, { status: 409 });
    }
    console.error(`[PATCH /api/orders/${id}] Failed to edit order:`, error);
    return Response.json({ error: "Order could not be updated. Please try again." }, { status: 500 });
  }
}
