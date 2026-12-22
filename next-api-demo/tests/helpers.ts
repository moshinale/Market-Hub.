import type { Prisma } from "@/backend/generated/prisma/client";
import { prisma } from "@/backend/database/prisma";

let counter = 0;

export function createUser(role: "customer" | "staff" | "admin" = "customer") {
  counter += 1;
  return prisma.user.create({
    data: { name: `Test ${role}`, email: `${role}-${counter}@example.com`, passwordHash: "not-a-real-hash", role, emailVerifiedAt: new Date() },
  });
}

export function createProduct(overrides: Partial<Prisma.ProductCreateInput> = {}) {
  return prisma.product.create({
    data: {
      title: "Test product",
      description: "A product used by the automated tests.",
      category: "testing",
      price: 20,
      stock: 100,
      thumbnail: "/product-placeholder.svg",
      ...overrides,
    },
  });
}

export function createOrder(input: {
  userId: number;
  productId: number;
  quantity?: number;
  status?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  paymentIntentId?: string;
  checkoutSessionId?: string;
  createdAt?: Date;
}) {
  const { productId, quantity = 1, ...order } = input;
  return prisma.order.create({
    data: {
      total: 20 * quantity,
      shippingName: "Test Customer",
      shippingAddress: "1 Test Street",
      shippingCity: "Lahore",
      ...order,
      items: {
        create: { productId, quantity, title: "Test product", unitPrice: 20, thumbnail: "/product-placeholder.svg", inventoryReserved: true },
      },
    },
  });
}

export function jsonRequest(url: string, method: string, body?: unknown) {
  return new Request(`http://localhost:3000${url}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export const routeParams = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
