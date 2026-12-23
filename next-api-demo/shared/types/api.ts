import type { Product } from "@/shared/types/product";

// The data the backend gives to the frontend. Both sides use these types, so they cannot drift apart.
export type TaskSummary = { id: number; title: string };

export type TeamMember = { id: number; name: string; email: string; role: string; createdAt: string; emailVerified: boolean };

export type PublicReview = { id: number; rating: number; comment: string; reviewerName: string; date: string };

export type AdminCoupon = {
  id: number;
  code: string;
  type: string;
  value: number;
  minimumSubtotal: number;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
  lastDay: string | null;
  status: "Active" | "Off" | "Expired" | "Used up";
};

export type ProductReviews = {
  reviews: PublicReview[];
  // Only filled for a signed-in customer: may they review, and what did they write?
  canReview: boolean;
  ownReview: { id: number; rating: number; comment: string } | null;
};

// What the shop page shows. error is a message when the products could not be loaded.
export type ShopCatalog = {
  catalog: { products: Product[]; total: number; page: number; pageCount: number };
  categories: string[];
  biggestDiscount: number;
  error: string;
};

export type RecentOrder = {
  id: number;
  status: string;
  total: number;
  createdAt: string;
  items: Array<{ id: number; title: string; quantity: number }>;
};

export type AccountDetails = {
  user: { id: number; name: string; email: string; role: string; emailVerified: boolean };
  orders: Array<{ id: number; status: string; total: number; createdAt: string; trackingCode: string | null }>;
};

export type CustomerPage = {
  total: number;
  page: number;
  pageCount: number;
  customers: Array<{ id: number; name: string; email: string; createdAt: string; orderCount: number; lastOrderAt: string | null; spent: number }>;
};

export type CustomerDetails = {
  id: number;
  name: string;
  email: string;
  createdAt: string;
  emailVerifiedAt: string | null;
  orderCount: number;
  spent: number;
  orders: Array<{ id: number; status: string; paymentStatus: string; total: number; createdAt: string; itemCount: number }>;
};

// The red numbers on the admin menu.
export type AdminNotifications = { newOrders: number };
export type OrderUpdate = { orderId: number; status: string; at: string };

export type AdminOverview = {
  metrics: { activeProducts: number; lowStockCount: number; outOfStockCount: number; openOrders: number };
  recentOrders: Array<{ id: number; customerName: string; customerEmail: string; total: number; status: string; trackingCode: string | null; createdAt: string }>;
  stockAlerts: Array<{ id: number; title: string; category: string; stock: number; sku: string | null }>;
};

type OrderBasics = {
  id: number;
  trackingCode: string | null;
  status: string;
  total: number;
  paymentMethod: string;
  paymentStatus: string;
  shippingName: string;
  shippingAddress: string;
  shippingCity: string;
  createdAt: string;
};

export type StaffOrder = OrderBasics & {
  user: { name: string; email: string };
  items: Array<{ id: number; title: string; quantity: number; thumbnail: string }>;
};

export type TrackedOrder = OrderBasics & {
  discount: number;
  couponCode: string | null;
  items: Array<{ id: number; productId: number; title: string; unitPrice: number; quantity: number; imageCandidates: string[] }>;
  // actor is only sent to staff and admins.
  statusEvents: Array<{ status: string; createdAt: string; actor?: { name: string } | null }>;
};

type SalesSummary = { revenue: number; paidOrders: number; averageOrder: number; newCustomers: number };
export type SalesAnalytics = {
  current: SalesSummary;
  previous: SalesSummary;
  cashToCollect: number;
  series: Array<{ key: string; label: string; revenue: number; orders: number }>;
  topProducts: Array<{ id: number; title: string; units: number; revenue: number }>;
  categories: Array<{ name: string; revenue: number }>;
  statuses: Array<{ status: string; count: number }>;
};
