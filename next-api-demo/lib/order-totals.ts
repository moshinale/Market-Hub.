// Shared by the checkout form and the server, so the customer sees the same total they are charged.
const round = (value: number) => Math.round(value * 100) / 100;

type PricedLine = { unitPrice: number; quantity: number };

export function getOrderTotals(lines: PricedLine[], discount = 0) {
  const subtotal = round(lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0));
  // Free delivery is based on the price before any coupon.
  const delivery = subtotal === 0 || subtotal >= 50 ? 0 : 5.99;
  return { subtotal, discount, delivery, total: round(subtotal - discount + delivery) };
}

export const getSalePrice = (product: { price: number; discountPercentage: number }) =>
  round(product.price * (1 - product.discountPercentage / 100));
