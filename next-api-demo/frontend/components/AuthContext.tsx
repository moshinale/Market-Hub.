"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { SessionProvider, signIn, signOut, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { saveCoupon } from "@/frontend/data/saved-coupon";
import { useEndSessionWhenSiteClosed } from "@/frontend/hooks/useEndSessionWhenSiteClosed";

export type AuthUser = {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
};

// The sign-in form shows the error, or uses the account to choose the next page.
type AuthResult = { ok: true; user: AuthUser } | { ok: false; error: string };

// This is the client-side API that any component can access with useAuth().
type AuthContextValue = {
  user: AuthUser | null;
  status: "loading" | "authenticated" | "unauthenticated";
  login: (email: string, password: string) => Promise<AuthResult>;
  logout: (redirectTo?: string) => Promise<void>;
  // After a password change the server ends every old session. This signs the current device in again, quietly, and says if it worked.
  keepSignedIn: (email: string, password: string) => Promise<boolean>;
};

const loginErrors: Record<string, string> = {
  blocked: "Too many failed attempts. Wait 15 minutes, then try again.",
  unverified: "Your email is not verified yet. Open the link we sent you, or use “Resend verification email” below.",
};

const AuthContext = createContext<AuthContextValue | null>(null);

function AuthContextBridge({ children }: { children: ReactNode }) {
  // SessionProvider supplies the current NextAuth session and a way to refresh it.
  const { data: session, status, update } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const login = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      // redirect:false lets this page show its own error and navigate after success.
      const result = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });
      if (!result || result.error) {
        return { ok: false, error: loginErrors[result?.code ?? ""] ?? "Email or password is incorrect." };
      }

      // Forget what the last person loaded, so accounts never see each other's data.
      queryClient.clear();

      // Reload the client session so Context immediately sees the newly signed-in user.
      const freshSession = await update();
      if (!freshSession?.user) {
        return { ok: false, error: "Sign-in completed, but the session could not be loaded. Try again." };
      }

      return {
        ok: true,
        user: {
          id: freshSession.user.id,
          name: freshSession.user.name ?? null,
          email: freshSession.user.email ?? null,
          role: freshSession.user.role,
        },
      };
    } catch {
      return { ok: false, error: "Could not reach the server. Check your connection and try again." };
    }
  }, [update, queryClient]);

  const keepSignedIn = useCallback(async (email: string, password: string) => {
    try {
      const result = await signIn("credentials", { email: email.trim(), password, redirect: false });
      if (!result || result.error) return false;
      return Boolean((await update())?.user);
    } catch {
      return false;
    }
  }, [update]);

  const logout = useCallback(async (redirectTo = "/login") => {
    // NextAuth clears its session cookie; then refresh server-rendered pages at the new route.
    await signOut({ redirect: false });
    saveCoupon("");
    queryClient.clear();
    router.replace(redirectTo);
    router.refresh();
  }, [router, queryClient]);

  // The sign-in ends when the last tab of the site is closed. The customer stays on the same page.
  const endOldSession = useCallback(() => { void logout(`${window.location.pathname}${window.location.search}`); }, [logout]);
  useEndSessionWhenSiteClosed(status, endOldSession);

  // Keep a small, predictable user object for components instead of exposing the whole session.
  const sessionId = session?.user.id;
  const sessionName = session?.user.name ?? null;
  const sessionEmail = session?.user.email ?? null;
  const sessionRole = session?.user.role;

  const user = useMemo<AuthUser | null>(() => {
    if (!sessionId || !sessionRole) return null;
    return {
      id: sessionId,
      name: sessionName,
      email: sessionEmail,
      role: sessionRole,
    };
  }, [sessionId, sessionName, sessionEmail, sessionRole]);

  // Memoize the shared value so unrelated renders do not notify every Context consumer.
  const value = useMemo<AuthContextValue>(() => ({
    user,
    status,
    login,
    logout,
    keepSignedIn,
  }), [user, status, login, logout, keepSignedIn]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return (
    // useSession() needs NextAuth's provider; the bridge adds our login and logout.
    <SessionProvider>
      <AuthContextBridge>{children}</AuthContextBridge>
    </SessionProvider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  // Catch a missing root provider early instead of failing later in a page.
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
