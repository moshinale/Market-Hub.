import bcrypt from "bcryptjs";
import { z } from "zod";
import { getCurrentUser } from "@/backend/auth/session";
import { prisma } from "@/backend/database/prisma";

const profileSchema = z.object({ name: z.string().trim().min(2).max(80) }).strict();
const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8).max(72),
}).strict();

export async function PATCH(request: Request) {
  // APIs verify the signed-in user on the server; client context is only UI state.
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to update your account." }, { status: 401 });

  const body = await request.json().catch(() => null);
  // Zod validates untrusted request JSON even when the browser already validates the form.
  const profile = profileSchema.safeParse(body);
  if (profile.success) {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { name: profile.data.name },
      select: { id: true, name: true, email: true, role: true },
    });
    return Response.json({ user: updated });
  }

  const password = passwordSchema.safeParse(body);
  if (!password.success) {
    return Response.json({ error: "Enter a name with 2 to 80 characters, or a new password with 8 to 72 characters." }, { status: 400 });
  }

  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!account || !(await bcrypt.compare(password.data.currentPassword, account.passwordHash))) {
    return Response.json({ error: "Your current password is incorrect." }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(password.data.newPassword, 12);
  // Incrementing this version makes every older JWT fail the server session check.
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash, sessionVersion: { increment: 1 } } });
  return Response.json({ message: "Password updated. Sign in again with your new password." });
}
