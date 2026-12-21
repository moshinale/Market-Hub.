import type { z } from "zod";

// Check form values with a Zod schema and return the first message for each field.
// rename maps an API field to the form field that shows it.
export function getFieldErrors(schema: z.ZodType, value: unknown, rename: Record<string, string> = {}) {
  const result = schema.safeParse(value);
  if (result.success) return undefined;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const name = String(issue.path[0] ?? "");
    fields[rename[name] ?? name] ??= issue.message;
  }
  return { fields };
}

// An empty number box is "not filled in", not zero.
export const toNumber = (text: string) => text.trim() === "" ? NaN : Number(text);
export const toOptionalNumber = (text: string) => text.trim() === "" ? undefined : Number(text);
