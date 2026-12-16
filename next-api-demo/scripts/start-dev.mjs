import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextCli = path.join(projectRoot, "node_modules", "next", "dist", "bin", "next");

// Every local server start gets a new ID. Auth.js stores this ID in each dev
// session and rejects the old cookie after the server has been restarted.
const devSessionEpoch = randomUUID();
const nextProcess = spawn(process.execPath, [nextCli, "dev", ...process.argv.slice(2)], {
  cwd: projectRoot,
  env: {
    ...process.env,
    NODE_ENV: "development",
    MARKETHUB_DEV_SESSION_EPOCH: devSessionEpoch,
  },
  stdio: "inherit",
});

let shuttingDown = false;

// Forward Ctrl+C and normal termination so Next.js can close cleanly.
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    shuttingDown = true;
    if (nextProcess.exitCode === null && nextProcess.signalCode === null) {
      nextProcess.kill(signal);
    }
  });
}

nextProcess.on("error", (error) => {
  console.error("Could not start the Next.js development server:", error);
  process.exitCode = 1;
});

nextProcess.on("exit", (code) => {
  // Treat Ctrl+C as a normal stop; preserve real Next.js startup errors.
  process.exitCode = shuttingDown ? 0 : (code ?? 1);
});
