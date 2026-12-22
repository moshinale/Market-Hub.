import type { ReactNode } from "react";
import AdminShell from "@/frontend/components/AdminShell";
import { requireRole } from "@/backend/auth/session";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  // Keep the shared sidebar and its server-side admin guard mounted across admin pages.
  const admin = await requireRole("admin");
  return <AdminShell adminName={admin.name}>{children}</AdminShell>;
}
