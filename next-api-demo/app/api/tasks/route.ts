import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { z } from "zod";

const createTaskSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(120),
});

const updateTaskSchema = z.object({
  id: z.coerce.number().int().positive(),
  title: z.string().trim().min(1, "Task title is required").max(120),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to view tasks." }, { status: 401 });

  const tasks = await prisma.task.findMany({
    where: user.role === "admin" ? undefined : { OR: [{ ownerId: user.id }, { ownerId: null }] },
    orderBy: { createdAt: "desc" },
  });

  return Response.json({ tasks });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to add tasks." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const result = createTaskSchema.safeParse(body);

  if (!result.success) {
    return Response.json(
      { error: result.error.issues[0]?.message ?? "Invalid task." },
      { status: 400 }
    );
  }

  const task = await prisma.task.create({
    data: { title: result.data.title, ownerId: user.id },
  });

  return Response.json({ task }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to update tasks." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const result = updateTaskSchema.safeParse(body);

  if (!result.success) {
    return Response.json(
      { error: result.error.issues[0]?.message ?? "Invalid task." },
      { status: 400 }
    );
  }

  const taskWhere = user.role === "admin"
    ? { id: result.data.id }
    : { id: result.data.id, OR: [{ ownerId: user.id }, { ownerId: null }] };
  const existingTask = await prisma.task.findFirst({
    where: taskWhere,
  });

  if (!existingTask) {
    return Response.json({ error: "Task not found." }, { status: 404 });
  }

  const task = await prisma.task.update({
    where: { id: result.data.id },
    data: { title: result.data.title },
  });

  return Response.json({ task });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to delete tasks." }, { status: 401 });

  const url = new URL(request.url);
  const idResult = z.coerce.number().int().positive().safeParse(
    url.searchParams.get("id")
  );

  if (!idResult.success) {
    return Response.json(
      { error: "A valid task ID is required." },
      { status: 400 }
    );
  }

  const taskWhere = user.role === "admin"
    ? { id: idResult.data }
    : { id: idResult.data, OR: [{ ownerId: user.id }, { ownerId: null }] };
  const existingTask = await prisma.task.findFirst({
    where: taskWhere,
  });

  if (!existingTask) {
    return Response.json({ error: "Task not found." }, { status: 404 });
  }

  await prisma.task.delete({
    where: { id: existingTask.id },
  });

  return Response.json({ message: "Task deleted.", task: existingTask });
}
