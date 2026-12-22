import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { createOpaqueToken } from "@/backend/auth/auth-tokens";
import { requireAdminApi } from "@/backend/auth/admin-api";
import { emailActionMarkup, getAppUrl, isEmailDeliveryConfigured, sendTransactionalEmail } from "@/backend/services/email";
import { prisma } from "@/backend/database/prisma";
import { getTeamMembers, teamMemberSelect, toTeamMember } from "@/backend/services/team";

// Only team roles can be invited; customers create their own accounts at /signup.
const inviteSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  role: z.enum(["admin", "staff"]).default("admin"),
}).strict();

function isUniqueConstraintError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  return Response.json({ members: await getTeamMembers() });
}

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  // Production invitations require working email delivery before creating an account.
  if (process.env.NODE_ENV === "production" && !isEmailDeliveryConfigured()) {
    return Response.json({ error: "Configure the production email service before inviting a team member." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const result = inviteSchema.safeParse(body);
  if (!result.success) {
    return Response.json({ error: result.error.issues[0]?.message ?? "Enter a valid name and email address." }, { status: 400 });
  }

  const { name, role } = result.data;
  const roleLabel = role === "admin" ? "administrator" : "staff";
  const email = result.data.email.toLowerCase();
  // This unknown password prevents sign-in until the invitee chooses their own password.
  const initialPasswordHash = await bcrypt.hash(randomBytes(32).toString("base64url"), 12);
  const { token, tokenHash } = createOpaqueToken();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  try {
    const member = await prisma.$transaction(async (transaction) => {
      const created = await transaction.user.create({
        data: { name, email, passwordHash: initialPasswordHash, role },
        select: teamMemberSelect,
      });
      await transaction.passwordResetToken.create({ data: { userId: created.id, tokenHash, expiresAt } });
      return created;
    });

    const setupUrl = new URL("/reset-password", getAppUrl(request.url));
    setupUrl.searchParams.set("token", token);
    const sent = await sendTransactionalEmail({
      to: email,
      subject: `Finish setting up your MarketHub ${roleLabel} account`,
      text: `Hello ${name}, an administrator invited you to MarketHub. Choose your password and verify your email here: ${setupUrl.toString()}. This one-time link expires in one hour.`,
      html: emailActionMarkup(
        `Finish setting up your ${roleLabel} account`,
        `Hello ${name}, an administrator invited you to MarketHub. Use this secure link to choose your password and verify your email.`,
        "Set password",
        setupUrl.toString(),
        "in one hour"
      ),
    });

    return Response.json({
      member: toTeamMember(member),
      emailSent: sent,
      ...(!sent && process.env.NODE_ENV !== "production" ? { setupUrl: setupUrl.toString() } : {}),
    }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return Response.json({ error: "An account with this email already exists. Existing accounts are not promoted here." }, { status: 409 });
    }
    console.error("[POST /api/admin/users] Failed to create team member:", error);
    return Response.json({ error: "The team account could not be created." }, { status: 500 });
  }
}
