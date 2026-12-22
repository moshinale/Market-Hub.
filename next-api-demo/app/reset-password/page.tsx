import EmailFlows from "@/frontend/pages/EmailFlows";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <EmailFlows mode="complete-reset" token={Array.isArray(token) ? token[0] ?? "" : token ?? ""} />;
}
