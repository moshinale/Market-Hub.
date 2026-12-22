import { prisma } from "@/backend/database/prisma";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { createOpaqueToken } from "@/backend/auth/auth-tokens";
import { emailActionMarkup, getAppUrl, isEmailDeliveryConfigured, sendTransactionalEmail } from "@/backend/services/email";

const signupSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72),
});

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production" && !isEmailDeliveryConfigured()) {
    return Response.json({ error: "Account email delivery is not configured yet." }, { status: 503 });
  }
  // Validate again on the server; browser-side form checks can be bypassed.
  const body = await request.json().catch(() => null);
  const result = signupSchema.safeParse(body);

  if (!result.success) {
    return Response.json(
      { error: result.error.issues[0]?.message ?? "Invalid sign-up details." },
      { status: 400 }
    );
  }

  const { name, password } = result.data;
  const email = result.data.email.toLowerCase();

  // Save only a bcrypt hash, never the submitted plain-text password.
  const passwordHash = await bcrypt.hash(password, 12);
  let user;
  try {
    user = await prisma.user.create({
      data: { name, email, passwordHash, role: "customer" },
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return Response.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }
    throw error;
  }

  // Keep only the token hash in SQLite; the raw one-time value is sent to the user's inbox.
  const { token, tokenHash } = createOpaqueToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await prisma.emailVerificationToken.create({ data: { userId: user.id, tokenHash, expiresAt } });
  const verificationUrl = new URL("/api/auth/verify-email", getAppUrl(request.url));
  verificationUrl.searchParams.set("token", token);
  const sent = await sendTransactionalEmail({
    to: email,
    subject: "Verify your MarketHub email",
    text: `Hello ${name}, verify your email by opening this link: ${verificationUrl.toString()}. The link expires in 24 hours.`,
    html: emailActionMarkup("Verify your email", `Hello ${name}, confirm your email address to finish setting up your MarketHub account.`, "Verify email", verificationUrl.toString(), "in 24 hours"),
  });

  return Response.json(
    {
      message: "Account created. Verify your email before signing in.",
      emailSent: sent,
      ...(process.env.NODE_ENV !== "production" && !sent ? { verificationUrl: verificationUrl.toString() } : {}),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    },
    { status: 201 }
  );
}
