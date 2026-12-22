import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterAll, beforeEach, vi } from "vitest";

// Every test file gets its own throwaway SQLite file built from the real migrations.
// DATABASE_URL is replaced before backend/database/prisma.ts loads, so tests never open dev.db.
const directory = mkdtempSync(path.join(tmpdir(), "markethub-test-"));
const databasePath = path.join(directory, "test.sqlite");
process.env.DATABASE_URL = `file:${databasePath}`;

// Keep real email and payment settings out of the tests, even if the shell defines them.
for (const name of ["RESEND_API_KEY", "EMAIL_FROM", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "APP_URL"]) {
  delete process.env[name];
}

const database = new Database(databasePath);
const migrationsDirectory = path.resolve("backend/database/migrations");
const migrations = readdirSync(migrationsDirectory, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
for (const migration of migrations) {
  database.exec(readFileSync(path.join(migrationsDirectory, migration, "migration.sql"), "utf8"));
}
database.close();

const { prisma } = await import("@/backend/database/prisma");

beforeEach(async () => {
  vi.clearAllMocks();
  await prisma.order.deleteMany();
  await prisma.product.deleteMany();
  await prisma.user.deleteMany();
  await prisma.loginAttempt.deleteMany();
  await prisma.coupon.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});
