"use client";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import { useAppForm, useFormProps } from "@/frontend/components/form";
import QueryNotice from "@/frontend/components/QueryNotice";
import { apiRequest } from "@/frontend/data/api-client";
import { accountQuery, addressesQuery } from "@/frontend/data/queries";
import { useHydrated } from "@/frontend/hooks/useHydrated";
import { getFieldErrors } from "@/frontend/utils/form-errors";
import { passwordChangeFormSchema, profileSchema } from "@/shared/account-input";
import { addressSchema } from "@/shared/address-input";
import { formatDate } from "@/shared/date-format";
import { formatPrice } from "@/shared/money";
import type { AccountDetails } from "@/shared/types/api";
import type { SavedAddress } from "@/shared/types/store";

type Message = { text: string; isError: boolean } | null;

function FormMessage({ message }: { message: Message }) {
  return message && <p className={`accountMessage${message.isError ? " error" : ""}`} role={message.isError ? "alert" : "status"}>{message.text}</p>;
}
const success = (text: string): Message => ({ text, isError: false });
const failure = (text: string): Message => ({ text, isError: true });
const noAddresses: SavedAddress[] = [];

// The answer from the server, shown under the form that was saved.
const getResult = ({ error, isSuccess }: { error: Error | null; isSuccess: boolean }, text: string) => error ? failure(error.message) : isSuccess ? success(text) : null;

function ProfileForm({ user }: { user: AccountDetails["user"] }) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (body: { name: string }) => apiRequest<{ user: { name: string } }>("/api/account", { method: "PATCH", body }),
    // The name on this page comes from the cache, so load it again.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountQuery(user.id).queryKey }),
  });
  const form = useAppForm({
    defaultValues: { name: user.name },
    // Check on submit first, then again on every change, so nobody sees errors while still typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(profileSchema, value) },
    onSubmit: async ({ value, formApi }) => {
      const saved = await save.mutateAsync(value).catch(() => null);
      if (saved) formApi.setFieldValue("name", saved.user.name);
    },
  });
  const formProps = useFormProps(form);

  return (
    <form className="accountForm" {...formProps}>
      <form.AppField name="name">{(field) => <field.TextField label="Full name" autoComplete="name" maxLength={80} />}</form.AppField>
      <label htmlFor="account-email">Email address</label>
      <input id="account-email" type="email" value={user.email} readOnly aria-describedby="account-email-hint" />
      <small id="account-email-hint">This email address is used to sign in.</small>
      <FormMessage message={getResult(save, "Your name has been updated.")} />
      <button className="accountPrimaryButton" type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save name"}</button>
    </form>
  );
}

function PasswordForm({ email }: { email: string }) {
  const { logout, keepSignedIn } = useAuth();
  const ready = useHydrated();
  const change = useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) => apiRequest("/api/account", { method: "PATCH", body }),
  });
  const form = useAppForm({
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(passwordChangeFormSchema, value) },
    onSubmit: async ({ value: { currentPassword, newPassword }, formApi }) => {
      const changed = await change.mutateAsync({ currentPassword, newPassword }).catch(() => null);
      if (!changed) return;
      formApi.reset();
      // The server signed out every old session. Sign this device in again with the new password, so the customer stays here.
      if (!(await keepSignedIn(email, newPassword))) await logout("/login?password=updated");
    },
  });
  const formProps = useFormProps(form);

  return (
    <form className="accountForm" {...formProps}>
      <form.AppField name="currentPassword">{(field) => <field.TextField label="Current password" type="password" autoComplete="current-password" maxLength={72} />}</form.AppField>
      <form.AppField name="newPassword">{(field) => <field.TextField label="New password" type="password" autoComplete="new-password" maxLength={72} />}</form.AppField>
      <form.AppField name="confirmPassword">{(field) => <field.TextField label="Confirm new password" type="password" autoComplete="new-password" maxLength={72} />}</form.AppField>
      <FormMessage message={getResult(change, "Password successfully changed.")} />
      <button className="accountSecondaryButton" type="submit" disabled={!ready || change.isPending}>{change.isPending ? "Updating…" : "Update password"}</button>
    </form>
  );
}

type AddressValues = { label: string; recipientName: string; streetAddress: string; city: string; phone: string };
type AddressFormProps = { address: SavedAddress | null; message: Message; isSaving: boolean; onSave: (values: AddressValues) => Promise<unknown>; onCancel: () => void };

