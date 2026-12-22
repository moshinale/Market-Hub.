import LoginForm from "@/frontend/pages/LoginForm";
import { getSafePath } from "@/shared/safe-path";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ verification?: string | string[]; password?: string | string[]; next?: string | string[] }> }) {
  const params = await searchParams;
  const verification = Array.isArray(params.verification) ? params.verification[0] : params.verification;
  const password = Array.isArray(params.password) ? params.password[0] : params.password;
  const notice = password === "updated"
    ? { text: "Password updated. Sign in with your new password.", isError: false }
    : verification === "success"
      ? { text: "Your email is verified. You can sign in now.", isError: false }
      : verification === "invalid"
        ? { text: "That verification link is expired or invalid. Request a new one below.", isError: true }
        : null;

  return <LoginForm notice={notice} nextPath={getSafePath(Array.isArray(params.next) ? params.next[0] : params.next)} />;
}
