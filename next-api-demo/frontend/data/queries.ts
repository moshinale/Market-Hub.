import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { apiRequest } from "@/frontend/data/api-client";
import type { AccountDetails, AdminCoupon, AdminNotifications, AdminOverview, OrderUpdate, CustomerDetails, CustomerPage, ProductReviews, RecentOrder, SalesAnalytics, ShopCatalog, StaffOrder, TaskSummary, TeamMember, TrackedOrder } from "@/shared/types/api";
import type { AnalyticsRange } from "@/shared/analytics-ranges";
import { getCatalogParams } from "@/shared/catalog-filters";
import type { CatalogFilters } from "@/shared/catalog-filters";
import { getCustomerParams } from "@/shared/customer-filters";
import type { CustomerFilters } from "@/shared/customer-filters";
import { loadCustomerCart, loadGuestCart } from "@/frontend/data/guest-cart";
import { loadSavedCoupon } from "@/frontend/data/saved-coupon";
import type { Product } from "@/shared/types/product";
import type { SavedAddress } from "@/shared/types/store";

// Each query has one name (its key) and one way to load it. Server pages fill the same keys
// with data from the database, so the browser starts with it instead of loading it again.
// null is a guest. The customer's ID is in the key, so two accounts never share a cart.
export const cartQuery = (customerId: number | null) => queryOptions({
  queryKey: ["cart", customerId ?? "guest"],
  queryFn: () => customerId === null ? loadGuestCart() : loadCustomerCart(customerId),
});

export const savedCouponQuery = queryOptions({ queryKey: ["saved-coupon"], queryFn: loadSavedCoupon, staleTime: Infinity });

export const couponCheckQuery = (customerId: number | null, code: string, items: Array<{ productId: number; quantity: number }>) => queryOptions({
  queryKey: ["coupon-check", customerId, code, items],
  queryFn: ({ signal }) => apiRequest<{ code: string; discount: number }>("/api/coupons/check", { method: "POST", body: { code, items }, signal }),
  // Keep the last answer for the same code on screen while a changed cart is checked.
  placeholderData: (previous, previousQuery) => previousQuery?.queryKey[2] === code ? previous : undefined,
  // A coupon can expire or be used up at any time, so an old answer is never trusted.
  staleTime: 0,
});

export const wishlistQuery = (customerId: number | null) => queryOptions({
  queryKey: ["wishlist", customerId],
  queryFn: async ({ signal }) => (await apiRequest<{ productIds: number[] }>("/api/wishlist", { signal })).productIds,
  enabled: customerId !== null,
});

export const productSuggestionsQuery = (search: string) => queryOptions({
  queryKey: ["product-suggestions", search],
  queryFn: async ({ signal }) => (await apiRequest<{ products: Product[] }>(`/api/products?limit=6&search=${encodeURIComponent(search)}`, { signal })).products,
});

export const orderQuery = (id: number) => queryOptions({
  queryKey: ["order", id],
  queryFn: async ({ signal }) => (await apiRequest<{ order: TrackedOrder }>(`/api/orders/${id}`, { signal })).order,
  // Check often while Stripe confirms a payment, now and then while the order moves, and not at all once it is finished.
  refetchInterval: ({ state }) => {
    const status = state.data?.status;
    if (status === "awaiting_payment") return 3_000;
    return status === "delivered" || status === "cancelled" ? false : 30_000;
  },
});

export const staffOrdersQuery = (search: string) => queryOptions({
  queryKey: ["staff-orders", search],
  queryFn: async ({ signal }) => (await apiRequest<{ orders: StaffOrder[] }>(`/api/staff/orders?search=${encodeURIComponent(search)}`, { signal })).orders,
  // Keep the last list on screen while a new search loads, and pick up new orders by itself.
  placeholderData: keepPreviousData,
  refetchInterval: 30_000,
});

export const tasksQuery = queryOptions({
  queryKey: ["tasks"],
  queryFn: async ({ signal }) => (await apiRequest<{ tasks: TaskSummary[] }>("/api/tasks", { signal })).tasks,
});

// The Products and Inventory pages share this list, so a change on one shows on the other.
export const adminProductsQuery = queryOptions({
  queryKey: ["admin-products"],
  queryFn: async ({ signal }) => (await apiRequest<{ products: Product[] }>("/api/admin/products", { signal })).products,
});

