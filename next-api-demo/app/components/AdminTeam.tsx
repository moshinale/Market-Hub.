"use client";

import { useState } from "react";
import type { FormEvent } from "react";

type TeamRole = "admin" | "staff";
type TeamMember = { id: number; name: string; email: string; role: string; createdAt: string; emailVerified: boolean };

export default function AdminTeam({ currentUserId, initialMembers }: { currentUserId: number; initialMembers: TeamMember[] }) {
  const [members, setMembers] = useState(initialMembers);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRole>("staff");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [setupUrl, setSetupUrl] = useState("");
  const [changingId, setChangingId] = useState<number | null>(null);

  async function refreshMembers() {
    setRefreshing(true);
    try {
      const response = await fetch("/api/admin/users", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Team accounts could not be refreshed.");
      setMembers(data.members as TeamMember[]);
      setMessage("Team list refreshed.");
      setMessageIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Team accounts could not be refreshed.");
      setMessageIsError(true);
    } finally {
      setRefreshing(false);
    }
  }

  async function changeRole(member: TeamMember, nextRole: TeamRole | "customer") {
    const question = nextRole === "customer"
      ? `Remove team access for ${member.name}? Their account stays as a customer account.`
      : `Change ${member.name} to ${nextRole === "admin" ? "administrator" : "staff"}?`;
    if (!window.confirm(`${question} They will be signed out.`)) return;
    setChangingId(member.id);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/users/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The role could not be changed.");
      setMembers((current) => nextRole === "customer"
        ? current.filter((item) => item.id !== member.id)
        : current.map((item) => item.id === member.id ? { ...item, role: nextRole } : item));
      setMessage(nextRole === "customer" ? `${member.name} no longer has team access.` : `${member.name} is now ${nextRole === "admin" ? "an administrator" : "staff"}.`);
      setMessageIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The role could not be changed.");
      setMessageIsError(true);
    } finally {
      setChangingId(null);
    }
  }

  async function inviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setMessageIsError(false);
    setSetupUrl("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, role }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The team account could not be created.");

      setMembers((current) => [data.member as TeamMember, ...current.filter((member) => member.id !== data.member.id)]);
      setName("");
      setEmail("");
      setSetupUrl(typeof data.setupUrl === "string" ? data.setupUrl : "");
      setMessage(data.emailSent
        ? `The secure setup email was sent to ${data.member.email}. They choose their password and verify their email before signing in.`
        : data.setupUrl
          ? "The account is ready. Open the development setup link below; it expires in one hour."
          : `The account is created, but the setup email was not delivered. ${data.member.email} can request a new link from Forgot password after email delivery is working.`);
      setMessageIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The team account could not be created.");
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
            <h1>Team accounts</h1>
            <p>Staff can process customer orders. Administrators can also manage products, stock, and this team.</p>
          </div>
          <div className="adminProductSummary"><strong>{members.length}</strong><span>team accounts</span></div>
        </section>

        {message && <p className={`adminProductsMessage ${messageIsError ? "isError" : "isSuccess"}`} role={messageIsError ? "alert" : "status"}>{message}</p>}
        {setupUrl && <p className="adminTeamSetupLink"><strong>Development setup link:</strong> <a href={setupUrl} target="_blank" rel="noopener noreferrer">Open one-time password setup</a></p>}

        <section className="adminProductEditor">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">INVITE A TEAM MEMBER</p><h2>Create team account</h2></div>
          </div>
          <p className="adminTeamSecurityNote">This admin-only form creates an unverified account and sends a one-time setup link. The invitee chooses their own password and verifies their email before they can sign in. Existing accounts are never promoted by this form.</p>
          <form className="adminProductForm adminTeamForm" onSubmit={(event) => void inviteMember(event)}>
            <label htmlFor="new-admin-name">Full name<input id="new-admin-name" autoComplete="name" minLength={2} maxLength={80} required value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label htmlFor="new-admin-email">Email address<input id="new-admin-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label htmlFor="new-member-role">Role<select id="new-member-role" value={role} onChange={(event) => setRole(event.target.value as TeamRole)}><option value="staff">Staff</option><option value="admin">Administrator</option></select></label>
            <div className="adminProductFormActions"><button type="submit" disabled={busy}>{busy ? "Creating secure invite…" : role === "admin" ? "Create administrator" : "Create staff account"}</button></div>
          </form>
        </section>

        <section className="adminProductCatalog adminTeamCatalog">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">TEAM ACCESS</p><h2>Current team <span>{members.length}</span></h2></div>
            <button className="adminSubtleButton" type="button" onClick={() => void refreshMembers()} disabled={refreshing}>{refreshing ? "Refreshing…" : "Refresh list"}</button>
          </div>
          {members.length === 0 ? <p className="adminProductEmpty">No team accounts were found.</p> : (
            <div className="adminTeamAccounts">
              {members.map((member) => (
                <article className="adminTeamAccountCard" key={member.id}>
                  <span className="adminTeamAvatar" aria-hidden="true">{member.name.trim().slice(0, 1).toUpperCase() || "?"}</span>
                  <div className="adminTeamIdentity"><strong>{member.name}</strong><span>{member.email}</span><small>{member.role === "admin" ? "Administrator" : "Staff"} · Added {member.createdAt}</small></div>
                  <span className={`adminStatusBadge ${member.emailVerified ? "active" : "archived"}`}>{member.emailVerified ? "Verified" : "Setup pending"}</span>
                  {member.id === currentUserId ? <small className="adminTeamYou">You</small> : (
                    <div className="adminProductActions">
                      <button type="button" disabled={changingId === member.id} onClick={() => void changeRole(member, member.role === "admin" ? "staff" : "admin")}>{member.role === "admin" ? "Make staff" : "Make administrator"}</button>
                      <button className="archive" type="button" disabled={changingId === member.id} onClick={() => void changeRole(member, "customer")}>Remove access</button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
