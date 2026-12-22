import { getCurrentUser } from "@/backend/auth/session";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Not signed in." }, { status: 401 });
  return Response.json({ user });
}
