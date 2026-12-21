"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "@/app/components/AuthContext";
import { formatDate } from "@/lib/date-format";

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

const emptyAddress: AddressDraft = { label: "Home", recipientName: "", streetAddress: "", city: "", phone: "" };
const formatPrice = (amount: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);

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
  const [user, setUser] = useState(initialUser);
  const [addresses, setAddresses] = useState(initialAddresses);
  const [orders] = useState(initialOrders);
  const [profileMessage, setProfileMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [addressMessage, setAddressMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [addressDraft, setAddressDraft] = useState<AddressDraft>(emptyAddress);
  const [deleteAddressId, setDeleteAddressId] = useState<number | null>(null);
  const dashboardHref = user.role === "admin" ? "/dashboard/admin" : user.role === "staff" ? "/dashboard/staff" : "/shop";
  const dashboardLabel = user.role === "admin" ? "Admin dashboard" : user.role === "staff" ? "Staff dashboard" : "Back to shop";

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("profile");
    setProfileMessage("");
    try {
      const response = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: user.name }),
      });
      const data = await response.json().catch(() => null) as { error?: string; user?: Pick<AccountUser, "id" | "name" | "email" | "role"> } | null;
      if (!response.ok || !data?.user) throw new Error(data?.error || "Could not save your profile.");
      setUser((current) => ({ ...current, ...data.user! }));
      setProfileMessage("Your name has been updated.");
    } catch (error) {
      setProfileMessage(error instanceof Error ? error.message : "Could not reach the server.");
    } finally {
      setBusy("");
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const newPassword = String(data.get("newPassword") ?? "");
    const confirmPassword = String(data.get("confirmPassword") ?? "");
    setPasswordMessage("");
    if (newPassword !== confirmPassword) {
      setPasswordMessage("The new passwords do not match.");
      return;
    }

    setBusy("password");
    try {
      const response = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: data.get("currentPassword"), newPassword }),
      });
      const result = await response.json().catch(() => null) as { error?: string; message?: string } | null;
      if (!response.ok) throw new Error(result?.error || "Could not update your password.");
      form.reset();
      setPasswordMessage(result?.message || "Password updated. Sign in again.");
      await logout("/login?password=updated");
    } catch (error) {
      setPasswordMessage(error instanceof Error ? error.message : "Could not reach the server.");
    } finally {
      setBusy("");
    }
  }

  async function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("address");
    setAddressMessage("");
    const editingId = addressDraft.id;
    const body = { ...addressDraft };
    delete (body as Partial<AddressDraft>).id;
    try {
      const response = await fetch(editingId ? `/api/account/addresses/${editingId}` : "/api/account/addresses", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => null) as { error?: string; address?: Address } | null;
      if (!response.ok || !result?.address) throw new Error(result?.error || "Could not save this address.");
      setAddresses((current) => {
        const next = editingId ? current.map((address) => address.id === editingId ? result.address! : address) : [...current, result.address!];
        const nowDefault = result.address!.isDefault;
        return next.map((address) => address.id !== result.address!.id && nowDefault ? { ...address, isDefault: false } : address);
      });
      setAddressDraft(emptyAddress);
      setAddressMessage(editingId ? "Address updated." : "Address saved.");
    } catch (error) {
      setAddressMessage(error instanceof Error ? error.message : "Could not reach the server.");
    } finally {
      setBusy("");
    }
  }

  async function makeDefault(addressId: number) {
    setBusy(`default-${addressId}`);
    setAddressMessage("");
    try {
      const response = await fetch(`/api/account/addresses/${addressId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDefault: true }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error || "Could not change the default address.");
      setAddresses((current) => current.map((address) => ({ ...address, isDefault: address.id === addressId })));
      setAddressMessage("Default delivery address updated.");
    } catch (error) {
      setAddressMessage(error instanceof Error ? error.message : "Could not reach the server.");
    } finally {
      setBusy("");
    }
  }

  async function removeAddress(addressId: number) {
    setBusy(`delete-${addressId}`);
    setAddressMessage("");
    try {
      const response = await fetch(`/api/account/addresses/${addressId}`, { method: "DELETE" });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error || "Could not remove this address.");
      setAddresses((current) => {
        const next = current.filter((address) => address.id !== addressId);
        if (!next.some((address) => address.isDefault) && next[0]) next[0] = { ...next[0], isDefault: true };
        return next;
      });
      if (addressDraft.id === addressId) setAddressDraft(emptyAddress);
      setDeleteAddressId(null);
      setAddressMessage("Saved address removed.");
    } catch (error) {
      setAddressMessage(error instanceof Error ? error.message : "Could not reach the server.");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className={`accountPage${embedded ? " embeddedAdminAccountPage" : ""}`}>
      {!embedded && <header className="accountHeader">
        <Link className="accountBrand" href={dashboardHref}><span>Market</span>Hub</Link>
        <nav aria-label="Account navigation">
          <Link href={dashboardHref}>{dashboardLabel}</Link>
          {user.role === "customer" && <Link href="/wishlist">Wishlist</Link>}
          <a href="#account-orders">Order history</a>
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
            <form className="accountForm" onSubmit={saveProfile}>
              <label htmlFor="account-name">Full name</label>
              <input id="account-name" autoComplete="name" minLength={2} maxLength={80} required value={user.name} onChange={(event) => setUser((current) => ({ ...current, name: event.target.value }))} />
              <label htmlFor="account-email">Email address</label>
              <input id="account-email" type="email" value={user.email} readOnly aria-describedby="account-email-hint" />
              <small id="account-email-hint">This email address is used to sign in.</small>
              {profileMessage && <p className="accountMessage" role="status">{profileMessage}</p>}
              <button className="accountPrimaryButton" type="submit" disabled={busy === "profile"}>{busy === "profile" ? "Saving…" : "Save name"}</button>
            </form>
          </section>

          <section className="accountPanel">
            <div className="accountPanelHeading"><span className="accountStep">02</span><div><h2>Change password</h2><p>Confirm your current password before choosing a new one.</p></div></div>
            <form className="accountForm" onSubmit={changePassword}>
              <label htmlFor="current-password">Current password</label><input id="current-password" name="currentPassword" type="password" autoComplete="current-password" maxLength={72} required />
              <label htmlFor="new-password">New password</label><input id="new-password" name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
              <label htmlFor="confirm-new-password">Confirm new password</label><input id="confirm-new-password" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
              {passwordMessage && <p className="accountMessage" role="status">{passwordMessage}</p>}
              <button className="accountSecondaryButton" type="submit" disabled={busy === "password"}>{busy === "password" ? "Updating…" : "Update password"}</button>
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
                    <div className="addressConfirm"><span>Remove this saved address?</span><button type="button" onClick={() => void removeAddress(address.id)} disabled={busy === `delete-${address.id}`}>Remove</button><button type="button" onClick={() => setDeleteAddressId(null)}>Keep it</button></div>
                  ) : (
                    <div className="savedAddressActions">
                      {!address.isDefault && <button type="button" onClick={() => void makeDefault(address.id)} disabled={busy === `default-${address.id}`}>Make default</button>}
                      <button type="button" onClick={() => setAddressDraft({ id: address.id, label: address.label, recipientName: address.recipientName, streetAddress: address.streetAddress, city: address.city, phone: address.phone ?? "" })}>Edit</button>
                      <button type="button" onClick={() => setDeleteAddressId(address.id)}>Remove</button>
                    </div>
                  )}
                </article>
              ))}
              {addresses.length === 0 && <p className="accountEmpty">No saved addresses yet. Add one below for faster checkout.</p>}
            </div>

            <form className="accountForm addressForm" onSubmit={saveAddress}>
              <h3>{addressDraft.id ? "Edit address" : "Add a delivery address"}</h3>
              <div className="addressFormGrid">
                <label>Address label<input required maxLength={40} placeholder="Home, office…" value={addressDraft.label} onChange={(event) => setAddressDraft((current) => ({ ...current, label: event.target.value }))} /></label>
                <label>Recipient name<input required minLength={2} maxLength={100} autoComplete="name" value={addressDraft.recipientName} onChange={(event) => setAddressDraft((current) => ({ ...current, recipientName: event.target.value }))} /></label>
                <label className="accountWideField">Street address<input required minLength={5} maxLength={240} autoComplete="street-address" value={addressDraft.streetAddress} onChange={(event) => setAddressDraft((current) => ({ ...current, streetAddress: event.target.value }))} /></label>
                <label>City<input required minLength={2} maxLength={100} autoComplete="address-level2" value={addressDraft.city} onChange={(event) => setAddressDraft((current) => ({ ...current, city: event.target.value }))} /></label>
                <label>Phone (optional)<input type="tel" maxLength={40} autoComplete="tel" value={addressDraft.phone ?? ""} onChange={(event) => setAddressDraft((current) => ({ ...current, phone: event.target.value }))} /></label>
              </div>
              {addressMessage && <p className="accountMessage" role="status">{addressMessage}</p>}
              <div className="accountAddressFormActions"><button className="accountPrimaryButton" type="submit" disabled={busy === "address"}>{busy === "address" ? "Saving…" : addressDraft.id ? "Save address" : "Add address"}</button>{addressDraft.id && <button className="accountCancelButton" type="button" onClick={() => setAddressDraft(emptyAddress)}>Cancel edit</button>}</div>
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
