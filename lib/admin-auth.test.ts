import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { memberEmail, sessionRole } from "@/lib/admin-auth";
import { provision, testPassword } from "@/test-support/member";
import { randomUUID } from "node:crypto";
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
  expect(sessionCookie).toMatchObject({ httpOnly: true, sameSite: "strict", path: "/" });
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

it("limita intentos por minuto sin confiar en IP declarada por el navegador", () => {
  vi.useFakeTimers();
  const headers = new Headers();
  clearLoginAttempts(headers);
  for (let i = 0; i < 7; i++) expect(loginAllowed(headers)).toBe(true);
  clearLoginAttempts(headers);
  for (let i = 0; i < 8; i++) expect(loginAllowed(headers)).toBe(true);
  headers.set("x-vercel-forwarded-for", "192.0.2.1");
  expect(loginAllowed(headers)).toBe(false);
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
