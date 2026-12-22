import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AccountSettings from "@/frontend/pages/AccountSettings";
import EmailFlows from "@/frontend/pages/EmailFlows";
import LoginForm from "@/frontend/pages/LoginForm";
import SignupPage from "@/frontend/pages/SignupForm";

vi.mock("next/link", () => ({ default: "a" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/frontend/components/AuthContext", () => ({ useAuth: () => ({}) }));

// What the browser has before the page's JavaScript is running.
const getServerHtml = (page: ReactElement) => renderToString(createElement(QueryClientProvider, { client: new QueryClient() }, page));
const customer = { id: 1, name: "Sara Khan", email: "sara@example.com", role: "customer", emailVerified: true };

describe("a password never ends up in the address bar", () => {
  it.each([
    ["sign in", createElement(LoginForm)],
    ["sign up", createElement(SignupPage)],
    ["new password after a reset", createElement(EmailFlows, { mode: "complete-reset", token: "token" })],
    ["change password", createElement(AccountSettings, { initialUser: customer, initialAddresses: [], initialOrders: [] })],
  ])("%s", (_name, page) => {
    const form = getServerHtml(page).match(/<form(?:(?!<\/form>).)*type="password".*?<\/form>/)?.[0] ?? "";
    expect(form).toMatch(/^<form[^>]*method="post"/);
    expect(form).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
  });
});
