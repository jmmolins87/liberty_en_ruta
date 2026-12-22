import { createHmac, timingSafeEqual } from "node:crypto";
import { currentAccount } from "@/lib/admin-auth";
import { replacePassword } from "@/lib/admin-password";
import { sendAdminMail, type MailConfig as Config } from "@/lib/admin-mail";

export { adminMailConfig as recoveryConfig } from "@/lib/admin-mail";

function signature(key: Buffer, config: Config, expires: number) {
  return createHmac("sha256", key)
    .update(JSON.stringify(["password-reset", config.origin, config.email, expires]))
    .digest("base64url");
}

export async function sendRecovery(config: Config) {
  const account = await currentAccount();
  if (!account?.snapshot.record) throw new Error("Acceso desactivado");

  // A single recipient and identical requests per five-minute window, even across instances.
  const window = 5 * 60_000;
  const expires = Math.floor(Date.now() / window) * window + 3 * window;
  const token = expires + "." + signature(account.key, config, expires);
  const link = config.origin + "/admin/restablecer#" + token;
  const message = [
    "Tu usuario es " + account.username,
    "Elige una nueva contraseña en este enlace de un solo uso. Caduca en un máximo de 15 minutos.",
    link,
    "Si no has solicitado este cambio, puedes ignorar este mensaje.",
  ].join("\n\n");
  const id = createHmac("sha256", account.key).update("mail:" + token).digest("hex");
  await sendAdminMail(config, "Recupera tu acceso a Liberty en ruta", message, id);
}

export async function resetPassword(config: Config, token: string, password: string) {
  if (!/^\d{13}\.[\w-]{43}$/.test(token)) return false;
  const [expires, provided] = token.split(".");
  if (Number(expires) <= Date.now()) return false;
  const account = await currentAccount();
  if (!account?.snapshot.record) return false;
  const expected = signature(account.key, config, Number(expires));
  if (!timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) return false;
  await replacePassword(account.snapshot, password);
  return true;
}
