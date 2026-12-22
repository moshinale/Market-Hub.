import { z } from "zod";
import { createOpaqueToken } from "@/backend/auth/auth-tokens";
import { emailActionMarkup, getAppUrl, isEmailDeliveryConfigured, sendTransactionalEmail } from "@/backend/services/email";
import { prisma } from "@/backend/database/prisma";

const emailSchema = z.object({ email: z.string().trim().email().max(254) });
const genericMessage = "If an account uses that email, password reset instructions will be sent.";

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production" && !isEmailDeliveryConfigured()) {
    return Response.json({ message: genericMessage });
  }
  const body = await request.json().catch(() => null);
  const result = emailSchema.safeParse(body);
  if (!result.success) return Response.json({ message: genericMessage });
  const email = result.data.email.toLowerCase();
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } });
  if (!user) return Response.json({ message: genericMessage });

  const existing = await prisma.passwordResetToken.findUnique({ where: { userId: user.id } });
  if (existing && existing.createdAt.getTime() > Date.now() - 60_000) return Response.json({ message: genericMessage });
  const { token, tokenHash } = createOpaqueToken();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await prisma.passwordResetToken.upsert({
    where: { userId: user.id },
    create: { userId: user.id, tokenHash, expiresAt },
    update: { tokenHash, expiresAt, createdAt: new Date() },
  });
  const resetUrl = new URL("/reset-password", getAppUrl(request.url));
  resetUrl.searchParams.set("token", token);
  const sent = await sendTransactionalEmail({
    to: user.email,
    subject: "Reset your MarketHub password",
    text: `Hello ${user.name}, reset your MarketHub password here: ${resetUrl.toString()}. The link expires in one hour.`,
    html: emailActionMarkup("Reset your password", `Hello ${user.name}, use this link to choose a new password.`, "Reset password", resetUrl.toString(), "in one hour"),
  });
  return Response.json({ message: genericMessage, ...(process.env.NODE_ENV !== "production" && !sent ? { resetUrl: resetUrl.toString() } : {}) });
}
