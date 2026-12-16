import { emailActionMarkup, escapeHtml, getAppUrl, sendTransactionalEmail } from "@/lib/email";

type OrderSummary = {
  id: number;
  total: number;
  status: string;
  trackingCode: string | null;
  items: Array<{ title: string; quantity: number }>;
};
type Recipient = { name: string; email: string };

function orderList(order: OrderSummary) {
  return order.items.map((item) => `${item.title} × ${item.quantity}`).join("\n");
}

function orderListHtml(order: OrderSummary) {
  return `<ul>${order.items.map((item) => `<li>${escapeHtml(item.title)} × ${item.quantity}</li>`).join("")}</ul>`;
}

function orderUrl(order: OrderSummary, requestUrl: string) {
  return new URL(`/orders/${order.id}`, getAppUrl(requestUrl)).toString();
}

export async function sendOrderConfirmation(order: OrderSummary, recipient: Recipient, requestUrl: string) {
  try {
    const url = orderUrl(order, requestUrl);
    const items = orderList(order);
    const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(order.total);
    await sendTransactionalEmail({
      to: recipient.email,
      subject: `MarketHub order #${order.id} confirmed`,
      text: `Hello ${recipient.name}, your order #${order.id} is confirmed.\n${items}\nTotal: ${amount}\nTrack your order: ${url}`,
      html: `${emailActionMarkup("Order confirmed", `Hello ${recipient.name}, we have received order #${order.id}. The total is ${amount}.`, "Track order", url, "available in your account")}${orderListHtml(order)}`,
    });
  } catch (error) {
    console.error("[email] Could not prepare an order confirmation:", error instanceof Error ? error.message : "unknown error");
  }
}

export async function sendOrderStatusNotice(order: OrderSummary, recipient: Recipient, requestUrl: string) {
  if (order.status !== "shipped" && order.status !== "delivered") return;
  try {
    const url = orderUrl(order, requestUrl);
    const label = order.status === "shipped" ? "Your order has shipped" : "Your order was delivered";
    const detail = order.trackingCode ? `Tracking code: ${order.trackingCode}.` : "Open your order page for the latest details.";
    await sendTransactionalEmail({
      to: recipient.email,
      subject: `MarketHub order #${order.id} ${order.status}`,
      text: `Hello ${recipient.name}, ${label.toLowerCase()}. ${detail} Track your order: ${url}`,
      html: emailActionMarkup(label, `Hello ${recipient.name}, ${detail}`, "View order status", url, "available in your account"),
    });
  } catch (error) {
    console.error("[email] Could not prepare an order status email:", error instanceof Error ? error.message : "unknown error");
  }
}
