"use client";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useAppForm, useFormProps } from "@/frontend/components/form";
import { apiRequest } from "@/frontend/data/api-client";
import { useHydrated } from "@/frontend/hooks/useHydrated";
import { getFieldErrors } from "@/frontend/utils/form-errors";
import { signupFormSchema } from "@/shared/account-input";

export default function SignupForm() {
  const ready = useHydrated();
  const [showPassword, setShowPassword] = useState(false);

  // Signing up creates the account in the database. Signing in is a separate step after the email is verified.
  const signup = useMutation({
    mutationFn: (body: { name: string; email: string; password: string }) =>
      apiRequest<{ verificationUrl?: string; emailSent?: boolean }>("/api/auth/signup", { method: "POST", body }),
  });
  const form = useAppForm({
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
    // Check on submit first, then again on every change, so nobody sees errors while still typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(signupFormSchema, value) },
    onSubmit: async ({ value: { name, email, password }, formApi }) => {
      const created = await signup.mutateAsync({ name, email, password }).catch(() => null);
      if (created) formApi.reset();
    },
  });
  const formProps = useFormProps(form);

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

          <form className="authForm" {...formProps} onChange={() => { if (signup.isError) signup.reset(); }}>
            <form.AppField name="name">{(field) => <field.AuthField label="Your name" autoComplete="name" placeholder="e.g. Alex Morgan" maxLength={80} />}</form.AppField>
            <form.AppField name="email">{(field) => <field.AuthField label="Email address" type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} />}</form.AppField>
            <form.AppField name="password">{(field) => (
              <field.AuthField label={<>Password <span className="labelHint">8–72 characters</span></>} hint="Use a password you haven’t used on another site." type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Create a password" maxLength={72}>
                <button className="passwordToggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? "Hide" : "Show"}
                </button>
              </field.AuthField>
            )}</form.AppField>
            <form.AppField name="confirmPassword">{(field) => <field.AuthField label="Confirm password" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Enter it once more" maxLength={72} />}</form.AppField>

            {signup.error && <p className="formMessage" role="alert">{signup.error.message}</p>}
            {signup.data && <p className="formMessage success" role="status">{signup.data.emailSent === false
              ? "Account created, but the email could not be sent. Try resending the verification email from the sign-in page."
              : "Account created. Verify your email before signing in."}</p>}
            {signup.data?.verificationUrl && <p className="formMessage success" role="status">Local development: <a href={signup.data.verificationUrl}>open the verification link</a>.</p>}
            <button className="authSubmit" type="submit" disabled={!ready || signup.isPending}>
              {signup.isPending ? "Creating your account…" : "Create account"}<span aria-hidden="true">→</span>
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
