"use client";

import { useState } from "react";
import type { FormEvent } from "react";

type AdminAccount = { id: number; name: string; email: string; createdAt: string; emailVerified: boolean };

export default function AdminTeam({ initialAdmins }: { initialAdmins: AdminAccount[] }) {
  const [admins, setAdmins] = useState(initialAdmins);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [setupUrl, setSetupUrl] = useState("");

  async function refreshAdmins() {
    setRefreshing(true);
    try {
      const response = await fetch("/api/admin/users", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Administrator accounts could not be refreshed.");
      setAdmins(data.admins as AdminAccount[]);
      setMessage("Administrator list refreshed.");
      setMessageIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Administrator accounts could not be refreshed.");
      setMessageIsError(true);
    } finally {
      setRefreshing(false);
    }
  }

  async function createAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setMessageIsError(false);
    setSetupUrl("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The administrator account could not be created.");

      setAdmins((current) => [data.admin as AdminAccount, ...current.filter((admin) => admin.id !== data.admin.id)]);
      setName("");
      setEmail("");
      setSetupUrl(typeof data.setupUrl === "string" ? data.setupUrl : "");
      setMessage(data.emailSent
        ? `The secure setup email was sent to ${data.admin.email}. They choose their password and verify their email before signing in.`
        : data.setupUrl
          ? "The account is ready. Open the development setup link below; it expires in one hour."
          : `The account is created, but the setup email was not delivered. ${data.admin.email} can request a new link from Forgot password after email delivery is working.`);
      setMessageIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The administrator account could not be created.");
      setMessageIsError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="adminProductsPage">
      <div className="adminProductsContainer">
        <section className="adminProductsIntro">
          <div>
            <p className="adminProductsEyebrow">ACCESS MANAGEMENT</p>
            <h1>Administrator accounts</h1>
            <p>Invite trusted people to manage products, stock, and orders.</p>
          </div>
          <div className="adminProductSummary"><strong>{admins.length}</strong><span>administrator accounts</span></div>
        </section>

        {message && <p className={`adminProductsMessage ${messageIsError ? "isError" : "isSuccess"}`} role={messageIsError ? "alert" : "status"}>{message}</p>}
        {setupUrl && <p className="adminTeamSetupLink"><strong>Development setup link:</strong> <a href={setupUrl} target="_blank" rel="noopener noreferrer">Open one-time password setup</a></p>}

        <section className="adminProductEditor">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">INVITE A TEAM MEMBER</p><h2>Create administrator</h2></div>
          </div>
          <p className="adminTeamSecurityNote">This admin-only form creates an unverified account and sends a one-time setup link. The invitee chooses their own password and verifies their email before they can sign in. Existing accounts are never promoted by this form.</p>
          <form className="adminProductForm adminTeamForm" onSubmit={(event) => void createAdmin(event)}>
            <label htmlFor="new-admin-name">Full name<input id="new-admin-name" autoComplete="name" minLength={2} maxLength={80} required value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label htmlFor="new-admin-email">Email address<input id="new-admin-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <div className="adminProductFormActions"><button type="submit" disabled={busy}>{busy ? "Creating secure invite…" : "Create administrator"}</button></div>
          </form>
        </section>

        <section className="adminProductCatalog adminTeamCatalog">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">TEAM ACCESS</p><h2>Current administrators <span>{admins.length}</span></h2></div>
            <button className="adminSubtleButton" type="button" onClick={() => void refreshAdmins()} disabled={refreshing}>{refreshing ? "Refreshing…" : "Refresh list"}</button>
          </div>
          {admins.length === 0 ? <p className="adminProductEmpty">No administrator accounts were found.</p> : (
            <div className="adminTeamAccounts">
              {admins.map((admin) => (
                <article className="adminTeamAccountCard" key={admin.id}>
                  <span className="adminTeamAvatar" aria-hidden="true">{admin.name.trim().slice(0, 1).toUpperCase() || "A"}</span>
                  <div className="adminTeamIdentity"><strong>{admin.name}</strong><span>{admin.email}</span><small>Added {admin.createdAt}</small></div>
                  <span className={`adminStatusBadge ${admin.emailVerified ? "active" : "archived"}`}>{admin.emailVerified ? "Verified" : "Setup pending"}</span>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
