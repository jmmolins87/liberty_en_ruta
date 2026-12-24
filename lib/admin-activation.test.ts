import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/admin/activate/route";
import { adminMailConfig } from "@/lib/admin-mail";
import { isMember, memberEmail, sessionCookie, sessionRole, signIn } from "@/lib/admin-auth";

const origin = "https://viaje.test";
let directory: string;
let time = Date.now();
const password = randomUUID();
const fetchMail = vi.fn<typeof fetch>();
const email = "gift@example.test";
const request = { action: "request", email };
const activate = { action: "activate", password, confirm: password, username: "otro@example.test" };

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "liberty-activation-"));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(time += 2 * 3_600_000);
  vi.stubEnv("LIBERTY_DATA_DIR", directory);
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("ADMIN_DEMO_ENABLED", "true");
  vi.stubEnv("ADMIN_SITE_URL", origin);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  vi.stubEnv("ADMIN_RECOVERY_EMAIL", memberEmail);
  vi.stubEnv("ADMIN_ACTIVATION_EMAIL", email);
  vi.stubEnv("ADMIN_MAIL_FROM", "correo@example.test");
  vi.stubEnv("RESEND_API_KEY", randomUUID());
  // Fetch is mocked throughout: no real mail is ever sent in tests.
  vi.stubGlobal("fetch", fetchMail.mockReset().mockResolvedValue(Response.json({ id: randomUUID() })));
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

async function submit(data: Record<string, string>, cookie = "", source = origin) {
  const form = new FormData();
  for (const [field, value] of Object.entries(data)) form.set(field, value);
  const req = new NextRequest(origin + "/api/admin/activate", {
    method: "POST", headers: { origin: source, cookie }, body: form,
  });
  req.headers.set("content-length", String((await req.clone().arrayBuffer()).byteLength));
  return POST(req);
}

async function start() {
  const response = await submit(request);
  expect(response.status).toBe(200);
  const browser = response.cookies.getAll()[0];
  expect(browser).toMatchObject({ httpOnly: true, maxAge: 600, sameSite: "lax" });
  const mail = JSON.parse(String(fetchMail.mock.lastCall![1]?.body));
  expect(mail.to).toEqual([email]);
  expect(mail.text).not.toContain(password);
  expect(mail.text).not.toContain("https://");
  const code = mail.text.match(/\b[0-9]{6}\b/)[0] as string;
  const entries = JSON.parse(await readFile(path.join(directory, "auth", "activation-codes.json"), "utf8"));
  expect(entries.at(-1)).toEqual({ browser: expect.stringMatching(/^[a-f0-9]{64}$/),
    proof: expect.stringMatching(/^[a-f0-9]{64}$/), attempts: 5, sentAt: Date.now() });
  for (const value of [password, email, browser.value]) expect(JSON.stringify(entries)).not.toContain(value);
  return { proof: { ...activate, code }, cookie: browser.name + "=" + browser.value };
}

it("solo envía al correo invitado y no revela la dirección ni admite un destinatario alternativo", async () => {
  expect((await submit(request, "", "https://otra.test")).status).toBe(403);
  expect((await submit({ ...request, email: "mal" })).status).toBe(400);
  for (const other of [memberEmail, "gift+extra@example.test", "otra@example.test"]) {
    const response = await submit({ ...request, email: other });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  }
  expect(fetchMail).not.toHaveBeenCalled();
  vi.stubEnv("ADMIN_ACTIVATION_EMAIL", undefined);
  expect((await submit(request)).status).toBe(503);
  expect(fetchMail).not.toHaveBeenCalled();
});

it("consume una sola vez, revoca la demo, inicia sesión y reserva los correos posteriores a Liberty y al personal", async () => {
  const demo = (await signIn("demo", "demo"))!;
  expect(await sessionRole(demo)).toBe("demo");
  expect(await isMember(demo)).toBe(false);
  const { proof, cookie } = await start();
  expect(await signIn(memberEmail, password)).toBeNull();
  expect((await submit(proof)).status).toBe(403);
  expect((await submit({ ...proof, confirm: randomUUID() }, cookie)).status).toBe(400);
  expect((await submit({ ...proof, password: "corta", confirm: "corta" }, cookie)).status).toBe(400);
  const results = await Promise.all([submit(proof, cookie), submit(proof, cookie)]);
  expect(results.filter(result => result.ok)).toHaveLength(1);
  const session = results.find(result => result.ok)!.cookies.get(sessionCookie.name);
  expect(session).toMatchObject({ httpOnly: true, sameSite: "lax" });
  expect(await isMember(session!.value)).toBe(true);
  expect((await submit(proof, cookie)).status).toBe(409);
  expect((await submit(request)).status).toBe(409);
  expect(fetchMail).toHaveBeenCalledTimes(1);
  expect(await sessionRole(demo)).toBeNull();
  expect(await signIn("demo", "demo")).toBeNull();
  expect(await signIn(email, password)).toBeNull();
  expect(await signIn(activate.username, password)).toBeNull();
  expect(await isMember((await signIn(memberEmail, password))!)).toBe(true);
  expect(adminMailConfig()?.email).toBe(memberEmail);
  expect(adminMailConfig()?.emails).toEqual([memberEmail, email]);
  vi.stubEnv("ADMIN_RECOVERY_EMAIL", email);
  expect(adminMailConfig()).toBeNull();
});

