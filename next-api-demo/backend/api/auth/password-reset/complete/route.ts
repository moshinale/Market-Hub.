import bcrypt from "bcryptjs";
import { z } from "zod";
import { hashOpaqueToken } from "@/backend/auth/auth-tokens";
import { prisma } from "@/backend/database/prisma";

const bodySchema = z.object({ token: z.string().min(32).max(128), password: z.string().min(8).max(72) });

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const result = bodySchema.safeParse(body);
  if (!result.success) return Response.json({ error: "The reset link or new password is invalid." }, { status: 400 });

  const stored = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashOpaqueToken(result.data.token) } });
  if (!stored || stored.expiresAt <= new Date()) {
    if (stored) await prisma.passwordResetToken.delete({ where: { id: stored.id } });
    return Response.json({ error: "This password reset link has expired or was already used. Request a new one." }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(result.data.password, 12);
  const consumed = await prisma.$transaction(async (transaction) => {
    // Claim the unexpired token inside the same transaction as the password update.
    // A second request using the same link will see count 0 and cannot reuse it.
    const tokenClaim = await transaction.passwordResetToken.deleteMany({
      where: { id: stored.id, userId: stored.userId, expiresAt: { gt: new Date() } },
    });
    if (tokenClaim.count !== 1) return false;

    await transaction.user.update({
      where: { id: stored.userId },
      data: { passwordHash, emailVerifiedAt: new Date(), sessionVersion: { increment: 1 } },
    });
    await transaction.emailVerificationToken.deleteMany({ where: { userId: stored.userId } });
    return true;
  });
  if (!consumed) {
    return Response.json({ error: "This password reset link has expired or was already used. Request a new one." }, { status: 400 });
  }
  return Response.json({ message: "Password updated. You can now sign in with it." });
}
