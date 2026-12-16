import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { createOpaqueToken } from "@/lib/auth-tokens";
import { requireAdminApi } from "@/lib/admin-api";
import { emailActionMarkup, getAppUrl, isEmailDeliveryConfigured, sendTransactionalEmail } from "@/lib/email";
import { formatDate } from "@/lib/date-format";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const createAdminSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
}).strict();

function isUniqueConstraintError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

// Return only safe account fields; hashes and one-time tokens never reach the browser.
function toAdminSummary(admin: { id: number; name: string; email: string; createdAt: Date; emailVerifiedAt: Date | null }) {
  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    createdAt: formatDate(admin.createdAt),
    emailVerified: Boolean(admin.emailVerifiedAt),
  };
}

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const admins = await prisma.user.findMany({
    where: { role: "admin" },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, createdAt: true, emailVerifiedAt: true },
  });
  return Response.json({ admins: admins.map(toAdminSummary) });
}

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  // Production admin invitations require working email delivery before creating an account.
  if (process.env.NODE_ENV === "production" && !isEmailDeliveryConfigured()) {
    return Response.json({ error: "Configure the production email service before inviting an administrator." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const result = createAdminSchema.safeParse(body);
  if (!result.success) {
    return Response.json({ error: result.error.issues[0]?.message ?? "Enter a valid name and email address." }, { status: 400 });
  }

  const { name } = result.data;
  const email = result.data.email.toLowerCase();
  // This unknown password prevents sign-in until the invitee chooses their own password.
  const initialPasswordHash = await bcrypt.hash(randomBytes(32).toString("base64url"), 12);
  const { token, tokenHash } = createOpaqueToken();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  try {
    const admin = await prisma.$transaction(async (transaction) => {
      const created = await transaction.user.create({
        data: { name, email, passwordHash: initialPasswordHash, role: "admin" },
        select: { id: true, name: true, email: true, createdAt: true, emailVerifiedAt: true },
      });
      await transaction.passwordResetToken.create({ data: { userId: created.id, tokenHash, expiresAt } });
      return created;
    });

    const setupUrl = new URL("/reset-password", getAppUrl(request.url));
    setupUrl.searchParams.set("token", token);
    const sent = await sendTransactionalEmail({
      to: email,
      subject: "Finish setting up your MarketHub administrator account",
      text: `Hello ${name}, an administrator invited you to MarketHub. Choose your password and verify your email here: ${setupUrl.toString()}. This one-time link expires in one hour.`,
      html: emailActionMarkup(
        "Finish setting up your administrator account",
        `Hello ${name}, an administrator invited you to MarketHub. Use this secure link to choose your password and verify your email.`,
        "Set password",
        setupUrl.toString(),
        "in one hour"
      ),
    });

    return Response.json({
      admin: toAdminSummary(admin),
      emailSent: sent,
      ...(!sent && process.env.NODE_ENV !== "production" ? { setupUrl: setupUrl.toString() } : {}),
    }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return Response.json({ error: "An account with this email already exists. Existing accounts are not promoted here." }, { status: 409 });
    }
    console.error("[POST /api/admin/users] Failed to create administrator:", error);
    return Response.json({ error: "The administrator account could not be created." }, { status: 500 });
  }
}
