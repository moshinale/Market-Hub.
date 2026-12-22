import { z } from "zod";
import { requireAdminApi } from "@/backend/auth/admin-api";
import { prisma } from "@/backend/database/prisma";
import { getCurrentUser } from "@/backend/auth/session";

const roleSchema = z.object({ role: z.enum(["admin", "staff", "customer"]) });

// Change a team member's role. "customer" removes their team access but keeps their account.
export async function PATCH(request: Request, context: RouteContext<"/api/admin/users/[id]">) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  const admin = await getCurrentUser();

  const id = Number((await context.params).id);
  if (!Number.isSafeInteger(id) || id < 1) return Response.json({ error: "A valid account ID is required." }, { status: 400 });
  const result = roleSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return Response.json({ error: "Choose a valid role." }, { status: 400 });
  // The signed-in administrator always stays one, so the shop cannot lose its last admin here.
  if (id === admin?.id) return Response.json({ error: "You cannot change your own role. Ask another administrator." }, { status: 409 });

  // Only existing team members can be changed here; customers are never promoted by this route.
  const changed = await prisma.user.updateMany({
    where: { id, role: { in: ["admin", "staff"] } },
    // A new session version signs the person out, so the new role applies immediately.
    data: { role: result.data.role, sessionVersion: { increment: 1 } },
  });
  if (changed.count !== 1) return Response.json({ error: "Team member not found." }, { status: 404 });
  return Response.json({ id, role: result.data.role });
}
