import { createHmac, timingSafeEqual } from "node:crypto";
import { adminConfigured, currentAccount } from "@/lib/admin-auth";
import { replacePassword } from "@/lib/admin-password";

export function recoveryConfig() {
  const email = process.env.ADMIN_RECOVERY_EMAIL?.trim();
  const from = process.env.ADMIN_MAIL_FROM?.trim();
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const url = URL.parse(process.env.ADMIN_SITE_URL ?? "");
  if (!adminConfigured() || !email || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email) ||
      !from || !apiKey || !url || url.username || url.password) return null;
  const local = !process.env.VERCEL && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
  if (process.env.VERCEL && (process.env.VERCEL_ENV !== "production" ||
      !process.env.INBOX_READ_WRITE_TOKEN || process.env.INBOX_READ_WRITE_TOKEN === process.env.BLOB_READ_WRITE_TOKEN)) return null;
  return { email, from, apiKey, origin: url.origin };
}

type Config = NonNullable<ReturnType<typeof recoveryConfig>>;

function signature(key: Buffer, config: Config, expires: number) {
  return createHmac("sha256", key)
    .update(JSON.stringify(["password-reset", config.origin, config.email, expires]))
    .digest("base64url");
}

export async function sendRecovery(config: Config) {
  const account = await currentAccount();
  if (!account) throw new Error("Acceso desactivado");

  // A single recipient and identical requests per five-minute window, even across instances.
  const window = 5 * 60_000;
  const expires = Math.floor(Date.now() / window) * window + 3 * window;
  const token = expires + "." + signature(account.key, config, expires);
  const link = config.origin + "/admin/restablecer#" + token;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + config.apiKey,
      "Idempotency-Key": createHmac("sha256", account.key).update("mail:" + token).digest("hex"),
    },
    body: JSON.stringify({
      from: config.from, to: [config.email], subject: "Recupera tu acceso a Liberty en ruta",
      text: [
        "Tu usuario es " + account.username,
        "Elige una nueva contraseña en este enlace de un solo uso. Caduca en un máximo de 15 minutos.",
        link,
        "Si no has solicitado este cambio, puedes ignorar este mensaje.",
      ].join("\n\n"),
    }),
  });
  if (!response.ok) throw new Error("Envío no disponible");
}

export async function resetPassword(config: Config, token: string, password: string) {
  if (!/^\d{13}\.[\w-]{43}$/.test(token)) return false;
  const [expires, provided] = token.split(".");
  if (Number(expires) <= Date.now()) return false;
  const account = await currentAccount();
  if (!account) return false;
  const expected = signature(account.key, config, Number(expires));
  if (!timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) return false;
  await replacePassword(account.snapshot, password);
  return true;
}
