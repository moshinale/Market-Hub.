// Promote an existing local account without adding a public admin-signup endpoint.
// Run: npm.cmd run db:make-admin -- person@example.com
import "dotenv/config";
import path from "node:path";
import Database from "better-sqlite3";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !email.includes("@")) {
  console.error("Usage: npm.cmd run db:make-admin -- person@example.com");
  process.exit(2);
}

const databaseUrl = process.env.DATABASE_URL || "file:./dev.db";
if (!databaseUrl.startsWith("file:")) {
  console.error("This local helper only supports the project's SQLite file database.");
  process.exit(2);
}

// The app is run from the project folder, where file:./dev.db is stored.
const databaseFile = databaseUrl.slice("file:".length).split("?")[0];
const databasePath = path.resolve(process.cwd(), databaseFile);
const database = new Database(databasePath);

try {
  const user = database
    .prepare('SELECT id, email, role FROM "User" WHERE lower(email) = ?')
    .get(email);

  if (!user) {
    console.error(`No account found for ${email}. Create it at /signup first, then run this command again.`);
    process.exitCode = 1;
  } else if (user.role === "admin") {
    console.log(`${email} already has the admin role.`);
  } else {
    database.prepare('UPDATE "User" SET role = ? WHERE id = ?').run("admin", user.id);
    console.log(`${email} is now an admin. Sign out and sign back in to refresh the session role.`);
  }
} finally {
  database.close();
}
