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
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(async () => {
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

it("bloquea el sexto envío durante un minuto y pagina del más reciente al más antiguo", async () => {
  const start = Date.UTC(2026, 8, 1);
  const send = async (n: number) => submitDraft({ ...draft, ruta: "Ruta " + n });
  for (let n = 0; n < 5; n++) {
    vi.setSystemTime(start + n);
    await send(n);
  }
  vi.setSystemTime(start + 59_999);
  await expect(send(99)).rejects.toThrow("Demasiados envíos");
  for (let n = 5; n < 11; n++) {
    vi.setSystemTime(start + (n - 4) * 60_000);
    await send(n);
  }
  const first = await getInbox(1);
  expect(first.more).toBe(true);
  expect(first.messages).toHaveLength(10);
  expect(first.messages[0]).toMatchObject({ ruta: "Ruta 10", attached: false });
  expect(await getInbox(2)).toEqual({ more: false, messages: [expect.objectContaining({ ruta: "Ruta 0" })] });
});
