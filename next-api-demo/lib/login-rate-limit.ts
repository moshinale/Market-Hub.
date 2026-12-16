import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const BLOCK_MS = 15 * 60 * 1000;

// Store hashes instead of raw emails/IP addresses in the abuse-control table.
function hashIdentifier(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function getLoginIdentifiers(email: string, request: Request) {
  // Limit both one account and one network source so password guessing is slower.
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwardedFor || request.headers.get("x-real-ip")?.trim() || "unknown";
  return [
    hashIdentifier(`email:${email.toLowerCase()}`),
    hashIdentifier(`ip:${ip}`),
  ];
}

export async function isLoginBlocked(identifiers: string[]) {
  const now = new Date();
  const buckets = await prisma.loginAttempt.findMany({ where: { identifier: { in: identifiers } } });
  return buckets.some((bucket) => bucket.blockedUntil && bucket.blockedUntil > now);
}

export async function recordFailedLogin(identifiers: string[]) {
  const now = new Date();
  const windowStart = new Date(now.getTime() - WINDOW_MS);
  await prisma.$transaction(async (transaction) => {
    for (const identifier of identifiers) {
      const previous = await transaction.loginAttempt.findUnique({ where: { identifier } });
      const inWindow = previous && previous.windowStartedAt > windowStart;
      const attempts = inWindow ? previous.attempts + 1 : 1;
      await transaction.loginAttempt.upsert({
        where: { identifier },
        create: {
          identifier,
          attempts,
          windowStartedAt: now,
          blockedUntil: attempts >= MAX_ATTEMPTS ? new Date(now.getTime() + BLOCK_MS) : null,
        },
        update: {
          attempts,
          windowStartedAt: inWindow ? previous.windowStartedAt : now,
          blockedUntil: attempts >= MAX_ATTEMPTS ? new Date(now.getTime() + BLOCK_MS) : null,
        },
      });
    }
  });
}

export async function clearLoginFailures(identifiers: string[]) {
  await prisma.loginAttempt.deleteMany({ where: { identifier: { in: identifiers } } });
}
