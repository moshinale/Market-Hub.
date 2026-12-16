import TaskManager from "@/app/components/TaskManager";
import { requireRole } from "@/lib/session";

export default async function StaffDashboard() {
  await requireRole("staff");
  return <TaskManager heading="Staff Dashboard" role="staff" />;
}
