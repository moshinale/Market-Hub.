import { z } from "zod";

// One set of rules for accounts. The forms use them for quick feedback, and the API
// checks them again, because it never trusts what the browser sends.
const name = z.string().trim().min(2, "Name must be at least 2 characters.").max(80, "Name must be 80 characters or fewer.");
const email = z.string().trim().min(1, "Enter your email address.").max(254, "Email addresses must be 254 characters or fewer.").email("Enter a valid email address.");
const newPassword = z.string().min(8, "Use at least 8 characters.").max(72, "Use 72 characters or fewer.");

export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password.").max(72, "Use 72 characters or fewer.") });
export const emailSchema = z.object({ email });
export const signupSchema = z.object({ name, email, password: newPassword });
export const profileSchema = z.object({ name }).strict();
export const passwordChangeSchema = z.object({ currentPassword: z.string().min(1, "Enter your current password.").max(72, "Use 72 characters or fewer."), newPassword }).strict();
// Only team roles can be invited; customers create their own accounts at /signup.
export const inviteSchema = z.object({ name, email, role: z.enum(["admin", "staff"]).default("admin") });

// Forms ask for a new password twice. The API only needs it once.
const mismatch = { message: "Passwords do not match.", path: ["confirmPassword"] };
export const signupFormSchema = z.object({ name, email, password: newPassword, confirmPassword: z.string() }).refine((form) => form.password === form.confirmPassword, mismatch);
export const resetFormSchema = z.object({ password: newPassword, confirmPassword: z.string() }).refine((form) => form.password === form.confirmPassword, mismatch);
export const samePasswordMessage = "You entered the same password. Choose a different new password.";
export const passwordChangeFormSchema = passwordChangeSchema.extend({ confirmPassword: z.string() })
  .refine((form) => form.newPassword === form.confirmPassword, mismatch)
  .refine((form) => form.newPassword !== form.currentPassword, { message: samePasswordMessage, path: ["newPassword"] });
