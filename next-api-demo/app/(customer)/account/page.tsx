import { redirect } from "next/navigation";
import { getCurrentUser } from "@/backend/auth/session";
import { getAccountDetails, getSavedAddresses } from "@/backend/services/account";
import { accountQuery, addressesQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import AccountSettings from "@/frontend/pages/AccountSettings";

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  const cache = createServerCache();
  const [details, addresses] = await Promise.all([getAccountDetails(user), getSavedAddresses(user.id)]);
  cache.setQueryData(accountQuery(user.id).queryKey, details);
  cache.setQueryData(addressesQuery(user.id).queryKey, addresses);
  return <WithServerCache cache={cache}><AccountSettings userId={user.id} embedded={user.role === "customer"} /></WithServerCache>;
}
