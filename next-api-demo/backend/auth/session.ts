import "server-only";

import { redirect } from "next/navigation";
import { auth } from "@/backend/auth/auth";
import { prisma } from "@/backend/database/prisma";

export async function getCurrentUser() {
  // Read the NextAuth session on the server, then load the latest account and role from SQLite.
  const session = await auth();
  const id = Number(session?.user?.id);
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const sessionVersion = session?.user?.sessionVersion ?? 0;

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true, sessionVersion: true },
  });
  if (!user || user.sessionVersion !== sessionVersion) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export async function requireRole(role: "admin" | "staff" | "customer") {
  // Server pages use this guard so client-side Context is never the security check.
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== role) {
    if (user.role === "admin" || user.role === "staff" || user.role === "customer") {
      redirect(`/dashboard/${user.role}`);
    }
    redirect("/login");
  }
  return user;
}
