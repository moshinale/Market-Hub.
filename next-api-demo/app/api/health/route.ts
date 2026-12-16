import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// Hosting providers can call this public endpoint to confirm both the app and
// its configured database are reachable. It deliberately returns no DB details.
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
