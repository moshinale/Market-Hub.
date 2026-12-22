"use client";

import { revalidateLogic } from "@tanstack/react-form";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import { useAppForm, useFormProps } from "@/frontend/components/form";
import { useHydrated } from "@/frontend/hooks/useHydrated";
import { getFieldErrors } from "@/frontend/utils/form-errors";
import { loginSchema } from "@/shared/account-input";

type Message = { text: string; isError: boolean };

export default function LoginForm({ notice = null, nextPath = null }: { notice?: Message | null; nextPath?: string | null }) {
  const router = useRouter();
  const { login } = useAuth();
  const ready = useHydrated();
  const [message, setMessage] = useState(notice);
  const [showPassword, setShowPassword] = useState(false);

  const form = useAppForm({
    defaultValues: { email: "", password: "" },
    // Check on submit first, then again on every change, so nobody sees errors while still typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(loginSchema, value) },
    onSubmit: async ({ value }) => {
      setMessage(null);
      const result = await login(value.email, value.password);
      if (!result.ok) {
        setMessage({ text: result.error, isError: true });
        return;
      }
      // Return to the page that asked for sign-in, or open this account's home page.
      const role = result.user.role;
      router.replace(nextPath ?? (role === "customer" ? "/shop" : `/dashboard/${role}`));
      router.refresh();
    },
  });
  const formProps = useFormProps(form);

  return (
    <main className="authPage loginPage">
      <section className="authPromo">
        <Link className="authBrand" href="/shop"><span>Market</span>Hub</Link>
        <div className="authPromoCopy">
          <p className="authEyebrow">EVERYDAY FINDS, SIMPLIFIED</p>
          <h1>Your next<br />favourite is<br />just around<br />the corner.</h1>
          <p>Discover thoughtful picks, easy ordering and one place for all your shopping.</p>
          <ul>
            <li><span>✓</span> A cart that stays with you</li>
            <li><span>✓</span> Simple, secure sign in</li>
            <li><span>✓</span> Your orders, all together</li>
          </ul>
        </div>
        <p className="authPromoFooter">Find it. Love it. Make it yours.</p>
        <div className="authPromoShape authPromoShapeOne" />
        <div className="authPromoShape authPromoShapeTwo" />
      </section>

      <section className="authFormSide">
        <div className="authCard">
          <div className="authCardHeading">
            <span className="authStep">01 <i /> ACCOUNT</span>
            <p className="authEyebrow">WELCOME BACK</p>
            <h2>Sign in to MarketHub</h2>
            <p>Enter the email and password you used to create your account.</p>
          </div>

          <form className="authForm" {...formProps} onChange={() => setMessage(null)}>
            <form.AppField name="email">{(field) => <field.AuthField label="Email address" type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} />}</form.AppField>
            <form.AppField name="password">{(field) => (
              <field.AuthField label="Password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" maxLength={72}>
                <button className="passwordToggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? "Hide" : "Show"}
                </button>
              </field.AuthField>
            )}</form.AppField>

            {message && <p className={`formMessage${message.isError ? "" : " success"}`} role={message.isError ? "alert" : "status"}>{message.text}</p>}
            <form.Subscribe selector={(state) => state.isSubmitting}>{(submitting) => (
              <button className="authSubmit" type="submit" disabled={!ready || submitting}>
                {submitting ? "Signing you in…" : "Sign in"}<span aria-hidden="true">→</span>
              </button>
            )}</form.Subscribe>
          </form>

          <div className="authFootnote"><span aria-hidden="true">🔒</span> Your password is protected with secure encryption.</div>
          <p className="authSwitch">New to MarketHub? <Link href="/signup">Create an account <span aria-hidden="true">→</span></Link></p>
          <p className="authSwitch"><Link href="/forgot-password">Forgot password?</Link><span aria-hidden="true"> · </span><Link href="/verify-email">Resend verification email</Link></p>
          <p className="authSwitch"><Link href="/shop">Browse the shop without signing in</Link></p>
        </div>
      </section>
    </main>
  );
}
