"use client";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAppForm, useFormProps } from "@/frontend/components/form";
import ResilientProductImage from "@/frontend/components/ResilientProductImage";
import { apiRequest } from "@/frontend/data/api-client";
import { formatDate, formatDateTime } from "@/shared/date-format";
import { formatPrice } from "@/shared/money";
import { orderEditSchema } from "@/shared/order-input";
import { MAX_ORDER_QUANTITY } from "@/shared/order-quantity";
import { orderQuery } from "@/frontend/data/queries";
import { getFieldErrors, toNumber } from "@/frontend/utils/form-errors";
import type { TrackedOrder } from "@/shared/types/api";

type Order = TrackedOrder;
type StatusEvent = Order["statusEvents"][number];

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

function getHeading({ status, paymentMethod }: Order) {
  if (status === "cancelled") return { eyebrow: "ORDER CANCELLED", title: "This order was cancelled.", text: "Nothing more will be delivered. You can order again from the shop at any time." };
  if (status === "delivered") return { eyebrow: "ORDER DELIVERED", title: "Your order has arrived.", text: "Thank you for shopping with us. You can now review what you bought on its product page." };
  if (status === "placed" && paymentMethod !== "card") return { eyebrow: "THANK YOU FOR YOUR ORDER", title: "We’ve got it from here.", text: "Your order is saved. You can follow its progress here and change it until we confirm it." };
  return { eyebrow: "THANK YOU FOR YOUR ORDER", title: "We’ve got it from here.", text: "Your order is saved. You can follow its progress here." };
}

function eventNote(event: StatusEvent) {
  return `${formatDateTime(event.createdAt)}${event.actor ? ` by ${event.actor.name}` : ""}`;
}

// The page puts the order in the TanStack Query cache before this component is drawn.
export default function OrderTracking({ orderId, staffHomeHref, embedded = false }: { orderId: number; staffHomeHref?: string; embedded?: boolean }) {
  const { data: order } = useQuery(orderQuery(orderId));
  return order ? <OrderDetails order={order} staffHomeHref={staffHomeHref} embedded={embedded} /> : <main className="orderPage"><p className="orderPageMessage" role="status">Loading your order…</p></main>;
}

type OrderEdit = { shippingName: string; shippingAddress: string; shippingCity: string; items: Array<{ productId: number; title: string; quantity: string }> };
// Quantities are text while someone is typing. The API gets numbers.
const toPayload = ({ items, ...delivery }: OrderEdit) => ({ ...delivery, items: items.map((item) => ({ productId: item.productId, quantity: toNumber(item.quantity) })) });

// Replaces the item list while a customer changes an order that is not confirmed yet.
function EditOrderForm({ order, onSaved, onClose }: { order: Order; onSaved: () => Promise<void>; onClose: () => void }) {
  const save = useMutation({
    mutationFn: (body: object) => apiRequest(`/api/orders/${order.id}`, { method: "PATCH", body }),
    onSuccess: onSaved,
  });
  const defaultValues: OrderEdit = {
    shippingName: order.shippingName,
    shippingAddress: order.shippingAddress,
    shippingCity: order.shippingCity,
    items: order.items.map(({ productId, title, quantity }) => ({ productId, title, quantity: String(quantity) })),
  };
  const form = useAppForm({
    defaultValues,
    // Check on submit first, then again on every change, so nobody sees errors while still typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(orderEditSchema, toPayload(value)) },
    onSubmit: async ({ value }) => {
      await save.mutateAsync({ ...toPayload(value), paymentMethod: order.paymentMethod }).catch(() => null);
    },
  });
  const formProps = useFormProps(form);

  return (
    <form className="editOrderForm" {...formProps}>
      <div className="editShippingGrid">
        <form.AppField name="shippingName">{(field) => <field.TextField label="Full name" maxLength={100} />}</form.AppField>
        <form.AppField name="shippingAddress">{(field) => <field.TextField label="Street address" maxLength={240} />}</form.AppField>
        <form.AppField name="shippingCity">{(field) => <field.TextField label="City" maxLength={100} />}</form.AppField>
      </div>
      <p className="editItemsLabel">Items and quantities</p>
      <form.AppField name="items" mode="array">{(items) => <>
        <ul className="editItemsList">
          {items.state.value.map((item, index) => (
            <li key={item.productId}>
              <span>{item.title}</span>
              <form.Field name={`items[${index}].quantity`}>{(field) => (
                <input aria-label={`Quantity for ${item.title}`} type="number" min={1} max={MAX_ORDER_QUANTITY} step={1} value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} />
              )}</form.Field>
              <button type="button" onClick={() => items.removeValue(index)} disabled={items.state.value.length < 2}>Remove</button>
            </li>
          ))}
        </ul>
        <items.FieldError />
      </>}</form.AppField>
      {save.error && <p className="checkoutError" role="alert">{save.error.message}</p>}
      <div className="editOrderActions"><button type="button" className="cancelEditButton" onClick={onClose}>Keep current order</button><button type="submit" className="saveEditButton" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save changes"}</button></div>
    </form>
  );
}

