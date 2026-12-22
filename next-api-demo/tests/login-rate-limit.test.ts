import { expect, it } from "vitest";
import { getLoginIdentifiers, isLoginBlocked, recordFailedLogin } from "@/backend/auth/login-rate-limit";

const identifiersFor = (email: string, ip?: string) =>
  getLoginIdentifiers(email, new Request("http://localhost:3000", { headers: ip ? { "x-forwarded-for": ip } : {} }));

async function fail(times: number, email: (attempt: number) => string, ip?: string) {
  for (let attempt = 0; attempt < times; attempt += 1) await recordFailedLogin(identifiersFor(email(attempt), ip));
}

it("blocks one account after five failures", async () => {
  await fail(4, () => "target@example.com", "10.0.0.1");
  expect(await isLoginBlocked(identifiersFor("target@example.com", "10.0.0.1"))).toBe(false);
  await fail(1, () => "target@example.com", "10.0.0.1");
  expect(await isLoginBlocked(identifiersFor("target@example.com", "10.0.0.2"))).toBe(true);
});

it("does not block a colleague on the same network after five failures", async () => {
  await fail(5, () => "target@example.com", "10.0.0.1");
  expect(await isLoginBlocked(identifiersFor("colleague@example.com", "10.0.0.1"))).toBe(false);
});

it("still blocks a network that guesses across many accounts", async () => {
  await fail(30, (attempt) => `victim-${attempt}@example.com`, "10.0.0.1");
  expect(await isLoginBlocked(identifiersFor("next@example.com", "10.0.0.1"))).toBe(true);
});

it("does not group visitors together when their address is unknown", async () => {
  await fail(30, (attempt) => `victim-${attempt}@example.com`);
  expect(await isLoginBlocked(identifiersFor("next@example.com"))).toBe(false);
});
