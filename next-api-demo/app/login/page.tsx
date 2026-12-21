import LoginForm from "@/app/login/LoginForm";
import { getSafePath } from "@/lib/safe-path";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ verification?: string | string[]; password?: string | string[]; next?: string | string[] }> }) {
  const params = await searchParams;
  const verification = Array.isArray(params.verification) ? params.verification[0] : params.verification;
  const password = Array.isArray(params.password) ? params.password[0] : params.password;
  const verificationNotice = password === "updated"
    ? "Password updated. Sign in with your new password. Other active sessions have been signed out."
    : verification === "success"
    ? "Your email is verified. You can sign in now."
    : verification === "invalid"
      ? "That verification link is expired or invalid. Request a new one below."
      : "";

  return <LoginForm verificationNotice={verificationNotice} nextPath={getSafePath(Array.isArray(params.next) ? params.next[0] : params.next)} />;
}
