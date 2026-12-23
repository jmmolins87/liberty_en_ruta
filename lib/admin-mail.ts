import { z } from "zod";
import { adminConfigured, memberEmail } from "@/lib/admin-auth";

const address = z.email().max(254);

export function adminMailConfig() {
  const email = process.env.ADMIN_RECOVERY_EMAIL?.trim();
  if (email !== memberEmail) return null;
  // Recovery and upload-approval codes also go to the personal mailbox used
  // for activation, so they are not trapped in an unchecked admin inbox.
  // The extra recipient only ever comes from server configuration, never
  // from the client; an invalid or duplicate value is ignored instead of
  // disabling recovery altogether.
  const extra = process.env.ADMIN_ACTIVATION_EMAIL?.trim().toLowerCase();
  return mailFor(memberEmail, extra && extra !== memberEmail ? [extra] : []);
}

export function mailFor(email?: string, extraEmails: string[] = []) {
  const from = process.env.ADMIN_MAIL_FROM?.trim();
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const url = URL.parse(process.env.ADMIN_SITE_URL ?? "");
  if (!adminConfigured() || !email || !address.safeParse(email).success ||
      !from || !apiKey || !url || url.username || url.password) return null;
  const local = !process.env.VERCEL && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
  if (process.env.VERCEL && (process.env.VERCEL_ENV !== "production" ||
      !process.env.INBOX_READ_WRITE_TOKEN || process.env.INBOX_READ_WRITE_TOKEN === process.env.BLOB_READ_WRITE_TOKEN)) return null;
  const emails = [email];
  for (const extra of extraEmails) {
    const candidate = extra.trim().toLowerCase();
    if (candidate !== email.toLowerCase() && address.safeParse(candidate).success && !emails.includes(candidate)) {
      emails.push(candidate);
    }
  }
  // `email` stays the primary account address: recovery-token signatures and
  // upload-session binding keep using it, so existing links stay valid.
  return { email, emails, from, apiKey, origin: url.origin };
}

export type MailConfig = NonNullable<ReturnType<typeof mailFor>>;

export async function sendAdminMail(config: MailConfig, subject: string, text: string, idempotencyKey: string) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + config.apiKey,
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({ from: config.from, to: config.emails?.length ? config.emails : [config.email], subject, text }),
  });
  if (!response.ok) throw new Error("Envío no disponible");
}
