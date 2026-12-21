"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { formatDate, formatDateTime } from "@/lib/date-format";
import ResilientProductImage from "@/app/components/ResilientProductImage";

type OrderItem = {
  id: number;
  productId: number;
  title: string;
  unitPrice: number;
  quantity: number;
  thumbnail: string;
  imageCandidates?: string[];
};
// actor is only sent to staff and admins.
type StatusEvent = { status: string; createdAt: string; actor?: { name: string } | null };
type Order = {
  id: number;
  trackingCode: string | null;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  total: number;
  shippingName: string;
  shippingAddress: string;
  shippingCity: string;
  createdAt: string;
  items: OrderItem[];
  statusEvents: StatusEvent[];
};
type DraftItem = { productId: number; title: string; unitPrice: number; quantity: string };

const formatPrice = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
const paymentLabel = (method: string) => method === "cod" ? "Cash on delivery" : method === "card" ? "Card payment" : "Card payment · demo";
function paymentNote(order: Order) {
  if (order.paymentMethod !== "card") return order.paymentMethod === "cod"
    ? order.paymentStatus === "paid" ? "Paid in cash on delivery." : "Pay in cash when the order is delivered."
    : "This older card selection was a demo. No card details were collected and no payment was processed.";
  if (order.paymentStatus === "paid") return "Paid securely through Stripe. If you cancel before fulfillment, MarketHub requests a refund.";
  if (order.paymentStatus === "refund_pending") return "Your order is cancelled. Stripe is still processing the refund; check this page again for an update.";
  if (order.paymentStatus === "refund_failed") return "Your order is cancelled, but Stripe could not complete the refund. Contact the store for help.";
  if (order.paymentStatus === "refunded") return "Your order is cancelled and Stripe reports that the refund is complete.";
  return "Your card payment is waiting for Stripe confirmation.";
}
const stages = ["placed", "confirmed", "processing", "shipped", "delivered"];
const stageLabels = ["Order placed", "Confirmed", "Preparing", "Shipped", "Delivered"];

function eventNote(event: StatusEvent) {
  return `${formatDateTime(event.createdAt)}${event.actor ? ` by ${event.actor.name}` : ""}`;
}

function keepOrderImages(nextOrder: Order, previousOrder: Order): Order {
  return {
    ...nextOrder,
    items: nextOrder.items.map((item) => {
      const previous = previousOrder.items.find((line) => line.productId === item.productId);
      return { ...item, imageCandidates: previous?.imageCandidates ?? [item.thumbnail] };
    }),
  };
}

