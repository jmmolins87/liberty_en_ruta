import { createHash, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { CONTACT_RATE_LIMIT, contactEmail } from "@/lib/features";
import { preparePhoto } from "@/lib/image";
import { deletePrivate, privateFile, privateRecords, savePrivate } from "@/lib/storage";

export type Draft = {
  tipo: string;
  nombre: string;
  email: string;
  instagram?: string;
  ruta: string;
  mensaje: string;
};
type Message = Draft & { id: string; createdAt: string; attached: boolean };

// Límite por instancia: IP y huella del correo del remitente. Contar los
// intentos (no solo los guardados) evita sondear el formulario; reCAPTCHA
// ya se verificó antes de llegar aquí (lib/actions.ts).
const submissions = new Map<string, number[]>();
const MAX_TRACKED_KEYS = 1000;

function checkRateLimit(keys: { key: string; max: number; windowMs: number }[], now: number) {
  const longestWindow = Math.max(...keys.map(({ windowMs }) => windowMs));
  // Poda de claves caducadas; si el mapa sigue lleno se retira la más
  // antigua en vez de bloquear a todo el mundo.
  for (const [key, times] of submissions) {
    if (times.at(-1)! <= now - longestWindow) submissions.delete(key);
  }
  while (submissions.size >= MAX_TRACKED_KEYS) {
    let oldest: string | undefined;
    let oldestTime = Infinity;
    for (const [key, times] of submissions) {
      if (times.at(-1)! < oldestTime) { oldestTime = times.at(-1)!; oldest = key; }
    }
    if (!oldest) break;
    submissions.delete(oldest);
  }
  const recent = keys.map(({ key, windowMs }) =>
    (submissions.get(key) ?? []).filter(time => time > now - windowMs));
  if (keys.some(({ max }, index) => recent[index].length >= max)) {
    throw new Error("Demasiados envíos");
  }
  keys.forEach(({ key }, index) => submissions.set(key, [...recent[index], now]));
}

// Aviso por correo de un mensaje ya guardado. Es de mejor esfuerzo: si
// Resend falla, el mensaje sigue en el buzón privado y el visitante no
// debe reenviarlo (eso duplicaría el mensaje). Solo en producción de
// Vercel, nunca en desarrollo, pruebas o despliegues de vista previa, y
// se puede apagar con CONTACT_NOTIFY_ENABLED=false. El destinatario es
// fijo (el buzón de contacto); el remitente del formulario solo va en
// reply_to, así que el aviso no puede usarse para enviar spam a terceros.
async function notifyContact(message: Message) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || process.env.CONTACT_NOTIFY_ENABLED === "false") return;
  if (process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "production") return;
  if (!process.env.VERCEL && process.env.NODE_ENV !== "production") return;
  const from = process.env.ADMIN_MAIL_FROM?.trim() || "Liberty en ruta <" + contactEmail + ">";
  const subject = ("Nuevo mensaje de contacto: " + message.ruta.replace(/[\r\n]/g, " ")).slice(0, 180);
  const site = (process.env.ADMIN_SITE_URL?.trim() || "https://www.libertyenruta.com").replace(/\/$/, "");
  const text = [
    "Nuevo mensaje del formulario de contacto de Liberty en ruta.",
    "",
    "Nombre: " + message.nombre,
    "Correo: " + message.email,
    "Ruta o asunto: " + message.ruta,
    "",
    message.mensaje,
    "",
    "Léelo y respóndelo en el panel: " + site + "/admin/mensajes",
  ].join("\n");
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
        // Una clave por mensaje guardado: un reintento no duplica el aviso.
        "Idempotency-Key": "contact-notify-" + message.id,
      },
      body: JSON.stringify({ from, to: [contactEmail], reply_to: message.email, subject, text }),
    });
    if (!response.ok) throw new Error("Aviso no confirmado");
  } catch {
    // Sin datos personales en el registro: el mensaje ya está guardado.
    console.error("No se pudo enviar el aviso de un mensaje de contacto; quedó guardado en el buzón.");
  }
}

export async function submitDraft(draft: Draft, photo?: File): Promise<void> {
  const ip = (process.env.VERCEL === "1" && (await headers()).get("x-vercel-forwarded-for")) || "local";
  const now = Date.now();
  const emailKey = "email:" + createHash("sha256").update(draft.email.trim().toLowerCase()).digest("hex");
  checkRateLimit([
    { key: "ip:" + ip, ...CONTACT_RATE_LIMIT.perIp },
    { key: emailKey, ...CONTACT_RATE_LIMIT.perEmail },
  ], now);

  const id = randomUUID();
  const message: Message = { ...draft, id, attached: Boolean(photo), createdAt: new Date(now).toISOString() };
  const attachment = "attachments/" + id + ".webp";
  if (photo) await savePrivate(attachment, (await preparePhoto(photo)).data, "image/webp");
  try {
    await savePrivate("messages/" + now + "-" + id + ".json", JSON.stringify(message), "application/json");
  } catch (error) {
    if (photo) await deletePrivate(attachment).catch(() => undefined);
    throw error;
  }
  await notifyContact(message);
}

export async function getInbox(page: number) {
  const files = await privateRecords("messages");
  const start = (page - 1) * 10;
  const messages = await Promise.all(files.slice(start, start + 10).map(async key =>
    JSON.parse((await privateFile(key)).toString("utf8")) as Message));
  return { messages, more: start + 10 < files.length };
}
