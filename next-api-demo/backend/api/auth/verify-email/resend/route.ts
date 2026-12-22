import { z } from "zod";
import { createOpaqueToken } from "@/backend/auth/auth-tokens";
import { emailActionMarkup, getAppUrl, isEmailDeliveryConfigured, sendTransactionalEmail } from "@/backend/services/email";
import { prisma } from "@/backend/database/prisma";

const emailSchema = z.object({ email: z.string().trim().email().max(254) });
const genericMessage = "If the account needs verification, a new link will be sent to its email address.";

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production" && !isEmailDeliveryConfigured()) {
    return Response.json({ message: genericMessage });
  }
  const body = await request.json().catch(() => null);
  const result = emailSchema.safeParse(body);
  if (!result.success) return Response.json({ message: genericMessage });
  const email = result.data.email.toLowerCase();
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, emailVerifiedAt: true } });
  if (!user || user.emailVerifiedAt) return Response.json({ message: genericMessage });

  const existing = await prisma.emailVerificationToken.findUnique({ where: { userId: user.id } });
  if (existing && existing.createdAt.getTime() > Date.now() - 60_000) return Response.json({ message: genericMessage });

  const { token, tokenHash } = createOpaqueToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await prisma.emailVerificationToken.upsert({
    where: { userId: user.id },
    create: { userId: user.id, tokenHash, expiresAt },
    update: { tokenHash, expiresAt, createdAt: new Date() },
  });
  const verifyUrl = new URL("/api/auth/verify-email", getAppUrl(request.url));
  verifyUrl.searchParams.set("token", token);
  const sent = await sendTransactionalEmail({
    to: email,
    subject: "Your MarketHub verification link",
    text: `Verify your MarketHub account: ${verifyUrl.toString()}`,
    html: emailActionMarkup("Verify your email", "Use this link to finish verifying your MarketHub account.", "Verify email", verifyUrl.toString(), "in 24 hours"),
  });
  return Response.json({ message: genericMessage, ...(process.env.NODE_ENV !== "production" && !sent ? { verificationUrl: verifyUrl.toString() } : {}) });
}
