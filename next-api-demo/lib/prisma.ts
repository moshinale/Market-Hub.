import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";

// Prisma 7 uses a driver adapter here; DATABASE_URL selects the SQLite file.
const connectionString = process.env.DATABASE_URL ?? "file:./dev.db";

const adapter = new PrismaBetterSqlite3({ url: connectionString });

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient({ adapter });

// Reuse one connection during Next.js development reloads; production has one server process.
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