function OrderDetails({ order, staffHomeHref, embedded }: { order: Order; staffHomeHref?: string; embedded: boolean }) {
  const queryClient = useQueryClient();
  const { queryKey } = orderQuery(order.id);
  // staffHomeHref is set only for staff and admins, who get a read-only view of the order.
  const isStaffView = Boolean(staffHomeHref);
  const heading = getHeading(order);
  const homeHref = staffHomeHref ?? "/shop";
  // Opening the order tells the store the customer has read its news, here and on any other device.
  const latestEventAt = order.statusEvents.at(-1)?.createdAt;
  useEffect(() => {
    if (isStaffView) return;
    apiRequest("/api/orders/seen", { method: "POST", body: { orderId: order.id } })
      .then(() => queryClient.invalidateQueries({ queryKey: ["order-updates"] }))
      .catch(() => undefined);
  }, [isStaffView, order.id, latestEventAt, queryClient]);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  // The key handler below is set once per opening, so it reads the latest value from here.
  const cancelingRef = useRef(false);
  const cancelTriggerRef = useRef<HTMLButtonElement>(null);
  const keepOrderButtonRef = useRef<HTMLButtonElement>(null);
  const cancelDialogRef = useRef<HTMLElement>(null);

  async function showSavedOrder() {
    await queryClient.invalidateQueries({ queryKey });
    setEditing(false);
    setMessage("Order changes saved. The total was recalculated.");
  }
  const cancel = useMutation({
    mutationFn: () => apiRequest<{ order: Pick<Order, "paymentStatus"> }>(`/api/orders/${order.id}/cancel`, { method: "POST" }),
    onMutate: () => { cancelingRef.current = true; },
    onSuccess: async ({ order: { paymentStatus } }) => {
      await queryClient.invalidateQueries({ queryKey });
      setEditing(false);
      setCancelDialogOpen(false);
      setMessage(paymentStatus === "refund_pending"
        ? "Order cancelled. Stripe is processing your refund."
        : paymentStatus === "refund_failed"
          ? "Order cancelled, but the refund could not be completed. Please contact the store."
          : paymentStatus === "refunded"
            ? "Order cancelled and refund completed."
            : "Order cancelled.");
    },
    onSettled: () => { cancelingRef.current = false; },
  });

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

  function submitCancelOrder() {
    if (cancelingRef.current) return;
    setMessage("");
    cancel.mutate();
  }

  function closeCancelDialog() {
    if (cancelingRef.current) return;
    setCancelDialogOpen(false);
  }

  async function refreshStatus() {
    setMessage("");
    // Without throwOnError a failed refresh would look like nothing happened.
    await queryClient.refetchQueries({ queryKey }, { throwOnError: true }).catch((error: Error) => setMessage(error.message));
  }

  return (
    <main className={`orderPage${embedded ? " embeddedOrderPage" : ""}`}>
      {!embedded && <header className="orderHeader">
        <Link className="marketBrand" href={homeHref}><span>Market</span>Hub</Link>
        <Link href={homeHref}>{isStaffView ? "Back to orders" : "Continue shopping"}</Link>
      </header>}
      <div className="orderPageContainer">
        <nav className="productBreadcrumb" aria-label="Breadcrumb">
          <Link href={embedded ? "/orders" : homeHref}>{isStaffView ? "Customer orders" : embedded ? "My orders" : "Marketplace"}</Link><span>/</span><span aria-current="page">Order #{order.id}</span>
        </nav>
        <section className="orderThankYou">
          <div><span className={`orderCheck${order.status === "cancelled" ? " cancelled" : ""}`} aria-hidden="true">{order.status === "cancelled" ? "×" : "✓"}</span><div>{isStaffView
            ? <><p className="marketEyebrow">STAFF VIEW</p><h1>Order #{order.id}</h1><p>This is the customer’s tracking page. Change the order’s status from the order queue.</p></>
            : <><p className="marketEyebrow">{heading.eyebrow}</p><h1>{heading.title}</h1><p>{heading.text}</p></>}</div></div>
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
              <div className="trackingCardHeading"><div><p className="marketEyebrow">{totalItems} ITEM{totalItems === 1 ? "" : "S"}</p><h2>What’s in your order</h2></div>{editable && !editing && <button className="editOrderButton" type="button" onClick={() => { setMessage(""); setEditing(true); }}>Edit order</button>}</div>
              {!editing ? <ul className="trackingItems">
                {order.items.map((item) => <li key={item.id}>
                  <ResilientProductImage
                    sources={item.imageCandidates}
                    alt={item.title}
                    width={72}
                    height={72}
                  />
                  <div><b>{item.title}</b><span>Quantity: {item.quantity}</span></div>
                  <strong>{formatPrice(item.unitPrice * item.quantity)}</strong>
                </li>)}
              </ul> : <EditOrderForm order={order} onSaved={showSavedOrder} onClose={() => setEditing(false)} />}
            </section>
          </div>

          <aside className="orderSideColumn">
            <section className="trackingCard orderSummaryCard"><p className="marketEyebrow">ORDER SUMMARY</p><h2>Delivery &amp; payment</h2>
              <dl><div><dt>Deliver to</dt><dd>{order.shippingName}</dd></div><div><dt>Address</dt><dd>{order.shippingAddress}<br />{order.shippingCity}</dd></div><div><dt>Payment</dt><dd>{paymentLabel(order.paymentMethod)}</dd></div><div><dt>Order date</dt><dd>{formatDate(order.createdAt)}</dd></div>{order.discount > 0 && <div><dt>Coupon {order.couponCode}</dt><dd>−{formatPrice(order.discount)}</dd></div>}</dl>
              <div className="trackingTotal"><span>Total</span><strong>{formatPrice(order.total)}</strong></div>
              <p className="trackingPaymentNote">{paymentNote(order)}</p>
            </section>
            {cancellable && !editing && <button ref={cancelTriggerRef} className="cancelOrderButton" type="button" onClick={() => { cancel.reset(); setCancelDialogOpen(true); }}>Cancel this order</button>}
            <Link className="backToMarket" href={embedded ? "/orders" : homeHref}>{isStaffView ? "← Return to order queue" : embedded ? "← Back to my orders" : "← Return to marketplace"}</Link>
          </aside>
        </div>
      </div>
      {cancelDialogOpen && <div className="cancelDialogBackdrop" onClick={(event) => { if (event.target === event.currentTarget) closeCancelDialog(); }}>
        <section ref={cancelDialogRef} className="cancelDialog" role="alertdialog" aria-modal="true" aria-labelledby="cancelDialogTitle" aria-describedby="cancelDialogDescription" aria-busy={cancel.isPending}>
          <div className="cancelDialogIcon" aria-hidden="true">!</div>
          <p className="marketEyebrow">ORDER CANCELLATION</p>
          <h2 id="cancelDialogTitle">Cancel this order?</h2>
          <p className="cancelDialogDescription" id="cancelDialogDescription">You’re about to cancel order <strong>#{order.id}</strong>. This action can’t be undone.</p>
          <div className="cancelDialogOrder"><span>Order total</span><strong>{formatPrice(order.total)}</strong></div>
          {cancel.isError && <p className="cancelDialogError" role="alert">{cancel.error.message}</p>}
          <div className="cancelDialogActions">
            <button ref={keepOrderButtonRef} className="keepOrderButton" type="button" onClick={closeCancelDialog} disabled={cancel.isPending}>Keep my order</button>
            <button className="confirmCancelButton" type="button" onClick={submitCancelOrder} disabled={cancel.isPending}>{cancel.isPending ? <><span className="cancelButtonSpinner" aria-hidden="true" />Cancelling…</> : "Yes, cancel order"}</button>
          </div>
          <p className="cancelDialogFootnote">You can close this window and continue tracking your order.</p>
        </section>
      </div>}
      {!embedded && <footer className="marketFooter"><Link className="marketBrand" href={homeHref}><span>Market</span>Hub</Link><p>Everyday finds, all in one place.</p></footer>}
    </main>
  );
}
