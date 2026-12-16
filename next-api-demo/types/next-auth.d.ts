import type { DefaultSession } from "next-auth";

// TypeScript augmentation only: it tells the compiler which custom fields auth.ts adds.
declare module "next-auth" {
  interface User {
    role: string;
    sessionVersion: number;
  }

  interface Session {
    user: {
      id: string;
      role: string;
      sessionVersion: number;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: string;
    sessionVersion?: number;
    // Identifies the local dev-server run that created this session.
    devSessionEpoch?: string;
  }
}
