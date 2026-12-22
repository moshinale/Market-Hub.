import { createHash } from "node:crypto";
import { prisma } from "@/backend/database/prisma";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ACCOUNT_ATTEMPTS = 5;
// Offices, schools and mobile networks share one address, so allow more failures there.
const MAX_NETWORK_ATTEMPTS = 30;
const BLOCK_MS = 15 * 60 * 1000;

type LoginIdentifier = { identifier: string; maxAttempts: number };

// Store hashes instead of raw emails/IP addresses in the abuse-control table.
function hashIdentifier(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function getLoginIdentifiers(email: string, request: Request): LoginIdentifier[] {
  // Limit both one account and one network source so password guessing is slower.
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwardedFor || request.headers.get("x-real-ip")?.trim();
  return [
    { identifier: hashIdentifier(`email:${email.toLowerCase()}`), maxAttempts: MAX_ACCOUNT_ATTEMPTS },
    // Without an address, a shared bucket would group unrelated visitors together.
    ...(ip ? [{ identifier: hashIdentifier(`ip:${ip}`), maxAttempts: MAX_NETWORK_ATTEMPTS }] : []),
  ];
}

export async function isLoginBlocked(identifiers: LoginIdentifier[]) {
  const now = new Date();
  const buckets = await prisma.loginAttempt.findMany({
    where: { identifier: { in: identifiers.map((item) => item.identifier) } },
  });
  return buckets.some((bucket) => bucket.blockedUntil && bucket.blockedUntil > now);
}

export async function recordFailedLogin(identifiers: LoginIdentifier[]) {
  const now = new Date();
  const windowStart = new Date(now.getTime() - WINDOW_MS);
  await prisma.$transaction(async (transaction) => {
    for (const { identifier, maxAttempts } of identifiers) {
      const previous = await transaction.loginAttempt.findUnique({ where: { identifier } });
      const inWindow = previous && previous.windowStartedAt > windowStart;
      const attempts = inWindow ? previous.attempts + 1 : 1;
      const blockedUntil = attempts >= maxAttempts ? new Date(now.getTime() + BLOCK_MS) : null;
      await transaction.loginAttempt.upsert({
        where: { identifier },
        create: {
          identifier,
          attempts,
          windowStartedAt: now,
          blockedUntil,
        },
        update: {
          attempts,
          windowStartedAt: inWindow ? previous.windowStartedAt : now,
          blockedUntil,
        },
      });
    }
  });
}

export async function clearLoginFailures(identifiers: LoginIdentifier[]) {
  await prisma.loginAttempt.deleteMany({
    where: { identifier: { in: identifiers.map((item) => item.identifier) } },
  });
}
