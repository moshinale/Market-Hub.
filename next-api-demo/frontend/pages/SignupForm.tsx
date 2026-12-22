"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "@/frontend/components/AuthContext";
import { useHydrated } from "@/frontend/hooks/useHydrated";

type SignupErrors = { name: string; email: string; password: string; confirmPassword: string };

function validateName(value: string) {
  const name = value.trim();
  if (name.length < 2) return "Name must be at least 2 characters.";
  if (name.length > 80) return "Name must be 80 characters or fewer.";
  return "";
}

function validateEmail(value: string) {
  if (!value.trim()) return "Enter your email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return "Enter a valid email address.";
  if (value.length > 254) return "Email addresses must be 254 characters or fewer.";
  return "";
}

function validatePassword(value: string) {
  if (value.length < 8) return "Use at least 8 characters.";
  if (value.length > 72) return "Use 72 characters or fewer.";
  return "";
}

export default function SignupPage() {
  const { signup } = useAuth();
  const ready = useHydrated();
  const [message, setMessage] = useState("");
  const [verificationUrl, setVerificationUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<SignupErrors>({ name: "", email: "", password: "", confirmPassword: "" });

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setVerificationUrl("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get("name") ?? "");
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    const nextErrors = {
      name: validateName(name),
      email: validateEmail(email),
      password: validatePassword(password),
      confirmPassword: confirmPassword === password ? "" : "Passwords do not match.",
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setSubmitting(true);
    try {
      const result = await signup({ name: name.trim(), email: email.trim(), password });
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      form.reset();
      setMessage(result.emailSent === false
        ? "Account created, but the email could not be sent. Try resending the verification email from the sign-in page."
        : "Account created. Verify your email before signing in.");
      setVerificationUrl(result.verificationUrl ?? "");
      setErrors({ name: "", email: "", password: "", confirmPassword: "" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="authPage">
      <section className="authPromo signupPromo">
        <Link className="authBrand" href="/shop"><span>Market</span>Hub</Link>
        <div className="authPromoCopy">
          <p className="authEyebrow">A BETTER WAY TO BROWSE</p>
          <h1>Make room<br />for your next<br />great find.</h1>
          <p>One friendly marketplace for useful things, little luxuries and everything between.</p>
          <ul>
            <li><span>✓</span> Keep your basket across visits</li>
            <li><span>✓</span> Check out in a few simple steps</li>
            <li><span>✓</span> Find your orders when you need them</li>
          </ul>
        </div>
        <p className="authPromoFooter">A little something for every day.</p>
        <div className="authPromoShape authPromoShapeOne" />
        <div className="authPromoShape authPromoShapeTwo" />
      </section>

      <section className="authFormSide">
        <div className="authCard signupCard">
          <div className="authCardHeading">
            <span className="authStep">01 <i /> CREATE ACCOUNT</span>
            <p className="authEyebrow">JOIN THE MARKETPLACE</p>
            <h2>Create your account</h2>
            <p>It only takes a moment. Then you can order, save products and follow your parcels.</p>
          </div>

          <form className="authForm" method="post" onSubmit={handleSignup} noValidate>
            <div className="authFieldGroup">
              <label htmlFor="name">Your name</label>
              <input
                className={errors.name ? "invalid" : ""}
                id="name" name="name" type="text" autoComplete="name"
                placeholder="e.g. Alex Morgan" minLength={2} maxLength={80}
                aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "name-error" : undefined}
                onBlur={(event) => {
                  const value = event.currentTarget.value;
                  setErrors((current) => ({ ...current, name: validateName(value) }));
                }}
                onChange={() => { setErrors((current) => ({ ...current, name: "" })); setMessage(""); }}
              />
              {errors.name && <span className="fieldError" id="name-error">{errors.name}</span>}
            </div>

            <div className="authFieldGroup">
              <label htmlFor="email">Email address</label>
              <input
                className={errors.email ? "invalid" : ""}
                id="email" name="email" type="email" autoComplete="email"
                placeholder="you@example.com" maxLength={254}
                aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined}
                onBlur={(event) => {
                  const value = event.currentTarget.value;
                  setErrors((current) => ({ ...current, email: validateEmail(value) }));
                }}
                onChange={() => { setErrors((current) => ({ ...current, email: "" })); setMessage(""); }}
              />
              {errors.email && <span className="fieldError" id="email-error">{errors.email}</span>}
            </div>

            <div className="authFieldGroup">
              <label htmlFor="password">Password <span className="labelHint">8–72 characters</span></label>
              <div className={`passwordField ${errors.password ? "invalid" : ""}`}>
                <input
                  id="password" name="password" type={showPassword ? "text" : "password"}
                  autoComplete="new-password" placeholder="Create a password" minLength={8} maxLength={72}
                  aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "password-error" : "password-hint"}
                  onBlur={(event) => {
                    // Read the DOM value before scheduling the state updater; React clears currentTarget afterward.
                    const value = event.currentTarget.value;
                    setErrors((current) => ({ ...current, password: validatePassword(value) }));
                  }}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    const confirm = (event.currentTarget.form?.elements.namedItem("confirmPassword") as HTMLInputElement | null)?.value ?? "";
                    setErrors((current) => ({ ...current, password: "", confirmPassword: confirm && confirm !== value ? "Passwords do not match." : "" }));
                    setMessage("");
                  }}
                />
                <button className="passwordToggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              {errors.password && <span className="fieldError" id="password-error">{errors.password}</span>}
              {!errors.password && <span className="fieldHint" id="password-hint">Use a password you haven’t used on another site.</span>}
            </div>

            <div className="authFieldGroup">
              <label htmlFor="confirmPassword">Confirm password</label>
              <input
                className={errors.confirmPassword ? "invalid" : ""}
                id="confirmPassword" name="confirmPassword" type={showPassword ? "text" : "password"}
                autoComplete="new-password" placeholder="Enter it once more" minLength={8} maxLength={72}
                aria-invalid={Boolean(errors.confirmPassword)} aria-describedby={errors.confirmPassword ? "confirm-password-error" : undefined}
                onBlur={(event) => {
                  const confirmValue = event.currentTarget.value;
                  const password = (event.currentTarget.form?.elements.namedItem("password") as HTMLInputElement | null)?.value ?? "";
                  setErrors((current) => ({ ...current, confirmPassword: confirmValue === password ? "" : "Passwords do not match." }));
                }}
                onChange={() => { setErrors((current) => ({ ...current, confirmPassword: "" })); setMessage(""); }}
              />
              {errors.confirmPassword && <span className="fieldError" id="confirm-password-error">{errors.confirmPassword}</span>}
            </div>

            {message && <p className={`formMessage ${message.startsWith("Account created") ? "success" : ""}`} role="status">{message}</p>}
            {verificationUrl && <p className="formMessage success" role="status">Local development: <a href={verificationUrl}>open the verification link</a>.</p>}
            <button className="authSubmit" type="submit" disabled={!ready || submitting}>
              {submitting ? "Creating your account…" : "Create account"}<span aria-hidden="true">→</span>
            </button>
          </form>

          <div className="authFootnote"><span aria-hidden="true">🔒</span> Your password is securely hashed before it is saved.</div>
          <p className="authSwitch">Already have an account? <Link href="/login">Sign in <span aria-hidden="true">→</span></Link></p>
          <p className="authCustomerNote">By signing up, you’ll get a customer account. Admin and staff access is managed separately.</p>
        </div>
      </section>
    </main>
  );
}
