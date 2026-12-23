import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/admin/reply/route";
import { memberEmail, sessionCookie, signIn } from "@/lib/admin-auth";
import { readReceived, receivedList, sentReplies } from "@/lib/contact-mail";
import { contactEmail } from "@/lib/features";
import { provision, testPassword } from "@/test-support/member";

const blob = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), list: vi.fn() }));
vi.mock("@vercel/blob", () => blob);
const files = new Map<string, string>();
const sender = "reader@example.test";
const from = "Lector <" + sender + ">";
const item = {
  id: randomUUID(), from, to: [contactEmail], subject: "Ruta por Teruel", message_id: "<web@example.test>",
  created_at: "2026-03-05T00:00:00Z", text: "¿Por dónde empezamos?",
};
const privateMail = { ...item, id: randomUUID(), to: [memberEmail] };
const send = vi.fn();
const sentHeaders: Record<string, string>[] = [];
let cookie = "";
const origin = "https://viaje.test";

beforeEach(async () => {
  vi.clearAllMocks();
  sentHeaders.length = 0;
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("INBOX_READ_WRITE_TOKEN", randomUUID());
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  vi.stubEnv("RESEND_RECEIVING_API_KEY", randomUUID());
  vi.stubEnv("RESEND_API_KEY", randomUUID());
  files.clear();
  blob.put.mockImplementation(async (name: string, value: string) => files.set(name, value));
  blob.get.mockImplementation(async (name: string) => !files.has(name) ? null : {
    stream: new Response(files.get(name)).body, blob: { etag: "current" },
  });
  blob.list.mockImplementation(async ({ prefix }: { prefix: string }) => ({
    blobs: [...files.keys()].filter(name => name.startsWith(prefix)).map(pathname => ({ pathname })),
  }));
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    expect(url.origin).toBe("https://api.resend.com");
    if (url.pathname === "/emails/receiving") {
      expect(url.searchParams.get("to")).toBe(contactEmail);
      return Response.json({ data: [item, privateMail, { id: "corrupto" }], has_more: false });
    }
    if (url.pathname.startsWith("/emails/receiving/")) {
      return Response.json(url.pathname.endsWith(item.id) ? item : privateMail);
    }
    expect(init?.method).toBe("POST");
    sentHeaders.push(init?.headers as Record<string, string>);
    return send(JSON.parse(String(init?.body)));
  });
  // A fresh Response per send: reusing one mockResolvedValue body makes the
  // second reply fail reading an already-consumed body.
  send.mockImplementation(async () => Response.json({ id: randomUUID() }));
  await provision();
  cookie = sessionCookie.name + "=" + await signIn(memberEmail, testPassword);
});

afterEach(() => vi.unstubAllGlobals());

async function reply(id: string, kind = "mail", session = cookie, source = origin, nonce?: string) {
  const body = new FormData();
  body.set("id", id);
  body.set("kind", kind);
  body.set("email", "otro@example.test");
  body.set("text", "Empezad por el centro.");
  if (nonce) body.set("nonce", nonce);
  const req = new NextRequest(origin + "/api/admin/reply", { method: "POST", headers: { cookie: session, origin: source }, body });
  req.headers.set("content-length", String((await req.clone().arrayBuffer()).byteLength));
  return POST(req);
}

it("filtra otros buzones incluso al abrir un mensaje por su identificador", async () => {
  expect((await receivedList()).messages.map(mail => mail.id)).toEqual([item.id]);
  expect((await readReceived(item.id)).mensaje).toBe(item.text);
  await expect(readReceived(privateMail.id)).rejects.toThrow();
  expect((await reply(privateMail.id)).status).toBe(502);
  expect(send).not.toHaveBeenCalled();
});

it("responde dentro del hilo desde hola al remitente real y conserva copia privada", async () => {
  expect(await (await reply(item.id)).json()).toEqual({ saved: true });
  expect(send).toHaveBeenCalledWith(expect.objectContaining({
    from: "Liberty en ruta <hola@libertyenruta.com>", to: [sender], reply_to: contactEmail,
    headers: { "In-Reply-To": item.message_id, References: item.message_id },
  }));
  expect(await sentReplies("mail", item.id)).toMatchObject([{ text: "Empezad por el centro." }]);
});

it("el nonce distingue un reintento de una respuesta repetida a propósito", async () => {
  const first = randomUUID();
  expect((await reply(item.id, "mail", cookie, origin, first)).ok).toBe(true);
  // Same nonce: same provider idempotency key, so a retry is deduplicated.
  expect((await reply(item.id, "mail", cookie, origin, first)).ok).toBe(true);
  expect(sentHeaders[1]["Idempotency-Key"]).toBe(sentHeaders[0]["Idempotency-Key"]);
  // New nonce with the same text: a deliberate second reply, not a duplicate.
  expect((await reply(item.id, "mail", cookie, origin, randomUUID())).ok).toBe(true);
  expect(sentHeaders[2]["Idempotency-Key"]).not.toBe(sentHeaders[0]["Idempotency-Key"]);
  expect((await reply(item.id, "mail", cookie, origin, "no-es-uuid")).status).toBe(400);
});

it("una copia guardada corrupta no oculta el resto del historial de respuestas", async () => {
  expect((await reply(item.id)).ok).toBe(true);
  files.set("replies/mail-" + item.id + "/999-corrupta.json", "{corrupto");
  expect(await sentReplies("mail", item.id)).toMatchObject([{ text: "Empezad por el centro." }]);
});

it("protege las respuestas de la web y evita guardarlas como enviadas si falla el proveedor", async () => {
  files.set("messages/100-" + item.id + ".json", JSON.stringify({ id: item.id, email: sender, ruta: "Pregunta" }));
  expect((await reply(item.id, "web", "")).status).toBe(401);
  expect((await reply(item.id, "web", cookie, "https://otro.test")).status).toBe(403);
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValueOnce(new Response(null, { status: 500 }));
  expect((await reply(item.id, "web")).status).toBe(502);
  expect(await sentReplies("web", item.id)).toEqual([]);
  expect((await reply(item.id, "web")).ok).toBe(true);
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: [sender], subject: "Re: Pregunta" }));
});
