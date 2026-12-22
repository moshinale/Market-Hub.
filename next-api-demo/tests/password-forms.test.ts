import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AccountSettings from "@/frontend/pages/AccountSettings";
import { accountQuery, addressesQuery } from "@/frontend/data/queries";
import EmailFlows from "@/frontend/pages/EmailFlows";
import LoginForm from "@/frontend/pages/LoginForm";
import SignupPage from "@/frontend/pages/SignupForm";

vi.mock("next/link", () => ({ default: "a" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/frontend/components/AuthContext", () => ({ useAuth: () => ({}) }));

const customer = { id: 1, name: "Sara Khan", email: "sara@example.com", role: "customer", emailVerified: true };

// What the browser has before the page's JavaScript is running.
// The account screen finds its data in the cache, as it does after the server page has filled it.
function getServerHtml(page: ReactElement) {
  const client = new QueryClient();
  client.setQueryData(accountQuery(customer.id).queryKey, { user: customer, orders: [] });
  client.setQueryData(addressesQuery(customer.id).queryKey, []);
  return renderToString(createElement(QueryClientProvider, { client }, page));
}

describe("a password never ends up in the address bar", () => {
  it.each([
    ["sign in", createElement(LoginForm)],
    ["sign up", createElement(SignupPage)],
    ["new password after a reset", createElement(EmailFlows, { mode: "complete-reset", token: "token" })],
    ["change password", createElement(AccountSettings, { userId: customer.id })],
  ])("%s", (_name, page) => {
    const form = getServerHtml(page).match(/<form(?:(?!<\/form>).)*type="password".*?<\/form>/)?.[0] ?? "";
    expect(form).toMatch(/^<form[^>]*method="post"/);
    expect(form).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
  });
});
