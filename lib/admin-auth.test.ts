import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { memberEmail, renewSession, sessionRole } from "@/lib/admin-auth";
import { passwordSnapshot, replacePassword } from "@/lib/admin-password";
import { provision, testPassword } from "@/test-support/member";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { adminConfigured, clearLoginAttempts, isMember, loginAllowed, sameOrigin, sessionCookie, signIn } from "./admin-auth";
import { checkForm } from "./admin-response";

const username = memberEmail;
const password = testPassword;

let directory: string;
beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "liberty-auth-"));
  vi.stubEnv("LIBERTY_DATA_DIR", directory);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("ADMIN_LOCAL_DEMO", undefined);
  vi.stubEnv("LIBERTY_ADMIN_USERNAME", undefined);
  vi.stubEnv("LIBERTY_ADMIN_PASSWORD_HASH", undefined);
});

it("solo admite la clave corta si se activa la demo de desarrollo local", async () => {
  const short = "demo";
  vi.stubEnv("NODE_ENV", "development");
  expect(await signIn("demo", short)).toBeNull();
  vi.stubEnv("ADMIN_LOCAL_DEMO", "true");
  expect(await signIn(username, password)).toBeNull();
  const token = await signIn("demo", short);
  expect(await sessionRole(token!)).toBe("demo");
  expect(await isMember(token!)).toBe(false);
  vi.stubEnv("VERCEL", "1");
  expect(adminConfigured()).toBe(false);
  expect(await isMember(token!)).toBe(false);
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(adminConfigured()).toBe(false);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("NODE_ENV", "production");
  expect(await signIn("demo", short)).toBeNull();
  expect(await isMember(token!)).toBe(false);
});

it("limita los envíos de la demo a orígenes locales", () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("ADMIN_LOCAL_DEMO", "true");
  for (const host of ["localhost", "127.0.0.1", "[::1]", "localhost.example.org", "192.168.1.25"]) {
    const origin = "http://" + host + ":3000";
    const request = new Request(origin + "/api/admin/login", { headers: { origin } });
    expect(sameOrigin(request)).toBe(["localhost", "127.0.0.1", "[::1]"].includes(host));
  }
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it("rechaza configuraciones incompletas incluso si el visitante conoce la contraseña", async () => {
  await provision();
  const token = await signIn(username, password);
  vi.stubEnv("ADMIN_SESSION_SECRET", undefined);
  expect(adminConfigured()).toBe(false);
  expect(await signIn(username, password)).toBeNull();
  expect(await isMember(token!)).toBe(false);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID().slice(0, 10));
  expect(adminConfigured()).toBe(false);
});

it("exige ambas credenciales y firma sesiones distintas, opacas y caducables", async () => {
  await provision();
  vi.useFakeTimers({ toFake: ["Date"] });
  expect(adminConfigured()).toBe(true);
  expect(sessionCookie).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  expect(await signIn(username, randomUUID())).toBeNull();
  expect(await signIn(randomUUID(), password)).toBeNull();
  const token = (await signIn(username, password))!;
  expect(await isMember(token)).toBe(true);
  expect(token).not.toContain(password);
  expect(token).not.toBe(await signIn(username, password));
  expect(await isMember(undefined)).toBe(false);
  expect(await isMember(token.slice(1))).toBe(false);
  expect(await isMember(token.slice(0, -1) + (token.endsWith("a") ? "b" : "a"))).toBe(false);
  vi.advanceTimersByTime(sessionCookie.maxAge * 1000 - 1);
  expect(await isMember(token)).toBe(true);
  vi.advanceTimersByTime(1);
  expect(await isMember(token)).toBe(false);
});

it("renueva la sesión solo pasada la mitad de su vida y nunca si caducó o es falsa", async () => {
  await provision();
  vi.useFakeTimers({ toFake: ["Date"] });
  const token = (await signIn(username, password))!;
  expect(await renewSession(token)).toBeNull();
  expect(await renewSession(undefined)).toBeNull();
  expect(await renewSession(token.slice(0, -1) + (token.endsWith("a") ? "b" : "a"))).toBeNull();

  vi.advanceTimersByTime(sessionCookie.maxAge * 500 + 1);
  const renewed = await renewSession(token);
  expect(renewed).toBeTruthy();
  expect(renewed).not.toBe(token);
  expect(await isMember(renewed!)).toBe(true);
  // The previous token keeps working until its own expiry (parallel tabs).
  expect(await isMember(token)).toBe(true);

  vi.advanceTimersByTime(sessionCookie.maxAge * 1000);
  expect(await renewSession(token)).toBeNull();
});