export default function OrderTracking({ order: initialOrder, userId, staffHomeHref }: { order: Order; userId: number; staffHomeHref?: string }) {
  // staffHomeHref is set only for staff and admins, who get a read-only view of the order.
  const isStaffView = Boolean(staffHomeHref);
  const homeHref = staffHomeHref ?? "/dashboard/customer";
  const [order, setOrder] = useState(initialOrder);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const cancelingRef = useRef(false);
  const cancelTriggerRef = useRef<HTMLButtonElement>(null);
  const keepOrderButtonRef = useRef<HTMLButtonElement>(null);
  const cancelDialogRef = useRef<HTMLElement>(null);
  const [shippingName, setShippingName] = useState(initialOrder.shippingName);
  const [shippingAddress, setShippingAddress] = useState(initialOrder.shippingAddress);
  const [shippingCity, setShippingCity] = useState(initialOrder.shippingCity);
  const [paymentMethod, setPaymentMethod] = useState(initialOrder.paymentMethod);
  const [items, setItems] = useState<DraftItem[]>(initialOrder.items.map((item) => ({
    productId: item.productId,
    title: item.title,
    unitPrice: item.unitPrice,
    quantity: String(item.quantity),
  })));

  const currentStage = stages.indexOf(order.status);
  const editable = !isStaffView && order.status === "placed" && order.paymentMethod !== "card";
  const cancellable = !isStaffView && (order.status === "placed" || order.status === "awaiting_payment");
  const cancelledEvent = order.statusEvents.findLast((event) => event.status === "cancelled");
  const totalItems = order.items.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    if (!cancelDialogOpen) return;

    const cancelTrigger = cancelTriggerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.requestAnimationFrame(() => keepOrderButtonRef.current?.focus());

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !cancelingRef.current) {
        setCancelDialogOpen(false);
        setCancelError("");
        return;
      }

      if (event.key === "Tab") {
        const dialog = cancelDialogRef.current;
        const focusable = dialog?.querySelectorAll<HTMLElement>("button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex='-1'])");
        if (!focusable?.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!dialog?.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      cancelTrigger?.focus();
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [cancelDialogOpen]);

  useEffect(() => {
    // Empty the cart only on the return trip from Stripe. Reopening an old paid order must not clear a new cart.
    const returnedFromCheckout = new URLSearchParams(window.location.search).get("payment") === "success";
    if (isStaffView || order.paymentStatus !== "paid" || !returnedFromCheckout) return;
    localStorage.removeItem(`markethub-cart-${userId}`);
    window.history.replaceState(null, "", window.location.pathname);
  }, [isStaffView, order.paymentStatus, userId]);

  useEffect(() => {
    if (order.status !== "awaiting_payment") return;
    const interval = window.setInterval(() => {
      void fetch(`/api/orders/${order.id}`)
        .then(async (response) => response.ok ? response.json() : null)
        .then((data) => {
          if (data?.order) setOrder((current) => keepOrderImages(data.order as Order, current));
        })
        .catch(() => undefined);
    }, 3000);
    return () => window.clearInterval(interval);
  }, [order.id, order.status]);

  function startEditing() {
    setShippingName(order.shippingName);
    setShippingAddress(order.shippingAddress);
    setShippingCity(order.shippingCity);
    setPaymentMethod(order.paymentMethod);
    setItems(order.items.map((item) => ({
      productId: item.productId,
      title: item.title,
      unitPrice: item.unitPrice,
      quantity: String(item.quantity),
    })));
    setMessage("");
    setEditing(true);
  }

  async function saveChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setSaving(true);
    const validItems = items.map((item) => ({
      productId: item.productId,
      quantity: Number(item.quantity),
    }));
    if (validItems.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99)) {
      setMessage("Each quantity must be a whole number between 1 and 99.");
      setSaving(false);
      return;
    }

    try {
      const response = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shippingName,
          shippingAddress,
          shippingCity,
          paymentMethod,
          items: validItems,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error || "Could not update the order.");
        return;
      }
      setOrder(keepOrderImages(data.order as Order, order));
      setEditing(false);
      setMessage("Order changes saved. The total was recalculated.");
    } catch {
      setMessage("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function submitCancelOrder() {
    if (cancelingRef.current) return;
    cancelingRef.current = true;
    setCanceling(true);
    setCancelError("");
    setMessage("");
    try {
      const response = await fetch(`/api/orders/${order.id}/cancel`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) {
        setCancelError(data.error || "Could not cancel the order. Please try again.");
        return;
      }
      const updatedOrder = keepOrderImages(data.order as Order, order);
      setOrder(updatedOrder);
      setEditing(false);
      setCancelDialogOpen(false);
      setMessage(updatedOrder.paymentStatus === "refund_pending"
        ? "Order cancelled. Stripe is processing your refund."
        : updatedOrder.paymentStatus === "refund_failed"
          ? "Order cancelled, but the refund could not be completed. Please contact the store."
          : updatedOrder.paymentStatus === "refunded"
            ? "Order cancelled and refund completed."
            : "Order cancelled.");
    } catch {
      setCancelError("Could not reach the server. Please try again.");
    } finally {
      cancelingRef.current = false;
      setCanceling(false);
    }
  }

  function closeCancelDialog() {
    if (cancelingRef.current) return;
    setCancelDialogOpen(false);
    setCancelError("");
  }

  async function refreshStatus() {
    try {
      const response = await fetch(`/api/orders/${order.id}`);
      const data = await response.json();
      if (response.ok) setOrder(keepOrderImages(data.order as Order, order));
      else setMessage(data.error || "Could not refresh the order.");
    } catch {
      setMessage("Could not refresh the order. Check your connection and try again.");
    }
  }

  return (
    <main className="orderPage">
      <header className="orderHeader">
        <Link className="marketBrand" href={homeHref}><span>Market</span>Hub</Link>
        <Link href={homeHref}>{isStaffView ? "Back to orders" : "Continue shopping"}</Link>
      </header>
      <div className="orderPageContainer">
        <nav className="productBreadcrumb" aria-label="Breadcrumb">
          <Link href={homeHref}>{isStaffView ? "Customer orders" : "Marketplace"}</Link><span>/</span><span aria-current="page">Order #{order.id}</span>
        </nav>
        <section className="orderThankYou">
          <div><span className="orderCheck" aria-hidden="true">✓</span><div>{isStaffView
            ? <><p className="marketEyebrow">STAFF VIEW</p><h1>Order #{order.id}</h1><p>This is the customer’s tracking page. Change the order’s status from the order queue.</p></>
            : <><p className="marketEyebrow">THANK YOU FOR YOUR ORDER</p><h1>We’ve got it from here.</h1><p>Your order is saved. You can follow its progress and update it while it’s still being prepared.</p></>}</div></div>
          <div className="orderIdentity"><span>Order number</span><strong>#{order.id}</strong><span>Tracking code</span><strong>{order.trackingCode || `MH-${String(order.id).padStart(6, "0")}`}</strong></div>
        </section>

        {message && <p className="orderPageMessage" role="status">{message}</p>}

        <div className="orderPageGrid">
          <div className="orderMainColumn">
            <section className="trackingCard">
              <div className="trackingCardHeading"><div><p className="marketEyebrow">LIVE ORDER STATUS</p><h2>{order.status === "cancelled" ? "Order cancelled" : "Your delivery journey"}</h2></div><button className="refreshStatus" type="button" onClick={refreshStatus}>↻ Refresh status</button></div>
              {order.status === "awaiting_payment" ? (
                <div className="paymentPendingNotice" role="status">Waiting for Stripe to confirm your payment. This page refreshes automatically while checkout settles.</div>
              ) : order.status === "cancelled" ? (
                <div className="cancelledNotice">This order was cancelled{cancelledEvent ? ` on ${eventNote(cancelledEvent)}` : ""}. If you need help, contact the marketplace team.</div>
              ) : (
                <ol className="trackingTimeline">
                  {stageLabels.map((label, index) => {
                    const done = currentStage >= index;
                    const current = currentStage === index;
                    const event = done ? order.statusEvents.findLast((item) => item.status === stages[index]) : undefined;
                    return <li className={`${done ? "done" : ""} ${current ? "current" : ""}`} key={label}>
                      <span className="timelineDot">{done ? "✓" : index + 1}</span>
                      <span className="timelineText"><b>{label}</b><small>{event ? eventNote(event) : done ? "Complete" : "Waiting for previous step"}</small></span>
                    </li>;
                  })}
                </ol>
              )}
              {order.status !== "delivered" && order.status !== "cancelled" && <p className="deliveryEstimate">Estimated delivery: usually 3–5 business days after confirmation.</p>}
            </section>

            <section className="trackingCard orderItemsCard">
              <div className="trackingCardHeading"><div><p className="marketEyebrow">{totalItems} ITEM{totalItems === 1 ? "" : "S"}</p><h2>What’s in your order</h2></div>{editable && !editing && <button className="editOrderButton" type="button" onClick={startEditing}>Edit order</button>}</div>
              {!editing ? <ul className="trackingItems">
                {order.items.map((item) => <li key={item.id}>
                  <ResilientProductImage
                    sources={item.imageCandidates ?? [item.thumbnail]}
                    alt={item.title}
                    width={72}
                    height={72}
                  />
                  <div><b>{item.title}</b><span>Quantity: {item.quantity}</span></div>
                  <strong>{formatPrice(item.unitPrice * item.quantity)}</strong>
                </li>)}
              </ul> : <form className="editOrderForm" onSubmit={saveChanges}>
                <div className="editShippingGrid">
                  <label>Full name<input value={shippingName} onChange={(event) => setShippingName(event.target.value)} minLength={2} maxLength={100} required /></label>
                  <label>Street address<input value={shippingAddress} onChange={(event) => setShippingAddress(event.target.value)} minLength={5} maxLength={240} required /></label>
                  <label>City<input value={shippingCity} onChange={(event) => setShippingCity(event.target.value)} minLength={2} maxLength={100} required /></label>
                </div>
                <fieldset className="paymentChoices editPaymentChoices" disabled><legend>Payment method (cannot be changed here)</legend>
                  <label><input type="radio" name="editPaymentMethod" value="cod" checked={paymentMethod === "cod"} onChange={() => setPaymentMethod("cod")} /><span><b>Cash on delivery</b></span></label>
                  <label><input type="radio" name="editPaymentMethod" value="card_demo" checked={paymentMethod === "card_demo"} onChange={() => setPaymentMethod("card_demo")} /><span><b>Card payment · demo</b></span></label>
                </fieldset>
                <p className="editItemsLabel">Items and quantities</p>
                <ul className="editItemsList">
                  {items.map((item) => <li key={item.productId}><span>{item.title}</span><input aria-label={`Quantity for ${item.title}`} type="number" min={1} max={99} step={1} required value={item.quantity} onChange={(event) => setItems((current) => current.map((line) => line.productId === item.productId ? { ...line, quantity: event.target.value } : line))} /><button type="button" onClick={() => setItems((current) => current.filter((line) => line.productId !== item.productId))} disabled={items.length < 2}>Remove</button></li>)}
                </ul>
                <div className="editOrderActions"><button type="button" className="cancelEditButton" onClick={() => setEditing(false)}>Keep current order</button><button type="submit" className="saveEditButton" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div>
              </form>}
            </section>
          </div>

          <aside className="orderSideColumn">
            <section className="trackingCard orderSummaryCard"><p className="marketEyebrow">ORDER SUMMARY</p><h2>Delivery &amp; payment</h2>
              <dl><div><dt>Deliver to</dt><dd>{order.shippingName}</dd></div><div><dt>Address</dt><dd>{order.shippingAddress}<br />{order.shippingCity}</dd></div><div><dt>Payment</dt><dd>{paymentLabel(order.paymentMethod)}</dd></div><div><dt>Order date</dt><dd>{formatDate(order.createdAt)}</dd></div></dl>
              <div className="trackingTotal"><span>Total</span><strong>{formatPrice(order.total)}</strong></div>
              <p className="trackingPaymentNote">{paymentNote(order)}</p>
            </section>
            {cancellable && !editing && <button ref={cancelTriggerRef} className="cancelOrderButton" type="button" onClick={() => { setCancelError(""); setCancelDialogOpen(true); }}>Cancel this order</button>}
            <Link className="backToMarket" href={homeHref}>{isStaffView ? "← Return to order queue" : "← Return to marketplace"}</Link>
          </aside>
        </div>
      </div>
      {cancelDialogOpen && <div className="cancelDialogBackdrop" onClick={(event) => { if (event.target === event.currentTarget) closeCancelDialog(); }}>
        <section ref={cancelDialogRef} className="cancelDialog" role="alertdialog" aria-modal="true" aria-labelledby="cancelDialogTitle" aria-describedby="cancelDialogDescription" aria-busy={canceling}>
          <div className="cancelDialogIcon" aria-hidden="true">!</div>
          <p className="marketEyebrow">ORDER CANCELLATION</p>
          <h2 id="cancelDialogTitle">Cancel this order?</h2>
          <p className="cancelDialogDescription" id="cancelDialogDescription">You’re about to cancel order <strong>#{order.id}</strong>. This action can’t be undone.</p>
          <div className="cancelDialogOrder"><span>Order total</span><strong>{formatPrice(order.total)}</strong></div>
          {cancelError && <p className="cancelDialogError" role="alert">{cancelError}</p>}
          <div className="cancelDialogActions">
            <button ref={keepOrderButtonRef} className="keepOrderButton" type="button" onClick={closeCancelDialog} disabled={canceling}>Keep my order</button>
            <button className="confirmCancelButton" type="button" onClick={submitCancelOrder} disabled={canceling}>{canceling ? <><span className="cancelButtonSpinner" aria-hidden="true" />Cancelling…</> : "Yes, cancel order"}</button>
          </div>
          <p className="cancelDialogFootnote">You can close this window and continue tracking your order.</p>
        </section>
      </div>}
      <footer className="marketFooter"><Link className="marketBrand" href={homeHref}><span>Market</span>Hub</Link><p>Everyday finds, all in one place.</p></footer>
    </main>
  );
}
