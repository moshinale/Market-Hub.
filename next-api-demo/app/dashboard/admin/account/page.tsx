import { requireRole } from "@/backend/auth/session";
import { getAccountDetails, getSavedAddresses } from "@/backend/services/account";
import { accountQuery, addressesQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import AccountSettings from "@/frontend/pages/AccountSettings";

export default async function AdminAccountPage() {
  const user = await requireRole("admin");
  const cache = createServerCache();
  const [details, addresses] = await Promise.all([getAccountDetails(user), getSavedAddresses(user.id)]);
  cache.setQueryData(accountQuery(user.id).queryKey, details);
  cache.setQueryData(addressesQuery(user.id).queryKey, addresses);
  return <WithServerCache cache={cache}><AccountSettings embedded userId={user.id} /></WithServerCache>;
}
