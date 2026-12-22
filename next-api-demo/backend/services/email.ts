type TransactionalEmail = { to: string; subject: string; text: string; html: string };

export function getConfiguredAppOrigin() {
  const configured = process.env.APP_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL;
  if (!configured) return null;
  try {
    const url = new URL(configured);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function isEmailDeliveryConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM && getConfiguredAppOrigin());
}

export function getAppUrl(requestUrl: string) {
  const configuredOrigin = getConfiguredAppOrigin();
  if (configuredOrigin) return new URL(configuredOrigin);
  if (process.env.NODE_ENV !== "production") return new URL(requestUrl).origin;
  throw new Error("Set APP_URL to a public HTTPS origin before sending account emails.");
}

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

export async function sendTransactionalEmail(message: TransactionalEmail) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return false;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [message.to], subject: message.subject, text: message.text, html: message.html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error("[email] Provider rejected a transactional email:", response.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[email] Could not reach the email provider:", error instanceof Error ? error.message : "unknown error");
    return false;
  }
}

export function emailActionMarkup(title: string, message: string, actionLabel: string, url: string, expiry?: string) {
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const safeLabel = escapeHtml(actionLabel);
  const safeUrl = escapeHtml(url);
  // Account links run out. Order links do not.
  const note = expiry
    ? `This link expires ${escapeHtml(expiry)}. If you did not request this, you can ignore this message.`
    : "You can also find this order on your account page.";
  return `<div style="font-family:Arial,sans-serif;color:#24323c;line-height:1.6;max-width:560px;margin:32px auto;padding:28px;border:1px solid #e4e8ea;border-radius:16px"><p style="font-weight:800;color:#c45c29">MarketHub</p><h1 style="font-size:24px">${safeTitle}</h1><p>${safeMessage}</p><p><a href="${safeUrl}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#d9682e;color:#fff;text-decoration:none;font-weight:700">${safeLabel}</a></p><p style="font-size:12px;color:#65737d">${note}</p></div>`;
}