it("la contraseña se recorta al entrar y una antigua con espacios sigue valiendo tal cual", async () => {
  await provision();
  expect(await signIn(username, "  " + password + "  ")).toBeTruthy();
  expect(await signIn("  " + username.toUpperCase() + " ", password)).toBeTruthy();

  const legacy = "  clave-antigua-larga  ";
  await replacePassword(await passwordSnapshot(username), legacy);
  expect(await signIn(username, legacy)).toBeTruthy();
  expect(await signIn(username, "clave-antigua-larga")).toBeNull();
}, 20000);

it("invalida la sesión al rotar el secreto", async () => {
  await provision();
  const token = (await signIn(username, password))!;
  expect(await isMember(token)).toBe(true);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  expect(await isMember(token)).toBe(false);
});

it.each(["ADMIN_USERNAME", "ADMIN_PASSWORD"])("ignora la configuración antigua de %s y no restaura el usuario anterior", async key => {
  vi.stubEnv("ADMIN_USERNAME", "admin");
  vi.stubEnv("ADMIN_PASSWORD", password);
  expect(await signIn("admin", password)).toBeNull();
  vi.stubEnv(key, randomUUID());
  expect(await signIn(process.env.ADMIN_USERNAME!, process.env.ADMIN_PASSWORD!)).toBeNull();
  await provision();
  expect(await signIn(process.env.ADMIN_USERNAME!, process.env.ADMIN_PASSWORD!)).toBeNull();
  expect(await signIn(memberEmail, password)).toBeTruthy();
});

it("el admin de entorno hace CRUD sin consumir la activación ni quitar la demo", async () => {
  const adminPassword = randomUUID();
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(adminPassword, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }).toString("hex");
  vi.stubEnv("ADMIN_DEMO_ENABLED", "true");
  vi.stubEnv("LIBERTY_ADMIN_USERNAME", "admin");
  vi.stubEnv("LIBERTY_ADMIN_PASSWORD_HASH", salt + ":" + hash);

  expect(await signIn("admin", randomUUID())).toBeNull();
  const token = (await signIn(" Admin ", adminPassword))!;
  expect(await sessionRole(token)).toBe("admin");
  // isMember gates every story create/edit/delete route: admin can CRUD.
  expect(await isMember(token)).toBe(true);
  // Gift untouched: demo still signs in and member is not provisioned.
  const demo = (await signIn("demo", "demo"))!;
  expect(await sessionRole(demo)).toBe("demo");
  expect(await isMember(demo)).toBe(false);
  expect(await signIn(username, adminPassword)).toBeNull();

  // Removing/rotating the env hash invalidates admin sessions at once.
  vi.stubEnv("LIBERTY_ADMIN_PASSWORD_HASH", undefined);
  expect(await sessionRole(token)).toBeNull();
  vi.stubEnv("LIBERTY_ADMIN_PASSWORD_HASH", "no-es-un-hash");
  expect(await signIn("admin", adminPassword)).toBeNull();
}, 20000);

it("limita intentos por minuto sin confiar en IP declarada por el navegador", () => {
  vi.useFakeTimers();
  const headers = new Headers();
  clearLoginAttempts(headers);
  for (let i = 0; i < 7; i++) expect(loginAllowed(headers)).toBe(true);
  clearLoginAttempts(headers);
  for (let i = 0; i < 8; i++) expect(loginAllowed(headers)).toBe(true);
  headers.set("x-vercel-forwarded-for", "192.0.2.1");
  expect(loginAllowed(headers)).toBe(false);
  // Renewal has its own budget and does not consume login attempts.
  expect(loginAllowed(headers, "renew")).toBe(true);
  vi.advanceTimersByTime(60_000);
  expect(loginAllowed(headers)).toBe(true);
});

it("exige el mismo protocolo, dominio y puerto para todos los envíos", () => {
  const request = new Request("https://viaje.test:8443/api/admin/login");
  expect(sameOrigin(request)).toBe(false);
  for (const origin of ["null", "https://viaje.test", "http://viaje.test:8443", "https://otro.viaje.test:8443"]) {
    request.headers.set("origin", origin);
    expect(sameOrigin(request)).toBe(false);
  }
  request.headers.set("origin", "https://viaje.test:8443");
  expect(sameOrigin(request)).toBe(true);
  request.headers.set("sec-fetch-site", "cross-site");
  expect(sameOrigin(request)).toBe(false);
});

it("impide analizar cuerpos de tamaño desconocido, excesivo o tipo incorrecto", () => {
  const request = new Request("https://viaje.test/");
  expect(checkForm(request, 50)?.status).toBe(413);
  request.headers.set("content-length", "51");
  expect(checkForm(request, 50)?.status).toBe(413);
  request.headers.set("content-length", "50");
  expect(checkForm(request, 50)?.status).toBe(415);
  request.headers.set("content-type", "multipart/form-data; boundary=a");
  expect(checkForm(request, 50)).toBeNull();
});
