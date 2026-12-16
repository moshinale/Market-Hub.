import { spawn } from "node:child_process";
import path from "node:path";

// This script is the production entry point, so children get the production mode too.
process.env.NODE_ENV = "production";

// This deployment entry point starts Next.js and runs SQLite backups inside the
// same single-instance service, so the backup process can see the mounted disk.
if (process.env.NODE_ENV === "production" && !process.env.DATABASE_BACKUP_DIR) {
  throw new Error("Set DATABASE_BACKUP_DIR to a persistent location before starting the production service.");
}

const nextCli = path.resolve("node_modules/next/dist/bin/next");
const backupScript = path.resolve("scripts/backup-database.mjs");
const backupEveryMs = 24 * 60 * 60 * 1000;
let backupRunning = false;

async function runBackup() {
  if (backupRunning) return;
  backupRunning = true;

  // Use a child process so the existing backup utility owns its DB connection
  // and can report failures without stopping the customer-facing web server.
  const backup = spawn(process.execPath, [backupScript], { stdio: "inherit", env: process.env });
  backup.on("error", (error) => {
    console.error("[backup scheduler] Could not start the database backup:", error.message);
    backupRunning = false;
  });
  backup.on("exit", (code) => {
    if (code !== 0) console.error(`[backup scheduler] Backup process exited with code ${code ?? "unknown"}.`);
    backupRunning = false;
  });
}

// Take a backup after the service starts, then repeat once every 24 hours.
void runBackup();
const backupTimer = setInterval(() => void runBackup(), backupEveryMs);
backupTimer.unref();

const webServer = spawn(process.execPath, [nextCli, "start"], { stdio: "inherit", env: process.env });

// Forward host shutdown signals so Next.js can finish its current requests.
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    clearInterval(backupTimer);
    if (webServer.exitCode === null && !webServer.killed) webServer.kill(signal);
  });
}

webServer.on("error", (error) => {
  clearInterval(backupTimer);
  console.error("[managed server] Could not start Next.js:", error.message);
  process.exitCode = 1;
});

webServer.on("exit", (code, signal) => {
  clearInterval(backupTimer);
  process.exitCode = code ?? (signal === "SIGINT" || signal === "SIGTERM" ? 0 : 1);
});
