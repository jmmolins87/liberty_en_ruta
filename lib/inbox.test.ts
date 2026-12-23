import { memberEmail } from "@/lib/admin-auth";
import { provision, testPassword } from "@/test-support/member";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/admin/adjuntos/[id]/route";
import { sessionCookie, signIn } from "@/lib/admin-auth";

const draft = {
  tipo: "Consulta general", nombre: "Lector", email: "lector@example.test",
  ruta: "Ruta de prueba", mensaje: "¿Por dónde empiezo?",
};
const bytes = await sharp({ create: { width: 4, height: 3, channels: 3, background: "blue" } }).png().toBuffer();
const photo = new File([bytes], "paisaje.png", { type: "image/png" });
let directory: string;
let submitDraft: typeof import("@/lib/inbox").submitDraft;
let getInbox: typeof import("@/lib/inbox").getInbox;

beforeEach(async () => {
  // Limitar las cuotas de envío a cada escenario.
  vi.resetModules();
  ({ getInbox, submitDraft } = await import("@/lib/inbox"));
  directory = await mkdtemp(path.join(tmpdir(), "liberty-inbox-"));
  vi.stubEnv("LIBERTY_DATA_DIR", directory);
  vi.stubEnv("INBOX_READ_WRITE_TOKEN", undefined);
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("NODE_ENV", "test");
  // Sin clave de envío por defecto: ningún test manda correo real.
  vi.stubEnv("RESEND_API_KEY", undefined);
  vi.stubEnv("CONTACT_NOTIFY_ENABLED", undefined);
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  await rm(directory, { recursive: true, force: true });
});

it("retira la foto privada si no puede guardarse el mensaje", async () => {
  vi.setSystemTime(new Date("2026-03-01"));
  await writeFile(path.join(directory, "messages"), "");
  await expect(submitDraft(draft, photo)).rejects.toMatchObject({ code: "EEXIST" });
  expect(await readdir(path.join(directory, "attachments"))).toEqual([]);
});

it("sólo entrega la foto asociada al mensaje a miembros y prohíbe almacenarla en caché", async () => {
  vi.setSystemTime(new Date("2026-05-01"));
  const username = memberEmail;
  const password = testPassword;
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  await provision();
  expect(await getInbox(1)).toEqual({ messages: [], more: false });
  await submitDraft(draft, photo);
  const { messages } = await getInbox(1);
  expect(messages).toEqual([expect.objectContaining({ ...draft, attached: true })]);
  const { id } = messages[0];
  const request = new NextRequest("https://viaje.test/api/admin/adjuntos/" + id);
  const context = { params: Promise.resolve({ id }) };
  expect((await GET(request, context)).status).toBe(401);
  request.cookies.set(sessionCookie.name, (await signIn(username, password))!);
  const response = await GET(request, context);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("content-type")).toBe("image/webp");
  expect(await sharp(await response.arrayBuffer()).metadata()).toMatchObject({ width: 4, height: 3, format: "webp" });
  expect((await GET(request, { params: Promise.resolve({ id: "../messages" }) })).status).toBe(404);
});

it("bloquea el cuarto envío en diez minutos y pagina del más reciente al más antiguo", async () => {
  const start = Date.UTC(2026, 8, 1);
  // Remitentes distintos: aquí manda el límite por IP (3 cada 10 minutos).
  const send = async (n: number) => submitDraft({ ...draft, email: "lector" + n + "@example.test", ruta: "Ruta " + n });
  for (let n = 0; n < 3; n++) {
    vi.setSystemTime(start + n);
    await send(n);
  }
  vi.setSystemTime(start + 9 * 60_000);
  await expect(send(99)).rejects.toThrow("Demasiados envíos");
  for (let n = 3; n < 11; n++) {
    vi.setSystemTime(start + Math.ceil((n - 2) / 3) * 10 * 60_000 + n);
    await send(n);
  }
  const first = await getInbox(1);
  expect(first.more).toBe(true);
  expect(first.messages).toHaveLength(10);
  expect(first.messages[0]).toMatchObject({ ruta: "Ruta 10", attached: false });
  expect(await getInbox(2)).toEqual({ more: false, messages: [expect.objectContaining({ ruta: "Ruta 0" })] });
});

it("limita también por correo del remitente aunque pase la ventana de IP", async () => {
  const start = Date.UTC(2026, 8, 2);
  for (let n = 0; n < 3; n++) {
    vi.setSystemTime(start + n * 11 * 60_000);
    await submitDraft({ ...draft, email: n % 2 ? "LECTOR@example.test" : draft.email });
  }
  vi.setSystemTime(start + 33 * 60_000);
  await expect(submitDraft(draft)).rejects.toThrow("Demasiados envíos");
  vi.setSystemTime(start + 61 * 60_000);
  await expect(submitDraft(draft)).resolves.toBeUndefined();
});

it("avisa por correo al buzón de contacto solo en producción, con el visitante en reply_to", async () => {
  vi.setSystemTime(new Date("2026-09-03"));
  const send = vi.fn(async () => Response.json({ id: randomUUID() }));
  vi.stubGlobal("fetch", send);
  vi.stubEnv("RESEND_API_KEY", randomUUID());
  // Fuera de producción no se envía nada, aunque haya clave.
  await submitDraft(draft);
  expect(send).not.toHaveBeenCalled();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("ADMIN_MAIL_FROM", "Liberty en ruta <hola@libertyenruta.com>");
  await submitDraft({ ...draft, email: "otra@example.test" });
  expect(send).toHaveBeenCalledTimes(1);
  const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.resend.com/emails");
  const body = JSON.parse(String(init.body));
  expect(body).toMatchObject({
    from: "Liberty en ruta <hola@libertyenruta.com>",
    to: ["hola@libertyenruta.com"],
    reply_to: "otra@example.test",
  });
  expect(body.subject).toContain(draft.ruta);
  expect(body.text).toContain(draft.mensaje);
  expect((init.headers as Record<string, string>)["Idempotency-Key"]).toMatch(/^contact-notify-/);
});

it("si el aviso por correo falla, el mensaje queda guardado y no se pide reenviar", async () => {
  vi.setSystemTime(new Date("2026-09-04"));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("sin red"); }));
  vi.stubEnv("RESEND_API_KEY", randomUUID());
  vi.stubEnv("NODE_ENV", "production");
  await expect(submitDraft(draft)).resolves.toBeUndefined();
  expect((await getInbox(1)).messages).toHaveLength(1);
});

it("CONTACT_NOTIFY_ENABLED=false apaga el aviso sin bloquear el mensaje", async () => {
  vi.setSystemTime(new Date("2026-09-05"));
  const send = vi.fn(async () => Response.json({ id: randomUUID() }));
  vi.stubGlobal("fetch", send);
  vi.stubEnv("RESEND_API_KEY", randomUUID());
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("CONTACT_NOTIFY_ENABLED", "false");
  await submitDraft(draft);
  expect(send).not.toHaveBeenCalled();
  expect((await getInbox(1)).messages).toHaveLength(1);
});
