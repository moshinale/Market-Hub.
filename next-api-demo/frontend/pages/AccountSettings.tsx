"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import { useHydrated } from "@/frontend/hooks/useHydrated";
import { apiRequest } from "@/frontend/data/api-client";
import { formatDate } from "@/shared/date-format";
import { formatPrice } from "@/shared/money";

type AccountUser = { id: number; name: string; email: string; role: string; emailVerified: boolean };
type Address = {
  id: number;
  label: string;
  recipientName: string;
  streetAddress: string;
  city: string;
  phone: string | null;
  isDefault: boolean;
  createdAt: string;
};
type AddressDraft = Omit<Address, "id" | "createdAt" | "isDefault"> & { id?: number };
type OrderSummary = { id: number; status: string; total: number; createdAt: string; trackingCode: string | null };

type Message = { text: string; isError: boolean } | null;

function FormMessage({ message }: { message: Message }) {
  return message && <p className={`accountMessage${message.isError ? " error" : ""}`} role={message.isError ? "alert" : "status"}>{message.text}</p>;
}
const success = (text: string): Message => ({ text, isError: false });
const failure = (text: string): Message => ({ text, isError: true });

const emptyAddress: AddressDraft = { label: "Home", recipientName: "", streetAddress: "", city: "", phone: "" };

