import { z } from "zod";
import { adminConfigured, memberEmail } from "@/lib/admin-auth";

export function adminMailConfig() {
  const email = process.env.ADMIN_RECOVERY_EMAIL?.trim();
  return email === memberEmail ? mailFor(memberEmail) : null;
}

export function mailFor(email?: string) {
  const from = process.env.ADMIN_MAIL_FROM?.trim();
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const url = URL.parse(process.env.ADMIN_SITE_URL ?? "");
  if (!adminConfigured() || !email || !z.email().max(254).safeParse(email).success ||
      !from || !apiKey || !url || url.username || url.password) return null;
  const local = !process.env.VERCEL && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
  if (process.env.VERCEL && (process.env.VERCEL_ENV !== "production" ||
      !process.env.INBOX_READ_WRITE_TOKEN || process.env.INBOX_READ_WRITE_TOKEN === process.env.BLOB_READ_WRITE_TOKEN)) return null;
  return { email, from, apiKey, origin: url.origin };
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
    body: JSON.stringify({ from: config.from, to: [config.email], subject, text }),
  });
  if (!response.ok) throw new Error("Envío no disponible");
}
