import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/backend/database/prisma";
import { clearLoginFailures, getLoginIdentifiers, isLoginBlocked, recordFailedLogin } from "@/backend/auth/login-rate-limit";

// Check login input on the server before looking up an account.
const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72),
});

// The sign-in page turns these codes into a helpful message.
class BlockedLogin extends CredentialsSignin { code = "blocked"; }
class UnverifiedLogin extends CredentialsSignin { code = "unverified"; }

export const { handlers, auth, signIn, signOut } = NextAuth({
  // AUTH_SECRET protects the session token; production JWT sessions last seven days.
  // Local development tokens are additionally tied to one dev-server start.
  secret: process.env.AUTH_SECRET,
  // Set AUTH_TRUST_HOST=true on Render so Auth.js accepts the trusted proxy headers.
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  providers: [
    // Credentials uses our existing SQLite users rather than creating its own user table.
    Credentials({
      credentials: {
        email: { label: "Email address", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials, request) {
        // Returning null tells NextAuth that these credentials are invalid.
        const result = credentialsSchema.safeParse(rawCredentials);
        if (!result.success) return null;

        // Normalize email so capitalization does not create separate login identities.
        const email = result.data.email.toLowerCase();
        const identifiers = getLoginIdentifiers(email, request);
        if (await isLoginBlocked(identifiers)) throw new BlockedLogin();
        const user = await prisma.user.findUnique({ where: { email } });
        // Compare the entered password to its bcrypt hash; never compare/store plain passwords.
        if (!user || !(await bcrypt.compare(result.data.password, user.passwordHash))) {
          await recordFailedLogin(identifiers);
          return null;
        }
        // Only someone with the right password gets this far, so this does not reveal who has an account.
        if (!user.emailVerifiedAt) throw new UnverifiedLogin();
        await clearLoginFailures(identifiers.slice(0, 1));

        // This safe profile is used by NextAuth; the password hash is never returned.
        return {
          id: String(user.id),
          name: user.name,
          email: user.email,
          role: user.role,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  callbacks: {
    // Put the database ID and role into the signed-in JWT so later requests can identify the user.
    jwt({ token, user }) {
      const devSessionEpoch =
        process.env.NODE_ENV === "development"
          ? process.env.MARKETHUB_DEV_SESSION_EPOCH
          : undefined;

      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.sessionVersion = user.sessionVersion;
        if (devSessionEpoch) token.devSessionEpoch = devSessionEpoch;
      } else if (devSessionEpoch && token.devSessionEpoch !== devSessionEpoch) {
        // A token from before the latest local server start is no longer valid.
        // Auth.js clears the session cookie when this callback returns null.
        return null;
      }
      return token;
    },
    // Copy only the ID and role needed by the app into the session available to pages.
    session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.id ?? token.sub ?? "");
        session.user.role = typeof token.role === "string" ? token.role : "customer";
        session.user.sessionVersion = typeof token.sessionVersion === "number" ? token.sessionVersion : 0;
      }
      return session;
    },
  },
});
