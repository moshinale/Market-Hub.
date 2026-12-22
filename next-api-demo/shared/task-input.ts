import { z } from "zod";

// Shared by the task form and the API.
export const taskSchema = z.object({ title: z.string().trim().min(1, "Task title is required").max(120, "Use at most 120 characters.") });
