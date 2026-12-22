import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/admin/login/route";
import { POST as logout } from "@/app/api/admin/logout/route";
import { POST as publish } from "@/app/api/admin/stories/route";
import { clearLoginAttempts, sessionCookie } from "@/lib/admin-auth";
import type { Story } from "@/lib/stories";

const origin = "https://viaje.test";
const username = randomUUID();
const password = randomUUID();
const photo = await readFile("resources/stitch_visual_storytelling_landing_page/captura_de_pantalla_2026_12_17_a_las_20_dd1d0e.png/screen.png");
let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "liberty-admin-"));
  vi.stubEnv("LIBERTY_DATA_DIR", directory);
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", undefined);
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("ADMIN_USERNAME", username);
  vi.stubEnv("ADMIN_PASSWORD", password);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  clearLoginAttempts(new Headers());
});

afterEach(async () => {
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
  expect(session).toMatchObject({ httpOnly: true, sameSite: "strict", maxAge: sessionCookie.maxAge });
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

it("impide acceder sin configuración y limita los intentos fallidos", async () => {
  for (let i = 0; i < 8; i++) {
    const response = await login(await request("login", credentials(randomUUID())));
    expect(response.status).toBe(401);
    expect(response.headers.has("set-cookie")).toBe(false);
  }
  expect((await login(await request("login", credentials()))).status).toBe(429);
  vi.stubEnv("ADMIN_PASSWORD", undefined);
  expect((await login(await request("login", credentials()))).status).toBe(503);
});

it("rechaza los tres POST externos y las publicaciones sin sesión válida", async () => {
  const other = "https://otra.test";
  const cookie = await memberCookie();
  expect((await login(await request("login", credentials(), "", other))).status).toBe(403);
  expect((await logout(await request("logout", undefined, cookie, other))).status).toBe(403);
  expect((await publish(await request("stories", submission(), cookie, other))).status).toBe(403);
  expect((await publish(await request("stories", submission()))).status).toBe(401);
  expect((await publish(await request("stories", submission(), cookie + "x"))).status).toBe(401);
  expect(await readdir(directory)).toEqual([]);
});

it("descarta la portada si la segunda imagen declarada PNG contiene texto", async () => {
  const response = await publish(await request("stories", submission(false), await memberCookie()));
  expect(response.status).toBe(400);
  expect(await readdir(path.join(directory, "photos"))).toEqual([]);
  expect(await readdir(directory)).not.toContain("stories");
});

it("publica dos fotografías y elimina la cookie al cerrar la sesión", async () => {
  const cookie = await memberCookie();
  const response = await publish(await request("stories", submission(), cookie));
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
