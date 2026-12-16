import { handlers } from "@/auth";

// Prisma and bcrypt in the Credentials provider need the Node.js runtime.
export const runtime = "nodejs";

// NextAuth handles its sign-in, callback, session, and sign-out endpoints here.
export const { GET, POST } = handlers;