export const couponsQuery = queryOptions({
  queryKey: ["coupons"],
  queryFn: async ({ signal }) => (await apiRequest<{ coupons: AdminCoupon[] }>("/api/admin/coupons", { signal })).coupons,
});

export const teamQuery = queryOptions({
  queryKey: ["team"],
  queryFn: async ({ signal }) => (await apiRequest<{ members: TeamMember[] }>("/api/admin/users", { signal })).members,
});

export const customersQuery = (filters: CustomerFilters) => queryOptions({
  queryKey: ["customers", filters],
  queryFn: ({ signal }) => apiRequest<CustomerPage>(`/api/admin/customers?${getCustomerParams(filters)}`, { signal }),
  placeholderData: keepPreviousData,
});

// The shop page. The filters are part of the key, so every search and page has its own saved answer.
export const shopQuery = (filters: CatalogFilters) => queryOptions({
  queryKey: ["shop", filters],
  queryFn: ({ signal }) => apiRequest<ShopCatalog>(`/api/shop?${getCatalogParams(filters)}`, { signal }),
});

export const productQuery = (id: number) => queryOptions({
  queryKey: ["product", id],
  queryFn: async ({ signal }) => (await apiRequest<{ product: Product }>(`/api/products/${id}`, { signal })).product,
});

// Reviews come with what the signed-in customer may do, so the customer is part of the key.
export const reviewsQuery = (productId: number, customerId: number | null) => queryOptions({
  queryKey: ["reviews", productId, customerId ?? "guest"],
  queryFn: ({ signal }) => apiRequest<ProductReviews>(`/api/products/${productId}/reviews`, { signal }),
});

export const wishlistProductsQuery = (customerId: number | null) => queryOptions({
  queryKey: ["wishlist-products", customerId],
  queryFn: async ({ signal }) => (await apiRequest<{ products: Product[] }>("/api/wishlist/products", { signal })).products,
  enabled: customerId !== null,
});

export const recentOrdersQuery = (customerId: number | null) => queryOptions({
  queryKey: ["recent-orders", customerId],
  queryFn: async ({ signal }) => (await apiRequest<{ orders: RecentOrder[] }>("/api/orders", { signal })).orders,
  enabled: customerId !== null,
});

export const accountQuery = (userId: number) => queryOptions({
  queryKey: ["account", userId],
  queryFn: ({ signal }) => apiRequest<AccountDetails>("/api/account", { signal }),
});

// The shop's checkout and the account page share these, so a change on one shows on the other.
export const addressesQuery = (userId: number | null) => queryOptions({
  queryKey: ["addresses", userId],
  queryFn: async ({ signal }) => (await apiRequest<{ addresses: SavedAddress[] }>("/api/account/addresses", { signal })).addresses,
  enabled: userId !== null,
});

export const overviewQuery = queryOptions({
  queryKey: ["admin-overview"],
  queryFn: ({ signal }) => apiRequest<AdminOverview>("/api/admin/overview", { signal }),
  // New orders and low stock appear without a reload.
  refetchInterval: 30_000,
});

export const analyticsQuery = (range: AnalyticsRange) => queryOptions({
  queryKey: ["analytics", range],
  queryFn: ({ signal }) => apiRequest<SalesAnalytics>(`/api/admin/analytics?range=${range}`, { signal }),
});

export const customerQuery = (id: number) => queryOptions({
  queryKey: ["customer", id],
  queryFn: async ({ signal }) => (await apiRequest<{ customer: CustomerDetails }>(`/api/admin/customers/${id}`, { signal })).customer,
});

// The red number on the admin menu. It looks again every 15 seconds, so a new order shows up without a reload.
export const notificationsQuery = queryOptions({
  queryKey: ["admin-notifications"],
  queryFn: ({ signal }) => apiRequest<AdminNotifications>("/api/admin/notifications", { signal }),
  refetchInterval: 15_000,
  // Always ask the server when the admin comes back to the tab, instead of trusting an old number.
  staleTime: 0,
});

// The orders with news for this customer. It looks again every 15 seconds, so a shipped order shows up without a reload.
export const orderUpdatesQuery = (userId: number) => queryOptions({
  queryKey: ["order-updates", userId],
  queryFn: async ({ signal }) => (await apiRequest<{ updates: OrderUpdate[] }>("/api/orders/updates", { signal })).updates,
  refetchInterval: 15_000,
  staleTime: 0,
});
