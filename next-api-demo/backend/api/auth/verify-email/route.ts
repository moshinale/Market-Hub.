import { NextResponse } from "next/server";
import { hashOpaqueToken } from "@/backend/auth/auth-tokens";
import { getAppUrl } from "@/backend/services/email";
import { prisma } from "@/backend/database/prisma";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const safeOrigin = getAppUrl(request.url);
  const token = requestUrl.searchParams.get("token") ?? "";
  if (token.length < 32 || token.length > 128) {
    return NextResponse.redirect(new URL("/login?verification=invalid", safeOrigin));
  }

  const stored = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash: hashOpaqueToken(token) },
    select: { id: true, userId: true, expiresAt: true },
  });
  if (!stored || stored.expiresAt <= new Date()) {
    if (stored) await prisma.emailVerificationToken.delete({ where: { id: stored.id } });
    return NextResponse.redirect(new URL("/login?verification=invalid", safeOrigin));
  }

  await prisma.$transaction([
    prisma.user.update({ where: { id: stored.userId }, data: { emailVerifiedAt: new Date() } }),
    prisma.emailVerificationToken.delete({ where: { id: stored.id } }),
  ]);
  return NextResponse.redirect(new URL("/login?verification=success", safeOrigin));
}
