import { memberEmail } from "@/lib/admin-auth";
import { provision, testPassword } from "@/test-support/member";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/admin/login/route";
import { POST as logout } from "@/app/api/admin/logout/route";
import { POST as publish } from "@/app/api/admin/stories/route";
import { clearLoginAttempts, isMember, sessionCookie } from "@/lib/admin-auth";
import nextConfig from "@/next.config";
import { approve, challenge, exchange, mailbox } from "@/test-support/upload";
import type { Story } from "@/lib/stories";

// Publishing now checks the catalogue for duplicates via getStories(),
// which calls connection() to opt into dynamic rendering. Outside a Next
// request that throws and the route answers 500, so stub it like
// stories.test.ts and story-edit.test.ts do.
vi.mock("next/server", async importOriginal => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: async () => {},
}));

const origin = "https://viaje.test";
const username = memberEmail;
const password = testPassword;
const photo = await readFile("resources/stitch_visual_storytelling_landing_page/captura_de_pantalla_2026_12_17_a_las_20_dd1d0e.png/screen.png");
let directory: string;
let now = Date.now();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now += 20 * 60_000);
  directory = await mkdtemp(path.join(tmpdir(), "liberty-admin-"));
  vi.stubEnv("LIBERTY_DATA_DIR", directory);
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", undefined);
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  await provision();
  clearLoginAttempts(new Headers());
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

async function request(endpoint: string, body = new FormData(), cookie = "", source = origin) {
  const request = new NextRequest(`${origin}/api/admin/${endpoint}`, {
    method: "POST", headers: { origin: source, cookie }, body,
  });
  const bytes = await request.clone().arrayBuffer();
  request.headers.set("content-length", String(bytes.byteLength));
  return request;
}

function credentials(value = password) {
  const form = new FormData();
  form.set("username", username);
  form.set("password", value);
  return form;
}

async function memberCookie() {
  const response = await login(await request("login", credentials()));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const session = response.cookies.get(sessionCookie.name);
  expect(session).toMatchObject({ httpOnly: true, sameSite: "lax", maxAge: sessionCookie.maxAge });
  return `${sessionCookie.name}=${session!.value}`;
}

function submission(valid = true) {
  const form = new FormData();
  form.set("title", "Viaje de prueba");
  form.set("summary", "El viaje de ida y vuelta.");
  form.set("location", "Cádiz");
  form.set("region", "Andalucía");
  form.set("date", "2010-01-01");
  form.append("photos", new File([photo], "a.png", { type: "image/png" }));
  form.append("photos", new File([valid ? photo : "texto"], "b.png", { type: "image/png" }));
  form.append("alt", "Ida");
  form.append("alt", "Vuelta");
  return form;
}

it("impide acceder sin configuración y limita los intentos fallidos", { timeout: 20_000 }, async () => {
  for (let i = 0; i < 8; i++) {
    const response = await login(await request("login", credentials(randomUUID())));
    expect(response.status).toBe(401);
    expect(response.headers.has("set-cookie")).toBe(false);
  }
  expect((await login(await request("login", credentials()))).status).toBe(429);
  vi.stubEnv("ADMIN_SESSION_SECRET", undefined);
  expect((await login(await request("login", credentials()))).status).toBe(503);
});

it("renueva la sesión pasada la mitad de su vida y rechaza renovar sin sesión", async () => {
  const cookie = await memberCookie();
  const renew = () => {
    const form = new FormData();
    form.set("action", "renew");
    return request("login", form, cookie).then(login);
  };
  const fresh = await renew();
  expect(fresh.status).toBe(200);
  expect(fresh.headers.has("set-cookie")).toBe(false);

  vi.setSystemTime(now + sessionCookie.maxAge * 500 + 1_000);
  const renewed = await renew();
  expect(renewed.status).toBe(200);
  const session = renewed.cookies.get(sessionCookie.name);
  expect(session).toMatchObject({ httpOnly: true, sameSite: "lax", maxAge: sessionCookie.maxAge });
  expect(await isMember(session!.value)).toBe(true);
  expect(session!.value).not.toBe(cookie.split("=")[1]);

  const renewForm = () => {
    const form = new FormData();
    form.set("action", "renew");
    return form;
  };
  expect((await login(await request("login", renewForm()))).status).toBe(401);
  expect((await login(await request("login", renewForm(), cookie, "https://otra.test"))).status).toBe(403);
});

