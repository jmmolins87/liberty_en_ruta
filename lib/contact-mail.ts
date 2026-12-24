import { createHash } from "node:crypto";
import { z } from "zod";
import { contactEmail } from "@/lib/features";
import { privateFile, privateRecords, savePrivate } from "@/lib/storage";

const base = "https://api.resend.com/emails";
const email = z.email().max(254);
const metadata = z.object({
  id: z.uuid(), from: z.string(), to: z.array(z.string()), subject: z.string().nullish(),
  created_at: z.string(), message_id: z.string().nullish(),
});
const received = metadata.extend({ text: z.string().nullish(), html: z.string().nullish() });

export function canReceive() {
  return Boolean(process.env.RESEND_RECEIVING_API_KEY && process.env.VERCEL_ENV === "production" && process.env.VERCEL === "1");
}

function address(value: string) {
  return value.match(/<([^<>]+)>\s*$/)?.[1] ?? value.trim();
}

function forContact(item: z.infer<typeof metadata>) {
  return item.to.some(recipient => address(recipient).toLowerCase() === contactEmail);
}

async function receive(path: string) {
  if (!canReceive()) throw new Error("Recepción desactivada");
  const response = await fetch(base + "/receiving" + path, {
    headers: { Authorization: "Bearer " + process.env.RESEND_RECEIVING_API_KEY },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("No se pudo consultar el buzón");
  return response.json();
}

export async function receivedList(after?: string) {
  const params = new URLSearchParams({ to: contactEmail, limit: "10" });
  if (after && z.uuid().safeParse(after).success) params.set("after", after);
  const page = z.object({ data: z.array(z.unknown()), has_more: z.boolean() }).parse(await receive("?" + params));
  // One malformed item must not hide the rest of the mailbox.
  const items = page.data.flatMap(item => {
    const parsed = metadata.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
  return { messages: items.filter(forContact), next: page.has_more ? items.at(-1)?.id : undefined };
}

export async function readReceived(id: string) {
  const item = received.parse(await receive("/" + z.uuid().parse(id)));
  if (item.id !== id || !forContact(item)) throw new Error("Correo no disponible");
  return {
    id, nombre: item.from, email: email.parse(address(item.from)), ruta: item.subject || "Sin asunto",
    mensaje: item.text || item.html?.replace(/<[^>]*>/g, " ") || "Sin contenido de texto.",
    createdAt: item.created_at, messageId: item.message_id,
  };
}

// The reply form should send a stable nonce per draft (rotated after a
// confirmed send): retrying the same attempt reuses the provider idempotency
// key, while deliberately sending the same text again uses a new nonce and
// is not swallowed as a duplicate. Without a nonce the previous
// content-derived key is kept.
export const replySchema = z.object({
  kind: z.enum(["web", "mail"]), id: z.uuid(), text: z.string().trim().min(1).max(5000),
  nonce: z.uuid().optional(),
});
type Reply = z.infer<typeof replySchema>;

export async function sentReplies(kind: Reply["kind"], id: string) {
  const keys = await privateRecords("replies/" + kind + "-" + z.uuid().parse(id));
  const replies = await Promise.all(keys.slice(0, 20).map(async key => {
    try {
      return z.object({ text: z.string(), createdAt: z.string() })
        .parse(JSON.parse((await privateFile(key)).toString("utf8")));
    } catch {
      // A corrupt saved copy must not hide the rest of the history.
      console.warn("Respuesta guardada ilegible; se omite:", key);
      return null;
    }
  }));
  return replies.filter((reply): reply is { text: string; createdAt: string } => reply !== null);
}

async function readWeb(id: string) {
  const key = (await privateRecords("messages")).find(name => name.endsWith("-" + id + ".json"));
  if (!key) throw new Error("Consulta no disponible");
  const message = z.object({ id: z.literal(id), email, ruta: z.string() })
    .parse(JSON.parse((await privateFile(key)).toString("utf8")));
  return { ...message, messageId: null };
}

export async function replyToMessage({ kind, id, text, nonce }: Reply) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || (process.env.VERCEL && process.env.VERCEL_ENV !== "production")) throw new Error("Envío desactivado");
  // Resolve the recipient from the original message. The client cannot choose an address.
  const source = kind === "web" ? await readWeb(id) : await readReceived(id);
  const subject = source.ruta.replace(/[\r\n]/g, " ").slice(0, 180);
  const reference = source.messageId && /^<[^<>\s]{1,250}>$/.test(source.messageId) ? source.messageId : null;
  const key = createHash("sha256")
    .update(JSON.stringify(nonce ? [kind, id, nonce] : [kind, id, text])).digest("hex");
  const response = await fetch(base, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000),
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json", "Idempotency-Key": "reply-" + key },
    body: JSON.stringify({
      from: "Liberty en ruta <" + contactEmail + ">", to: [source.email], reply_to: contactEmail,
      subject: /^re:/i.test(subject) ? subject : "Re: " + subject, text,
      ...(reference ? { headers: { "In-Reply-To": reference, References: reference } } : {}),
    }),
  });
  if (!response.ok) throw new Error("Envío no confirmado");
  const sent = z.object({ id: z.uuid() }).parse(await response.json());
  const createdAt = new Date().toISOString();
  const directory = "replies/" + kind + "-" + id;
  try {
    if (!(await privateRecords(directory)).some(name => name.endsWith(sent.id + ".json"))) {
      await savePrivate(directory + "/" + Date.now() + "-" + sent.id + ".json", JSON.stringify({ text, createdAt }), "application/json");
    }
    return { saved: true };
  } catch {
    return { saved: false };
  }
}
