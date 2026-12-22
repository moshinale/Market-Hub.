"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { FormEvent } from "react";
import type { Notice } from "@/frontend/components/ProductForm";
import { apiRequest } from "@/frontend/data/api-client";
import { teamQuery } from "@/frontend/data/queries";
import type { TeamMember } from "@/backend/services/team";

type TeamRole = "admin" | "staff";
const noMembers: TeamMember[] = [];

export default function AdminTeam({ currentUserId }: { currentUserId: number }) {
  const queryClient = useQueryClient();
  const { data: members = noMembers, isFetching, refetch } = useQuery(teamQuery);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRole>("staff");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [setupUrl, setSetupUrl] = useState("");
  const showError = (error: Error) => setNotice({ text: error.message, isError: true });

  async function refreshMembers() {
    const { error } = await refetch();
    if (error) showError(error);
    else setNotice({ text: "Team list refreshed.", isError: false });
  }

  const roleChange = useMutation({
    mutationFn: ({ member, nextRole }: { member: TeamMember; nextRole: TeamRole | "customer" }) =>
      apiRequest(`/api/admin/users/${member.id}`, { method: "PATCH", body: { role: nextRole } }),
    onMutate: () => setNotice(null),
    onError: showError,
    onSuccess: async (_result, { member, nextRole }) => {
      await queryClient.invalidateQueries(teamQuery);
      setNotice({ text: nextRole === "customer" ? `${member.name} no longer has team access.` : `${member.name} is now ${nextRole === "admin" ? "an administrator" : "staff"}.`, isError: false });
    },
  });
  const isChanging = (member: TeamMember) => roleChange.isPending && roleChange.variables.member.id === member.id;

  const invite = useMutation({
    mutationFn: () => apiRequest<{ member: TeamMember; emailSent: boolean; setupUrl?: string }>("/api/admin/users", { method: "POST", body: { name, email, role } }),
    onMutate: () => { setNotice(null); setSetupUrl(""); },
    onError: showError,
    onSuccess: async ({ member, emailSent, setupUrl: link }) => {
      await queryClient.invalidateQueries(teamQuery);
      setName("");
      setEmail("");
      setSetupUrl(link ?? "");
      setNotice({
        text: emailSent
          ? `The secure setup email was sent to ${member.email}. They choose their password and verify their email before signing in.`
          : link
            ? "The account is ready. Open the development setup link below; it expires in one hour."
            : `The account is created, but the setup email was not delivered. ${member.email} can request a new link from Forgot password after email delivery is working.`,
        isError: false,
      });
    },
  });

  function changeRole(member: TeamMember, nextRole: TeamRole | "customer") {
    const question = nextRole === "customer"
      ? `Remove team access for ${member.name}? Their account stays as a customer account.`
      : `Change ${member.name} to ${nextRole === "admin" ? "administrator" : "staff"}?`;
    if (window.confirm(`${question} They will be signed out.`)) roleChange.mutate({ member, nextRole });
  }

  function inviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    invite.mutate();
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

        {notice && <p className={`adminProductsMessage ${notice.isError ? "isError" : "isSuccess"}`} role={notice.isError ? "alert" : "status"}>{notice.text}</p>}
        {setupUrl && <p className="adminTeamSetupLink"><strong>Development setup link:</strong> <a href={setupUrl} target="_blank" rel="noopener noreferrer">Open one-time password setup</a></p>}

        <section className="adminProductEditor">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">INVITE A TEAM MEMBER</p><h2>Create team account</h2></div>
          </div>
          <p className="adminTeamSecurityNote">This admin-only form creates an unverified account and sends a one-time setup link. The invitee chooses their own password and verifies their email before they can sign in. Existing accounts are never promoted by this form.</p>
          <form className="adminProductForm adminTeamForm" onSubmit={inviteMember}>
            <label htmlFor="new-admin-name">Full name<input id="new-admin-name" autoComplete="name" minLength={2} maxLength={80} required value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label htmlFor="new-admin-email">Email address<input id="new-admin-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label htmlFor="new-member-role">Role<select id="new-member-role" value={role} onChange={(event) => setRole(event.target.value as TeamRole)}><option value="staff">Staff</option><option value="admin">Administrator</option></select></label>
            <div className="adminProductFormActions"><button type="submit" disabled={invite.isPending}>{invite.isPending ? "Creating secure invite…" : role === "admin" ? "Create administrator" : "Create staff account"}</button></div>
          </form>
        </section>

        <section className="adminProductCatalog adminTeamCatalog">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">TEAM ACCESS</p><h2>Current team <span>{members.length}</span></h2></div>
            <button className="adminSubtleButton" type="button" onClick={() => void refreshMembers()} disabled={isFetching}>{isFetching ? "Refreshing…" : "Refresh list"}</button>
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
                      <button type="button" disabled={isChanging(member)} onClick={() => changeRole(member, member.role === "admin" ? "staff" : "admin")}>{member.role === "admin" ? "Make staff" : "Make administrator"}</button>
                      <button className="archive" type="button" disabled={isChanging(member)} onClick={() => changeRole(member, "customer")}>Remove access</button>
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
