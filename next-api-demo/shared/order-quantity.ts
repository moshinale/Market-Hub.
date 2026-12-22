export const MAX_ORDER_QUANTITY = 99;

type QuantityProduct = { stock: number; minimumOrderQuantity?: number };

export function getMinimumQuantity(product: QuantityProduct) {
  return Math.max(1, product.minimumOrderQuantity ?? 1);
}

// A product with less stock than its minimum order cannot be bought until it is restocked.
export function canBuyProduct(product: QuantityProduct) {
  return Math.min(product.stock, MAX_ORDER_QUANTITY) >= getMinimumQuantity(product);
}