// Adds a new address, or edits the one it is given.
function AddressForm({ address, message, isSaving, onSave, onCancel }: AddressFormProps) {
  const form = useAppForm({
    defaultValues: {
      label: address?.label ?? "Home",
      recipientName: address?.recipientName ?? "",
      streetAddress: address?.streetAddress ?? "",
      city: address?.city ?? "",
      phone: address?.phone ?? "",
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(addressSchema, value) },
    onSubmit: async ({ value, formApi }) => {
      if (await onSave(value)) formApi.reset();
    },
  });
  const formProps = useFormProps(form);

  return (
    <form className="accountForm addressForm" {...formProps}>
      <h3>{address ? "Edit address" : "Add a delivery address"}</h3>
      <div className="addressFormGrid">
        <form.AppField name="label">{(field) => <field.TextField label="Address label" maxLength={40} placeholder="Home, office…" />}</form.AppField>
        <form.AppField name="recipientName">{(field) => <field.TextField label="Recipient name" maxLength={100} autoComplete="name" />}</form.AppField>
        <form.AppField name="streetAddress">{(field) => <field.TextField className="accountWideField" label="Street address" maxLength={240} autoComplete="street-address" />}</form.AppField>
        <form.AppField name="city">{(field) => <field.TextField label="City" maxLength={100} autoComplete="address-level2" />}</form.AppField>
        <form.AppField name="phone">{(field) => <field.TextField label="Phone (optional)" type="tel" maxLength={40} autoComplete="tel" />}</form.AppField>
      </div>
      <FormMessage message={message} />
      <div className="accountAddressFormActions"><button className="accountPrimaryButton" type="submit" disabled={isSaving}>{isSaving ? "Saving…" : address ? "Save address" : "Add address"}</button>{address && <button className="accountCancelButton" type="button" onClick={onCancel}>Cancel edit</button>}</div>
    </form>
  );
}

// The profile, orders and addresses come from the API through TanStack Query.
export default function AccountSettings({ userId, embedded = false }: { userId: number; embedded?: boolean }) {
  const { logout } = useAuth();
  const queryClient = useQueryClient();
  const account = useQuery(accountQuery(userId));
  const { data: addresses = noAddresses } = useQuery(addressesQuery(userId));
  const [editing, setEditing] = useState<SavedAddress | null>(null);
  const [addressMessage, setAddressMessage] = useState<Message>(null);
  const [deleteAddressId, setDeleteAddressId] = useState<number | null>(null);
  // After any change, load the list again so it matches the database (including which address is the default).
  const reloadAddresses = () => queryClient.invalidateQueries({ queryKey: addressesQuery(userId).queryKey });

  const saveAddress = useMutation({
    mutationFn: ({ id, ...body }: AddressValues & { id?: number }) => apiRequest<{ address: SavedAddress }>(id ? `/api/account/addresses/${id}` : "/api/account/addresses", { method: id ? "PATCH" : "POST", body }),
    onMutate: () => setAddressMessage(null),
    onError: (error) => setAddressMessage(failure(error.message)),
    onSuccess: async (_saved, { id }) => {
      await reloadAddresses();
      setEditing(null);
      setAddressMessage(success(id ? "Address updated." : "Address saved."));
    },
  });
  const makeDefault = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/account/addresses/${id}`, { method: "PATCH", body: { isDefault: true } }),
    onMutate: () => setAddressMessage(null),
    onError: (error) => setAddressMessage(failure(error.message)),
    onSuccess: async () => {
      await reloadAddresses();
      setAddressMessage(success("Default delivery address updated."));
    },
  });
  const removeAddress = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/account/addresses/${id}`, { method: "DELETE" }),
    onMutate: () => setAddressMessage(null),
    onError: (error) => setAddressMessage(failure(error.message)),
    onSuccess: async (_result, id) => {
      await reloadAddresses();
      if (editing?.id === id) setEditing(null);
      setDeleteAddressId(null);
      setAddressMessage(success("Saved address removed."));
    },
  });

  if (!account.data) return <QueryNotice error={account.error} onRetry={() => void account.refetch()} />;
  const { user, orders } = account.data;
  const dashboardHref = user.role === "admin" ? "/dashboard/admin" : user.role === "staff" ? "/dashboard/staff" : "/shop";
  const dashboardLabel = user.role === "admin" ? "Admin dashboard" : user.role === "staff" ? "Staff dashboard" : "Back to shop";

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
          <section className="accountPanel" id="account-details">
            <div className="accountPanelHeading"><span className="accountStep">01</span><div><h2>Personal details</h2><p>Your name appears on orders and delivery labels.</p></div></div>
            <ProfileForm user={user} />
          </section>

          <section className="accountPanel" id="account-password">
            <div className="accountPanelHeading"><span className="accountStep">02</span><div><h2>Change password</h2><p>Confirm your current password before choosing a new one.</p></div></div>
            <PasswordForm email={user.email} />
          </section>

          <section className="accountPanel accountAddressesPanel" id="account-addresses">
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
                      <button type="button" onClick={() => setEditing(address)}>Edit</button>
                      <button type="button" onClick={() => setDeleteAddressId(address.id)}>Remove</button>
                    </div>
                  )}
                </article>
              ))}
              {addresses.length === 0 && <p className="accountEmpty">No saved addresses yet. Add one below for faster checkout.</p>}
            </div>

            {/* A new key starts a clean form when another address is chosen. */}
            <AddressForm key={editing?.id ?? "new"} address={editing} message={addressMessage} isSaving={saveAddress.isPending}
              onSave={(values) => saveAddress.mutateAsync({ id: editing?.id, ...values }).catch(() => null)} onCancel={() => setEditing(null)} />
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
