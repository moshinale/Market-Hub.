"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import { useHydrated } from "@/frontend/hooks/useHydrated";

function emailError(value: string) {
  if (!value.trim()) return "Enter your email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return "Enter a valid email address.";
  if (value.length > 254) return "Email addresses must be 254 characters or fewer.";
  return "";
}

type Message = { text: string; isError: boolean };

export default function LoginForm({ notice = null, nextPath = null }: { notice?: Message | null; nextPath?: string | null }) {
  const router = useRouter();
  const { login } = useAuth();
  const ready = useHydrated();
  const [message, setMessage] = useState(notice);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({ email: "", password: "" });

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");
    const nextErrors = {
      email: emailError(email),
      password: password.length ? "" : "Enter your password.",
    };
    setErrors(nextErrors);
    if (nextErrors.email || nextErrors.password) return;

    setSubmitting(true);
    try {
      const result = await login(email, password);
      if (!result.ok) {
        setMessage({ text: result.error, isError: true });
        return;
      }
      // Return to the page that asked for sign-in, or open this account's home page.
      const role = result.user?.role ?? "customer";
      router.replace(nextPath ?? (role === "customer" ? "/shop" : `/dashboard/${role}`));
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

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

          <form className="authForm" method="post" onSubmit={handleLogin} noValidate>
            <div className="authFieldGroup">
              <label htmlFor="email">Email address</label>
              <input
                className={errors.email ? "invalid" : ""}
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                maxLength={254}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "email-error" : undefined}
                onBlur={(event) => {
                  const value = event.currentTarget.value;
                  setErrors((current) => ({ ...current, email: emailError(value) }));
                }}
                onChange={() => { setErrors((current) => ({ ...current, email: "" })); setMessage(null); }}
              />
              {errors.email && <span className="fieldError" id="email-error">{errors.email}</span>}
            </div>

            <div className="authFieldGroup">
              <label htmlFor="password">Password</label>
              <div className={`passwordField ${errors.password ? "invalid" : ""}`}>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  maxLength={72}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "password-error" : undefined}
                  onBlur={(event) => {
                    const value = event.currentTarget.value;
                    setErrors((current) => ({ ...current, password: value ? "" : "Enter your password." }));
                  }}
                  onChange={() => { setErrors((current) => ({ ...current, password: "" })); setMessage(null); }}
                />
                <button className="passwordToggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              {errors.password && <span className="fieldError" id="password-error">{errors.password}</span>}
            </div>

            {message && <p className={`formMessage${message.isError ? "" : " success"}`} role={message.isError ? "alert" : "status"}>{message.text}</p>}
            <button className="authSubmit" type="submit" disabled={!ready || submitting}>
              {submitting ? "Signing you in…" : "Sign in"}<span aria-hidden="true">→</span>
            </button>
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