export default function AccountSettings({
  initialUser,
  initialAddresses,
  initialOrders,
  embedded = false,
}: {
  initialUser: AccountUser;
  initialAddresses: Address[];
  initialOrders: OrderSummary[];
  embedded?: boolean;
}) {
  const { logout } = useAuth();
  const ready = useHydrated();
  const [user, setUser] = useState(initialUser);
  const [addresses, setAddresses] = useState(initialAddresses);
  const [orders] = useState(initialOrders);
  const [profileMessage, setProfileMessage] = useState<Message>(null);
  const [passwordMessage, setPasswordMessage] = useState<Message>(null);
  const [addressMessage, setAddressMessage] = useState<Message>(null);
  const [addressDraft, setAddressDraft] = useState<AddressDraft>(emptyAddress);
  const [deleteAddressId, setDeleteAddressId] = useState<number | null>(null);
  const dashboardHref = user.role === "admin" ? "/dashboard/admin" : user.role === "staff" ? "/dashboard/staff" : "/shop";
  const dashboardLabel = user.role === "admin" ? "Admin dashboard" : user.role === "staff" ? "Staff dashboard" : "Back to shop";

  const profile = useMutation({
    mutationFn: () => apiRequest<{ user: Pick<AccountUser, "id" | "name" | "email" | "role"> }>("/api/account", { method: "PATCH", body: { name: user.name } }),
    onMutate: () => setProfileMessage(null),
    onError: (error) => setProfileMessage(failure(error.message)),
    onSuccess: ({ user: saved }) => {
      setUser((current) => ({ ...current, ...saved }));
      setProfileMessage(success("Your name has been updated."));
    },
  });
  const password = useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) => apiRequest<{ message?: string }>("/api/account", { method: "PATCH", body }),
    onMutate: () => setPasswordMessage(null),
    onError: (error) => setPasswordMessage(failure(error.message)),
    onSuccess: ({ message }) => setPasswordMessage(success(message || "Password updated. Sign in again.")),
  });

  const saveAddress = useMutation({
    mutationFn: ({ id, ...body }: AddressDraft) => apiRequest<{ address: Address }>(id ? `/api/account/addresses/${id}` : "/api/account/addresses", { method: id ? "PATCH" : "POST", body }),
    onMutate: () => setAddressMessage(null),
    onError: (error) => setAddressMessage(failure(error.message)),
    onSuccess: ({ address: saved }, { id }) => {
      setAddresses((current) => {
        const next = id ? current.map((address) => address.id === id ? saved : address) : [...current, saved];
        return next.map((address) => address.id !== saved.id && saved.isDefault ? { ...address, isDefault: false } : address);
      });
      setAddressDraft(emptyAddress);
      setAddressMessage(success(id ? "Address updated." : "Address saved."));
    },
  });
  const makeDefault = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/account/addresses/${id}`, { method: "PATCH", body: { isDefault: true } }),
    onMutate: () => setAddressMessage(null),
    onError: (error) => setAddressMessage(failure(error.message)),
    onSuccess: (_result, id) => {
      setAddresses((current) => current.map((address) => ({ ...address, isDefault: address.id === id })));
      setAddressMessage(success("Default delivery address updated."));
    },
  });
  const removeAddress = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/account/addresses/${id}`, { method: "DELETE" }),
    onMutate: () => setAddressMessage(null),
    onError: (error) => setAddressMessage(failure(error.message)),
    onSuccess: (_result, id) => {
      setAddresses((current) => {
        const next = current.filter((address) => address.id !== id);
        if (!next.some((address) => address.isDefault) && next[0]) next[0] = { ...next[0], isDefault: true };
        return next;
      });
      if (addressDraft.id === id) setAddressDraft(emptyAddress);
      setDeleteAddressId(null);
      setAddressMessage(success("Saved address removed."));
    },
  });

  function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const newPassword = String(data.get("newPassword") ?? "");
    const confirmPassword = String(data.get("confirmPassword") ?? "");
    setPasswordMessage(null);
    if (newPassword !== confirmPassword) {
      setPasswordMessage(failure("The new passwords do not match."));
      return;
    }

    password.mutate({ currentPassword: String(data.get("currentPassword") ?? ""), newPassword }, {
      onSuccess: () => {
        form.reset();
        void logout("/login?password=updated");
      },
    });
  }

  return (
    <main className={`accountPage${embedded ? " embeddedAdminAccountPage" : ""}`}>
      {!embedded && <header className="accountHeader">
        <Link className="accountBrand" href={dashboardHref}><span>Market</span>Hub</Link>
        <nav aria-label="Account navigation">
          <Link href={dashboardHref}>{dashboardLabel}</Link>
          {user.role === "customer" && <Link href="/wishlist">Wishlist</Link>}
          <a href="#account-orders">Order history</a>
          <button type="button" onClick={() => void logout(user.role === "customer" ? "/shop" : "/login")}>Sign out</button>
        </nav>
      </header>}

      <div className="accountContainer">
        <section className="accountIntro">
          <div><p className="accountEyebrow">YOUR MARKETPLACE PROFILE</p><h1>Account settings</h1><p>Manage your profile, delivery addresses, password, and recent purchases.</p></div>
          <div className="accountIdentity">
            <span className="accountEmailBadge">{user.email}</span>
            <span className={`accountVerificationBadge ${user.emailVerified ? "isVerified" : ""}`}>
              {user.emailVerified ? "Email verified" : "Email not verified"}
            </span>
          </div>
        </section>

        <div className="accountGrid">
          <section className="accountPanel">
            <div className="accountPanelHeading"><span className="accountStep">01</span><div><h2>Personal details</h2><p>Your name appears on orders and delivery labels.</p></div></div>
            <form className="accountForm" onSubmit={(event) => { event.preventDefault(); profile.mutate(); }}>
              <label htmlFor="account-name">Full name</label>
              <input id="account-name" autoComplete="name" minLength={2} maxLength={80} required value={user.name} onChange={(event) => setUser((current) => ({ ...current, name: event.target.value }))} />
              <label htmlFor="account-email">Email address</label>
              <input id="account-email" type="email" value={user.email} readOnly aria-describedby="account-email-hint" />
              <small id="account-email-hint">This email address is used to sign in.</small>
              <FormMessage message={profileMessage} />
              <button className="accountPrimaryButton" type="submit" disabled={profile.isPending}>{profile.isPending ? "Saving…" : "Save name"}</button>
            </form>
          </section>

          <section className="accountPanel">
            <div className="accountPanelHeading"><span className="accountStep">02</span><div><h2>Change password</h2><p>Confirm your current password before choosing a new one.</p></div></div>
            <form className="accountForm" method="post" onSubmit={changePassword}>
              <label htmlFor="current-password">Current password</label><input id="current-password" name="currentPassword" type="password" autoComplete="current-password" maxLength={72} required />
              <label htmlFor="new-password">New password</label><input id="new-password" name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
              <label htmlFor="confirm-new-password">Confirm new password</label><input id="confirm-new-password" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
              <FormMessage message={passwordMessage} />
              <button className="accountSecondaryButton" type="submit" disabled={!ready || password.isPending}>{password.isPending ? "Updating…" : "Update password"}</button>
            </form>
          </section>

          <section className="accountPanel accountAddressesPanel">
            <div className="accountPanelHeading"><span className="accountStep">03</span><div><h2>Saved delivery addresses</h2><p>Choose a default address or save more than one delivery location.</p></div></div>
            <div className="savedAddressGrid">
              {addresses.map((address) => (
                <article className={`savedAddressCard ${address.isDefault ? "defaultAddress" : ""}`} key={address.id}>
                  <div className="savedAddressTop"><span>{address.label}</span>{address.isDefault && <b>Default</b>}</div>
                  <strong>{address.recipientName}</strong><p>{address.streetAddress}<br />{address.city}</p>
                  {address.phone && <small>{address.phone}</small>}
                  {deleteAddressId === address.id ? (
                    <div className="addressConfirm"><span>Remove this saved address?</span><button type="button" onClick={() => removeAddress.mutate(address.id)} disabled={removeAddress.isPending}>Remove</button><button type="button" onClick={() => setDeleteAddressId(null)}>Keep it</button></div>
                  ) : (
                    <div className="savedAddressActions">
                      {!address.isDefault && <button type="button" onClick={() => makeDefault.mutate(address.id)} disabled={makeDefault.isPending}>Make default</button>}
                      <button type="button" onClick={() => setAddressDraft({ id: address.id, label: address.label, recipientName: address.recipientName, streetAddress: address.streetAddress, city: address.city, phone: address.phone ?? "" })}>Edit</button>
                      <button type="button" onClick={() => setDeleteAddressId(address.id)}>Remove</button>
                    </div>
                  )}
                </article>
              ))}
              {addresses.length === 0 && <p className="accountEmpty">No saved addresses yet. Add one below for faster checkout.</p>}
            </div>

            <form className="accountForm addressForm" onSubmit={(event) => { event.preventDefault(); saveAddress.mutate(addressDraft); }}>
              <h3>{addressDraft.id ? "Edit address" : "Add a delivery address"}</h3>
              <div className="addressFormGrid">
                <label>Address label<input required maxLength={40} placeholder="Home, office…" value={addressDraft.label} onChange={(event) => setAddressDraft((current) => ({ ...current, label: event.target.value }))} /></label>
                <label>Recipient name<input required minLength={2} maxLength={100} autoComplete="name" value={addressDraft.recipientName} onChange={(event) => setAddressDraft((current) => ({ ...current, recipientName: event.target.value }))} /></label>
                <label className="accountWideField">Street address<input required minLength={5} maxLength={240} autoComplete="street-address" value={addressDraft.streetAddress} onChange={(event) => setAddressDraft((current) => ({ ...current, streetAddress: event.target.value }))} /></label>
                <label>City<input required minLength={2} maxLength={100} autoComplete="address-level2" value={addressDraft.city} onChange={(event) => setAddressDraft((current) => ({ ...current, city: event.target.value }))} /></label>
                <label>Phone (optional)<input type="tel" maxLength={40} autoComplete="tel" value={addressDraft.phone ?? ""} onChange={(event) => setAddressDraft((current) => ({ ...current, phone: event.target.value }))} /></label>
              </div>
              <FormMessage message={addressMessage} />
              <div className="accountAddressFormActions"><button className="accountPrimaryButton" type="submit" disabled={saveAddress.isPending}>{saveAddress.isPending ? "Saving…" : addressDraft.id ? "Save address" : "Add address"}</button>{addressDraft.id && <button className="accountCancelButton" type="button" onClick={() => setAddressDraft(emptyAddress)}>Cancel edit</button>}</div>
            </form>
          </section>

          <section className="accountPanel accountOrdersPanel" id="account-orders">
            <div className="accountPanelHeading"><span className="accountStep">04</span><div><h2>Order history</h2><p>Your most recent purchases and tracking links.</p></div><Link href={dashboardHref}>{dashboardLabel}</Link></div>
            {orders.length === 0 ? <p className="accountEmpty">You have not placed an order yet.</p> : (
              <div className="accountOrderList">
                {orders.map((order) => (
                  <article className="accountOrderRow" key={order.id}>
                    <div><strong>Order #{order.id}</strong><span>{formatDate(order.createdAt)}{order.trackingCode ? ` · ${order.trackingCode}` : ""}</span></div>
                    <span className={`accountOrderStatus status-${order.status.toLowerCase().replace(/[^a-z0-9-]/g, "")}`}>{order.status.replaceAll("_", " ")}</span>
                    <strong>{formatPrice(order.total)}</strong>
                    <Link href={`/orders/${order.id}`}>Track order <span aria-hidden="true">→</span></Link>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
