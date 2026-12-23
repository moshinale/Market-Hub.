import bcrypt from "bcryptjs";
import { getCurrentUser } from "@/backend/auth/session";
import { prisma } from "@/backend/database/prisma";
import { getAccountDetails } from "@/backend/services/account";
import { passwordChangeSchema, profileSchema, samePasswordMessage } from "@/shared/account-input";

// The signed-in person's profile and latest orders.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to view your account." }, { status: 401 });
  return Response.json(await getAccountDetails(user));
}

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

  const password = passwordChangeSchema.safeParse(body);
  if (!password.success) {
    return Response.json({ error: "Enter a name with 2 to 80 characters, or a new password with 8 to 72 characters." }, { status: 400 });
  }

  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!account || !(await bcrypt.compare(password.data.currentPassword, account.passwordHash))) {
    return Response.json({ error: "Your current password is incorrect." }, { status: 400 });
  }

  // Only said after the current password is right, so this cannot be used to guess it.
  if (password.data.newPassword === password.data.currentPassword) {
    return Response.json({ error: samePasswordMessage }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(password.data.newPassword, 12);
  // Incrementing this version makes every older JWT fail the server session check.
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash, sessionVersion: { increment: 1 } } });
  return Response.json({ message: "Password successfully changed." });
}
