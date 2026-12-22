import { handlers } from "@/backend/auth/auth";

// Prisma and bcrypt in the Credentials provider need the Node.js runtime.
// NextAuth handles its sign-in, callback, session, and sign-out endpoints here.
export const { GET, POST } = handlers;
