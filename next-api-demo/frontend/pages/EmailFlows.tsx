"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { useHydrated } from "@/frontend/hooks/useHydrated";

type EmailFlow = "verify" | "request-reset" | "complete-reset";

export default function EmailFlows({ mode, token = "" }: { mode: EmailFlow; token?: string }) {
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [actionUrl, setActionUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = useHydrated();
  const title = mode === "verify" ? "Verify your email" : mode === "request-reset" ? "Reset your password" : "Choose a new password";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setBusy(true);
    setMessage(null);
    setActionUrl("");
    try {
      if (mode === "verify" || mode === "request-reset") {
        const endpoint = mode === "verify" ? "/api/auth/verify-email/resend" : "/api/auth/password-reset";
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: formData.get("email") }),
        });
        const data = await response.json().catch(() => null) as { message?: string; verificationUrl?: string; resetUrl?: string } | null;
        if (!response.ok) throw new Error("Could not process this request. Try again shortly.");
        setMessage({ text: data?.message || "If the account needs this action, instructions will be sent.", isError: false });
        setActionUrl(data?.verificationUrl || data?.resetUrl || "");
        form.reset();
      } else {
        const password = String(formData.get("password") ?? "");
        const confirm = String(formData.get("confirmPassword") ?? "");
        if (password !== confirm) throw new Error("The new passwords do not match.");
        const response = await fetch("/api/auth/password-reset/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, password }),
        });
        const data = await response.json().catch(() => null) as { message?: string; error?: string } | null;
        if (!response.ok) throw new Error(data?.error || "Could not update your password.");
        setMessage({ text: data?.message || "Password updated. You can sign in now.", isError: false });
        form.reset();
      }
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not reach the server. Try again.", isError: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="emailActionPage">
      <section className="emailActionCard" aria-labelledby="email-action-heading">
        <Link className="accountBrand" href="/shop"><span>Market</span>Hub</Link>
        <p className="accountEyebrow">ACCOUNT SECURITY</p>
        <h1 id="email-action-heading">{title}</h1>
        <p className="emailActionIntro">
          {mode === "verify" ? "Enter the email you registered with and we’ll send a fresh verification link." : mode === "request-reset" ? "Enter the email linked to your account. We’ll send a secure link if the account exists." : "Use a new password with at least 8 characters. This one-time link expires after an hour."}
        </p>
        {mode === "complete-reset" && !token ? <p className="emailActionMessage error" role="alert">This reset link is missing. Request a new password reset link.</p> : (
          <form className="emailActionForm" method="post" onSubmit={submit}>
            {(mode === "verify" || mode === "request-reset") && <><label htmlFor="email-action-email">Email address</label><input id="email-action-email" name="email" type="email" autoComplete="email" maxLength={254} required /></>}
            {mode === "complete-reset" && <><label htmlFor="reset-password">New password</label><input id="reset-password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /><label htmlFor="reset-confirm-password">Confirm new password</label><input id="reset-confirm-password" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /></>}
            {message && <p className={`emailActionMessage${message.isError ? " error" : ""}`} role={message.isError ? "alert" : "status"}>{message.text}</p>}
            {actionUrl && <p className="emailActionDevLink">Local development link: <a href={actionUrl}>Open secure link</a></p>}
            <button className="accountPrimaryButton" type="submit" disabled={!ready || busy}>{busy ? "Please wait…" : mode === "verify" ? "Send verification email" : mode === "request-reset" ? "Send reset link" : "Update password"}</button>
          </form>
        )}
        <p className="emailActionBack"><Link href="/login">Back to sign in</Link></p>
      </section>
    </main>
  );
}
