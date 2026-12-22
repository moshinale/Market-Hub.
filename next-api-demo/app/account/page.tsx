import { redirect } from "next/navigation";
import { getCurrentUser } from "@/backend/auth/session";
import { getAccountDetails } from "@/backend/services/account";
import AccountSettings from "@/frontend/pages/AccountSettings";

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  return <AccountSettings {...await getAccountDetails(user)} />;
}
