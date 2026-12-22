import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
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

const submissions = new Map<string, number[]>();

export async function submitDraft(draft: Draft, photo?: File): Promise<void> {
  const ip = (process.env.VERCEL === "1" && (await headers()).get("x-vercel-forwarded-for")) || "local";
  const now = Date.now();
  const recent = (submissions.get(ip) ?? []).filter(time => time > now - 60_000);
  if (submissions.size >= 1000) {
    for (const [key, times] of submissions) if (times.at(-1)! <= now - 60_000) submissions.delete(key);
  }
  if (recent.length >= 5 || submissions.size >= 1000) throw new Error("Demasiados envíos");
  submissions.set(ip, [...recent, now]);

  const id = randomUUID();
  const message: Message = { ...draft, id, attached: Boolean(photo), createdAt: new Date(now).toISOString() };
  const attachment = "attachments/" + id + ".webp";
  if (photo) await savePrivate(attachment, (await preparePhoto(photo)).data, "image/webp");
  try {
    await savePrivate("messages/" + now + "-" + id + ".json", JSON.stringify(message), "application/json");
  } catch (error) {
    if (photo) await deletePrivate(attachment);
    throw error;
  }
}

export async function getInbox(page: number) {
  const files = await privateRecords("messages");
  const start = (page - 1) * 10;
  const messages = await Promise.all(files.slice(start, start + 10).map(async key =>
    JSON.parse((await privateFile(key)).toString("utf8")) as Message));
  return { messages, more: start + 10 < files.length };
}
