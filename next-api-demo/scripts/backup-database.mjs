import "dotenv/config";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import Database from "better-sqlite3";

function sqliteFilePath(connectionString) {
  if (!connectionString.startsWith("file:")) {
    throw new Error("This backup command handles SQLite files. Use your database provider's backup and restore tools for another provider.");
  }
  let value = decodeURIComponent(connectionString.slice("file:".length).split("?")[0]);
  if (/^\/[A-Za-z]:[\\/]/.test(value)) value = value.slice(1);
  return path.resolve(process.cwd(), value);
}

const connectionString = process.env.DATABASE_URL ?? "file:./dev.db";
const databasePath = sqliteFilePath(connectionString);
const backupDirectory = path.resolve(process.env.DATABASE_BACKUP_DIR || "./backups");
const retentionDays = Number.parseInt(process.env.DATABASE_BACKUP_RETENTION_DAYS || "30", 10);

if (process.env.NODE_ENV === "production" && !process.env.DATABASE_BACKUP_DIR) {
  throw new Error("Set DATABASE_BACKUP_DIR to a persistent backup volume before running production backups.");
}
if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
  throw new Error("DATABASE_BACKUP_RETENTION_DAYS must be a whole number from 1 to 3650.");
}
if (path.resolve(databasePath) === backupDirectory) {
  throw new Error("The backup directory cannot be the SQLite database file.");
}

await mkdir(backupDirectory, { recursive: true });
const now = new Date();
const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
const backupPath = path.join(backupDirectory, `markethub-${stamp}.sqlite`);
const temporaryPath = `${backupPath}.partial`;
const database = new Database(databasePath, { readonly: true, fileMustExist: true });
try {
  await database.backup(temporaryPath);
  await rename(temporaryPath, backupPath);
} catch (error) {
  await rm(temporaryPath, { force: true }).catch(() => undefined);
  throw error;
} finally {
  database.close();
}

const retentionCutoff = now.getTime() - retentionDays * 24 * 60 * 60 * 1000;
for (const file of await readdir(backupDirectory)) {
  if (!/^markethub-\d{8}T\d{6}Z\.sqlite$/.test(file)) continue;
  const candidate = path.resolve(backupDirectory, file);
  if (path.dirname(candidate) !== backupDirectory) continue;
  const details = await stat(candidate);
  if (details.isFile() && details.mtimeMs < retentionCutoff) await rm(candidate);
}

console.log(`SQLite backup created: ${backupPath}`);
