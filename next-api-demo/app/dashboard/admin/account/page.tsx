import { requireRole } from "@/backend/auth/session";
import { getAccountDetails } from "@/backend/services/account";
import AccountSettings from "@/frontend/pages/AccountSettings";

export default async function AdminAccountPage() {
  const user = await requireRole("admin");
  return <AccountSettings embedded {...await getAccountDetails(user)} />;
}
