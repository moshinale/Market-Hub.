import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";

// Prisma 7 uses a driver adapter here; DATABASE_URL selects the SQLite file.
const connectionString = process.env.DATABASE_URL ?? "file:./dev.db";

const adapter = new PrismaBetterSqlite3({ url: connectionString });

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaClass: typeof PrismaClient | undefined;
};

// `prisma generate` creates a new class. A client from the old class does not know the new
// tables, so keep the saved client only while its class is still the current one.
const savedClient = globalForPrisma.prismaClass === PrismaClient ? globalForPrisma.prisma : undefined;

export const prisma = savedClient ?? new PrismaClient({ adapter });

// Reuse one connection during Next.js development reloads; production has one server process.
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaClass = PrismaClient;
}
