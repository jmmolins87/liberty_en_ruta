import { memberEmail } from "@/lib/admin-auth";
import { provision, testPassword, memberData } from "@/test-support/member";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { isMember, sessionCookie, signIn } from "@/lib/admin-auth";
import { recoveryConfig } from "@/lib/admin-recovery";

const blob = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock("@vercel/blob", () => blob);
const origin = "https://ruta.test";
const username = memberEmail;
const original = testPassword;
const email = memberEmail;
const personalEmail = "gift@example.test";
const send = vi.fn<typeof fetch>();
let directory: string;
let POST: typeof import("@/app/api/admin/recovery/route").POST;

beforeEach(async () => {
  vi.resetModules();
  ({ POST } = await import("@/app/api/admin/recovery/route"));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-01T10:00:00Z"));
  directory = await mkdtemp(path.join(tmpdir(), "liberty-recovery-"));
  vi.stubEnv("LIBERTY_DATA_DIR", directory);
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("INBOX_READ_WRITE_TOKEN", undefined);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  vi.stubEnv("ADMIN_SITE_URL", origin);
  vi.stubEnv("ADMIN_RECOVERY_EMAIL", email);
  vi.stubEnv("ADMIN_ACTIVATION_EMAIL", personalEmail);
  vi.stubEnv("ADMIN_MAIL_FROM", "correo@example.test");
  vi.stubEnv("RESEND_API_KEY", randomUUID());
  await provision();
  vi.resetAllMocks();
  vi.stubGlobal("fetch", send.mockResolvedValue(new Response(null, { status: 200 })));
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

async function post(fields: Record<string, string>, source = origin) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  const request = new Request(origin + "/api/admin/recovery", { method: "POST", body, headers: { origin: source } });
  request.headers.set("content-length", String((await request.clone().arrayBuffer()).byteLength));
  return POST(request);
}

async function link() {
  const response = await post({ action: "request", email: "someone@example.test" });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
  expect(response.headers.get("cache-control")).toContain("no-store");
  const [url, init] = send.mock.lastCall!;
  expect(url).toBe("https://api.resend.com/emails");
  const mail = JSON.parse(String(init?.body));
  // The link goes to the account mailbox and to the personal mailbox used
  // for activation, never to an address chosen by the client. Fetch is
  // mocked: nothing is really sent in tests.
  expect(mail.to).toEqual([email, personalEmail]);
  expect(mail.text).toContain(username);
  expect(mail.text).not.toContain(original);
  const address = new URL(mail.text.split("\n\n")[2]);
  expect(address.origin + address.pathname).toBe(origin + "/admin/restablecer");
  expect(address.search).toBe("");
  return address.hash.slice(1);
}

function reset(token: string, password: string = randomUUID(), confirm = password) {
  return post({ action: "reset", token, password, confirm });
}

it("envía a ambos correos, sustituye la clave, cierra las sesiones y consume el enlace", async () => {
  const session = (await signIn(username, original))!;
  const token = await link();
  expect(await link()).toBe(token);
  expect(await isMember(session)).toBe(true);
  const password = randomUUID();
  const response = await reset(token, password);
  expect(response.status).toBe(200);
  expect(response.cookies.get(sessionCookie.name)?.value).toBe("");
  expect(await isMember(session)).toBe(false);
  expect(await signIn(username, original)).toBeNull();
  expect((await reset(token)).status).toBe(400);
  const folder = path.join(directory, "auth");
  const [file] = await readdir(folder);
  const data = await readFile(path.join(folder, file), "utf8");
  expect(data).not.toContain(password);
  expect(data).not.toContain(token);
  await writeFile(path.join(folder, file), "{}");
  await expect(signIn(username, original)).rejects.toThrow();
});

it("solo permite entrar con el usuario correcto y la nueva contraseña recortada", async () => {
  const password = randomUUID();
  expect((await reset(await link(), "  " + password + "  ", password)).status).toBe(200);
  expect(await signIn(randomUUID(), password)).toBeNull();
  expect(await isMember((await signIn(username, password))!)).toBe(true);
  expect(await isMember((await signIn(username, " " + password + " "))!)).toBe(true);
});

it("un correo personal inválido o duplicado no desactiva la recuperación", () => {
  expect(recoveryConfig()?.emails).toEqual([email, personalEmail]);
  vi.stubEnv("ADMIN_ACTIVATION_EMAIL", "no-es-un-correo");
  expect(recoveryConfig()?.emails).toEqual([email]);
  vi.stubEnv("ADMIN_ACTIVATION_EMAIL", email.toUpperCase());
  expect(recoveryConfig()?.emails).toEqual([email]);
  vi.stubEnv("ADMIN_ACTIVATION_EMAIL", undefined);
  expect(recoveryConfig()?.emails).toEqual([email]);
});

it("rechaza contraseñas inválidas, enlaces manipulados, de otro correo o caducados", async () => {
  const token = await link();
  expect((await reset(token, "corta")).status).toBe(400);
  expect((await reset(token, original, randomUUID())).status).toBe(400);
  expect((await reset(token + "x")).status).toBe(400);
  expect((await reset(token.slice(0, -1) + (token.endsWith("a") ? "b" : "a"))).status).toBe(400);
  vi.stubEnv("ADMIN_RECOVERY_EMAIL", "other@example.test");
  expect((await reset(token)).status).toBe(503);
  vi.stubEnv("ADMIN_RECOVERY_EMAIL", email);
  vi.advanceTimersByTime(15 * 60_000);
  expect((await reset(token)).status).toBe(400);
  expect(await signIn(username, original)).toBeTruthy();
});

it("solo permite una escritura concurrente y admite otro restablecimiento posterior", async () => {
  const token = await link();
  const results = await Promise.all([reset(token), reset(token)]);
  expect(results.filter(result => result.ok)).toHaveLength(1);
  const next = await link();
  expect(next).not.toBe(token);
  expect((await reset(next)).status).toBe(200);
});

it("limita los envíos y no acepta orígenes ajenos, errores de correo ni configuración parcial", async () => {
  const action = "request";
  expect((await post({ action }, "https://otra.test")).status).toBe(403);
  vi.stubEnv("ADMIN_SITE_URL", "https://otra.test");
  expect((await post({ action })).status).toBe(403);
  vi.stubEnv("ADMIN_SITE_URL", origin);
  vi.stubEnv("RESEND_API_KEY", undefined);
  expect((await post({ action })).status).toBe(503);
  expect(send).not.toHaveBeenCalled();
  vi.stubEnv("RESEND_API_KEY", randomUUID());
  send.mockResolvedValueOnce(new Response(null, { status: 403 }));
  expect((await post({ action })).status).toBe(503);
  for (let i = 1; i < 8; i++) expect((await post({ action })).status).toBe(200);
  expect((await post({ action })).status).toBe(429);
});

it("exige un almacén privado en producción y usa escrituras condicionales sin caché", async () => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", randomUUID());
  expect(recoveryConfig()).toBeNull();
  expect(await signIn(username, original)).toBeNull();
  const token = randomUUID();
  vi.stubEnv("INBOX_READ_WRITE_TOKEN", token);
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(recoveryConfig()).toBeNull();
  vi.stubEnv("VERCEL_ENV", "production");
  blob.get.mockResolvedValue(null);
  expect((await post({ action: "request" })).status).toBe(503);
  await provision();
  blob.get.mockImplementation(async () => ({ blob: { etag: "v0" }, stream: new Response(memberData).body }));
  expect((await reset(await link())).status).toBe(200);
  expect(blob.get).toHaveBeenCalledWith(expect.stringMatching(/^auth\//), { access: "private", useCache: false, token });
  expect(blob.put).toHaveBeenCalledWith(expect.any(String), expect.any(String),
    expect.objectContaining({ access: "private", token, allowOverwrite: false }));
  const record = blob.put.mock.lastCall![1];
  blob.get.mockImplementation(async () => ({ blob: { etag: "v1" }, stream: new Response(record).body }));
  expect((await reset(await link())).status).toBe(200);
  expect(blob.put).toHaveBeenLastCalledWith(expect.any(String), expect.any(String),
    expect.objectContaining({ access: "private", token, ifMatch: "v1" }));
  blob.get.mockRejectedValue(new Error("offline"));
  await expect(signIn(username, original)).rejects.toThrow();
});