it("acepta el código con espacios y guarda la contraseña recortada", async () => {
  const { proof, cookie } = await start();
  const spaced = proof.code.slice(0, 3) + " " + proof.code.slice(3);
  const response = await submit(
    { ...proof, code: spaced, password: "  " + password + "  ", confirm: password }, cookie);
  expect(response.status).toBe(200);
  expect(await isMember(response.cookies.get(sessionCookie.name)!.value)).toBe(true);
  expect(await signIn(memberEmail, password)).toBeTruthy();
});

it("el enfriamiento de reenvío es por navegador y conserva el código vigente", async () => {
  const first = await start();
  // Same browser within a minute: answered as success, no second mail, and
  // the code already in her inbox stays valid.
  const resent = await submit(request, first.cookie);
  expect(resent.status).toBe(200);
  expect(fetchMail).toHaveBeenCalledTimes(1);
  vi.setSystemTime(time + 61_000);
  const second = await start();
  vi.setSystemTime(time + 600_000);
  expect((await submit(first.proof, first.cookie)).status).toBe(403);
  expect((await submit(second.proof, second.cookie)).status).toBe(200);
});

it("una petición inmediata desde otro dispositivo no bloquea ni sustituye el código del regalo", async () => {
  const first = await start();
  await start();
  expect(fetchMail).toHaveBeenCalledTimes(2);
  expect((await submit(first.proof, first.cookie)).status).toBe(200);
});

it("un reenvío con el correo mal tecleado no deja huérfano el código ya enviado", async () => {
  const { proof, cookie } = await start();
  vi.setSystemTime(time + 61_000);
  const mistyped = await submit({ action: "request", email: "otra@example.test" }, cookie);
  expect(mistyped.status).toBe(200);
  expect(mistyped.cookies.getAll()).toHaveLength(0);
  expect(fetchMail).toHaveBeenCalledTimes(1);
  expect((await submit(proof, cookie)).status).toBe(200);
});

it("exige reCAPTCHA de activación cuando está configurado", async () => {
  vi.stubEnv("RECAPTCHA_SITE_KEY", "public-test");
  vi.stubEnv("RECAPTCHA_PROJECT_ID", "travel-test");
  vi.stubEnv("RECAPTCHA_API_KEY", "private-test");
  fetchMail.mockImplementation(async input => String(input).includes("recaptchaenterprise")
    ? Response.json({
        tokenProperties: { valid: true, hostname: "viaje.test", action: "ACTIVATE" },
        riskAnalysis: { score: 0.9 },
      })
    : Response.json({ id: randomUUID() }));

  const missing = await submit(request);
  expect(missing.status).toBe(403);
  expect((await missing.json()).error).toMatch(/verificación de seguridad/);

  const accepted = await submit({ ...request, recaptcha: "token-de-prueba" });
  expect(accepted.status).toBe(200);
  const google = fetchMail.mock.calls.find(([url]) => String(url).includes("recaptchaenterprise"));
  expect(JSON.parse(String(google![1]?.body)).event.expectedAction).toBe("ACTIVATE");
});

it("bloquea el código tras cinco fallos", async () => {
  const { proof, cookie } = await start();
  const code = proof.code === "000000" ? "000001" : "000000";
  for (let i = 0; i < 5; i++) expect((await submit({ ...proof, code }, cookie)).status).toBe(403);
  expect((await submit(proof, cookie)).status).toBe(403);
  expect(await signIn(memberEmail, password)).toBeNull();
});

it("no activa la cuenta si Resend rechaza el mensaje", async () => {
  fetchMail.mockResolvedValue(new Response(null, { status: 500 }));
  const result = await submit(request);
  expect(result.status).toBe(503);
  expect(result.cookies.getAll()).toHaveLength(0);
  expect(await signIn(memberEmail, password)).toBeNull();
});