it("las cabeceras protegen /admin sin bloquear reCAPTCHA, mapas ni Instagram", async () => {
  const rules = await nextConfig.headers!();
  const bySource = new Map(rules.map(rule => [rule.source, new Map(rule.headers.map(h => [h.key, h.value]))]));
  const admin = bySource.get("/admin/:path*")!;
  expect(admin.get("Cache-Control")).toBe("private, no-store");
  expect(admin.get("X-Frame-Options")).toBe("DENY");
  expect(admin.get("Referrer-Policy")).toBe("no-referrer");
  expect(bySource.get("/api/admin/:path*")!.get("Cache-Control")).toBe("private, no-store");

  const publicHeaders = bySource.get("/:path*")!;
  expect(publicHeaders.has("Cache-Control")).toBe(false);
  expect(publicHeaders.get("X-Content-Type-Options")).toBe("nosniff");
  expect(publicHeaders.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  const csp = publicHeaders.get("Content-Security-Policy")!;
  // No resource directives: Google reCAPTCHA, OSM tiles and Instagram
  // images keep loading exactly as before.
  expect(csp).not.toMatch(/script-src|img-src|frame-src|connect-src|style-src|font-src/);
  expect(csp).toContain("frame-ancestors 'self'");
  // Private rules come later so they override the public ones on /admin.
  expect(rules.map(rule => rule.source)).toEqual(["/:path*", "/api/admin/:path*", "/admin/:path*"]);
});

it("rechaza los tres POST externos y las publicaciones sin sesión válida", async () => {
  const other = "https://otra.test";
  const cookie = await memberCookie();
  expect((await login(await request("login", credentials(), "", other))).status).toBe(403);
  expect((await logout(await request("logout", undefined, cookie, other))).status).toBe(403);
  expect((await publish(await request("stories", submission(), cookie, other))).status).toBe(403);
  expect((await publish(await request("stories", submission()))).status).toBe(401);
  expect((await publish(await request("stories", submission(), cookie + "x"))).status).toBe(401);
  expect(await readdir(directory)).toEqual(["auth"]);
});

it("descarta la portada si la segunda imagen declarada PNG contiene texto", async () => {
  const form = submission(false);
  const response = await publish(await approve(await request("stories", form, await memberCookie()), form));
  expect(response.status).toBe(400);
  expect(await readdir(path.join(directory, "photos"))).toEqual([]);
  expect(await readdir(directory)).not.toContain("stories");
});

it("publica dos fotografías y elimina la cookie al cerrar la sesión", async () => {
  const cookie = await memberCookie();
  const form = submission();
  const response = await publish(await approve(await request("stories", form, cookie), form));
  expect(response.status).toBe(201);
  const { slug } = await response.json();
  expect(slug).toMatch(/^viaje-de-prueba-[a-f0-9]{8}$/);
  const story: Story = JSON.parse(await readFile(path.join(directory, "stories", slug + ".json"), "utf8"));
  expect(story.photos.map(({ alt }) => alt)).toEqual(["Ida", "Vuelta"]);
  expect(story.source).toBe("");
  expect(story.coordinates).toBeNull();
  const files = await readdir(path.join(directory, "photos"));
  expect(files).toHaveLength(2);
  for (const file of files) {
    expect(story.photos.some(({ url }) => url === "/api/photos/" + file)).toBe(true);
    const bytes = await readFile(path.join(directory, "photos", file));
    expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
  }
  const exit = await logout(await request("logout", undefined, cookie));
  expect(exit.status).toBe(200);
  expect(exit.cookies.get(sessionCookie.name)).toMatchObject({ value: "", maxAge: 0 });
});

it("exige sesión, origen y correo configurado y bloquea la subida sin aprobación", async () => {
  const cookie = await memberCookie();
  vi.stubEnv("ADMIN_RECOVERY_EMAIL", undefined);
  expect((await exchange(cookie, { action: "send" })).status).toBe(503);
  mailbox();
  expect((await exchange("", { action: "send" })).status).toBe(401);
  expect((await exchange(cookie, { action: "send" }, "https://otra.test")).status).toBe(403);
  expect((await publish(await request("stories", submission(), cookie))).status).toBe(403);
  expect(await readdir(directory)).toEqual(["auth"]);
});

it("limita reenvíos e intentos y rechaza el código desde otra sesión", async () => {
  const cookie = await memberCookie();
  const read = mailbox();
  const form = submission();
  const id = await challenge(cookie, form);
  const retry = await exchange(cookie, { action: "send", operation: "create", count: "2", fingerprint: "a".repeat(64) });
  expect(retry.status).toBe(429);
  const fields = { action: "verify", id, code: read() };
  expect((await exchange(await memberCookie(), fields)).status).toBe(403);
  for (let i = 0; i < 5; i++) {
    const result = await exchange(cookie, { ...fields, code: fields.code === "000000" ? "000001" : "000000" });
    expect(result.status).toBe(403);
    if (i === 4) expect((await result.json()).error).toContain("agotado");
  }
  expect((await exchange(cookie, fields)).status).toBe(403);
  vi.setSystemTime(now + 61_000);
  const next = await challenge(cookie, form);
  expect((await exchange(cookie, fields)).status).toBe(403);
  vi.setSystemTime(now + 12 * 60_000);
  expect((await exchange(cookie, { ...fields, id: next, code: read() })).status).toBe(403);
});

it("vincula el permiso a los archivos, al texto y a la sesión y solo lo consume una vez", async () => {
  const cookie = await memberCookie();
  const form = submission();
  const original = await approve(await request("stories", form, cookie), form);
  async function repeat(body: FormData, member = cookie) {
    const copy = await request("stories", body, member);
    copy.headers.set("x-upload-approval", original.headers.get("x-upload-approval")!);
    return publish(copy);
  }
  const changed = submission();
  changed.set("title", "Otra ruta");
  expect((await repeat(changed)).status).toBe(403);
  expect((await repeat(submission(false))).status).toBe(403);
  expect((await repeat(form, await memberCookie())).status).toBe(403);
  expect(await readdir(directory)).toEqual(["auth"]);
  const results = await Promise.all([publish(original), repeat(form)]);
  expect(results.filter(result => result.status === 201)).toHaveLength(1);
  expect((await repeat(form)).status).toBe(403);
  expect(await readdir(path.join(directory, "photos"))).toHaveLength(2);
});

it("caduca la autorización aunque el código se haya validado", async () => {
  const cookie = await memberCookie();
  const form = submission();
  const approved = await approve(await request("stories", form, cookie), form);
  vi.setSystemTime(now + 121_000);
  expect((await publish(approved)).status).toBe(403);
  expect(await readdir(directory)).toEqual(["auth"]);
});

it("bloquea un envío si falla el proveedor y rechaza autorizaciones inventadas", async () => {
  const cookie = await memberCookie();
  mailbox();
  vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }));
  const result = await exchange(cookie, {
    action: "send", operation: "create", count: "2", fingerprint: "a".repeat(64),
  });
  expect(result.status).toBe(503);
  expect(await result.json()).toEqual({ error: expect.any(String) });
  const denied = await request("stories", submission(), cookie);
  denied.headers.set("x-upload-approval", "a".repeat(64));
  expect((await publish(denied)).status).toBe(403);
  expect(await readdir(directory)).toEqual(["auth"]);
});

it("rechaza un permiso solicitado para editar cuando se pretende crear otra historia", async () => {
  const cookie = await memberCookie();
  const form = submission();
  const approved = await approve(await request("stories", form, cookie), form, "edit");
  expect((await publish(approved)).status).toBe(403);
  expect(await readdir(directory)).toEqual(["auth"]);
});

it("reCAPTCHA impide crear la sesión incluso con credenciales correctas si falta el token", async () => {
  vi.stubEnv("RECAPTCHA_SITE_KEY", "local-test");
  vi.stubEnv("RECAPTCHA_PROJECT_ID", "travel-test");
  vi.stubEnv("RECAPTCHA_API_KEY", "private-test");
  const network = vi.fn(async () => Response.json({}));
  vi.stubGlobal("fetch", network);
  const response = await login(await request("login", credentials()));
  expect(response.status).toBe(403);
  expect(response.headers.has("set-cookie")).toBe(false);
  expect((await response.json()).error).toMatch(/No se pudo cargar la verificación/);
  expect(network).not.toHaveBeenCalled();
});
