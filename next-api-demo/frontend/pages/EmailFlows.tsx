"use client";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useAppForm, useFormProps } from "@/frontend/components/form";
import { apiRequest } from "@/frontend/data/api-client";
import { useHydrated } from "@/frontend/hooks/useHydrated";
import { getFieldErrors } from "@/frontend/utils/form-errors";
import { emailSchema, resetFormSchema } from "@/shared/account-input";

const flows = {
  verify: { url: "/api/auth/verify-email/resend", title: "Verify your email", button: "Send verification email", intro: "Enter the email you registered with and we’ll send a fresh verification link." },
  "request-reset": { url: "/api/auth/password-reset", title: "Reset your password", button: "Send reset link", intro: "Enter the email linked to your account. We’ll send a secure link if the account exists." },
  "complete-reset": { url: "/api/auth/password-reset/complete", title: "Choose a new password", button: "Update password", intro: "Use a new password with at least 8 characters. This one-time link expires after an hour." },
};

export default function EmailFlows({ mode, token = "" }: { mode: keyof typeof flows; token?: string }) {
  const { url, title, button, intro } = flows[mode];
  const isNewPassword = mode === "complete-reset";
  const ready = useHydrated();
  const send = useMutation({
    mutationFn: (body: object) => apiRequest<{ message?: string; verificationUrl?: string; resetUrl?: string }>(url, { method: "POST", body }),
  });
  const actionUrl = send.data?.verificationUrl || send.data?.resetUrl;

  const form = useAppForm({
    defaultValues: { email: "", password: "", confirmPassword: "" },
    // Check on submit first, then again on every change, so nobody sees errors while still typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(isNewPassword ? resetFormSchema : emailSchema, value) },
    onSubmit: async ({ value, formApi }) => {
      const sent = await send.mutateAsync(isNewPassword ? { token, password: value.password } : { email: value.email }).catch(() => null);
      if (sent) formApi.reset();
    },
  });
  const formProps = useFormProps(form);

  return (
    <main className="emailActionPage">
      <section className="emailActionCard" aria-labelledby="email-action-heading">
        <Link className="accountBrand" href="/shop"><span>Market</span>Hub</Link>
        <p className="accountEyebrow">ACCOUNT SECURITY</p>
        <h1 id="email-action-heading">{title}</h1>
        <p className="emailActionIntro">
          {intro}
        </p>
        {isNewPassword && !token ? <p className="emailActionMessage error" role="alert">This reset link is missing. Request a new password reset link.</p> : (
          <form className="emailActionForm" {...formProps}>
            {isNewPassword ? <>
              <form.AppField name="password">{(field) => <field.TextField label="New password" type="password" autoComplete="new-password" maxLength={72} />}</form.AppField>
              <form.AppField name="confirmPassword">{(field) => <field.TextField label="Confirm new password" type="password" autoComplete="new-password" maxLength={72} />}</form.AppField>
            </> : <form.AppField name="email">{(field) => <field.TextField label="Email address" type="email" autoComplete="email" maxLength={254} />}</form.AppField>}
            {send.error && <p className="emailActionMessage error" role="alert">{send.error.message}</p>}
            {send.data && <p className="emailActionMessage" role="status">{send.data.message || "Done."}</p>}
            {actionUrl && <p className="emailActionDevLink">Local development link: <a href={actionUrl}>Open secure link</a></p>}
            <button className="accountPrimaryButton" type="submit" disabled={!ready || send.isPending}>{send.isPending ? "Please wait…" : button}</button>
          </form>
        )}
        <p className="emailActionBack"><Link href="/login">Back to sign in</Link></p>
      </section>
    </main>
  );
}
