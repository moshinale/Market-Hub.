"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { SessionProvider, signIn, signOut, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { saveCoupon } from "@/frontend/data/saved-coupon";

export type AuthUser = {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
};

// These types describe the results shared by login/signup and their pages.
type AuthResult = { ok: true; user?: AuthUser; verificationUrl?: string; emailSent?: boolean } | { ok: false; error: string };
type SignupInput = { name: string; email: string; password: string };

// This is the client-side API that any component can access with useAuth().
type AuthContextValue = {
  user: AuthUser | null;
  status: "loading" | "authenticated" | "unauthenticated";
  login: (email: string, password: string) => Promise<AuthResult>;
  signup: (input: SignupInput) => Promise<AuthResult>;
  logout: (redirectTo?: string) => Promise<void>;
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

  const signup = useCallback(async (input: SignupInput): Promise<AuthResult> => {
    try {
      // Signup creates the database account; the Credentials provider handles later sign-ins.
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await response.json().catch(() => null) as { error?: string; verificationUrl?: string; emailSent?: boolean } | null;
      if (!response.ok) {
        return { ok: false, error: data?.error || "Could not create your account." };
      }
      return { ok: true, verificationUrl: data?.verificationUrl, emailSent: data?.emailSent };
    } catch {
      return { ok: false, error: "Could not reach the server. Check your connection and try again." };
    }
  }, []);

  const logout = useCallback(async (redirectTo = "/login") => {
    // NextAuth clears its session cookie; then refresh server-rendered pages at the new route.
    await signOut({ redirect: false });
    saveCoupon("");
    queryClient.clear();
    router.replace(redirectTo);
    router.refresh();
  }, [router, queryClient]);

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
    signup,
    logout,
  }), [user, status, login, signup, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return (
    // useSession() needs NextAuth's provider; the bridge adds our login/signup/logout API.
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
