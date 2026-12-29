import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/admin/seed-member/route";
import { isMember, memberEmail, signIn } from "@/lib/admin-auth";

const origin = "https://viaje.test";
const token = randomUUID() + randomUUID();
const password = randomUUID();
let directory: string;
let time = Date.now();

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "liberty-seed-member-"));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(time += 2 * 3_600_000);
  vi.stubEnv("LIBERTY_DATA_DIR", directory);
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  vi.stubEnv("LIBERTY_MEMBER_SEED_TOKEN", token);
  // No mail transport is configured: seeding must never send anything.
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("sin correo"); }));
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

async function submit(data: Record<string, string>, source = origin) {
  const form = new FormData();
  for (const [field, value] of Object.entries(data)) form.set(field, value);
  const req = new NextRequest(origin + "/api/admin/seed-member", {
    method: "POST",
    headers: { origin: source },
    body: form,
  });
  req.headers.set("content-length", String((await req.clone().arrayBuffer()).byteLength));
  return POST(req);
}

const valid = { token, password, confirm: password };

it("crea el miembro sin correo y deja sesión iniciada", async () => {
  const response = await submit(valid);
  expect(response.status).toBe(200);
  const cookie = response.cookies.getAll()[0];
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "lax" });
  expect(await isMember(cookie.value)).toBe(true);
  expect(await signIn(memberEmail, password)).toBeTruthy();
  const { createHash } = await import("node:crypto");
  const key = "member-" + createHash("sha256").update(memberEmail).digest("hex") + ".json";
  const stored = await readFile(path.join(directory, "auth", key), "utf8");
  expect(stored).not.toContain(password);
  expect(stored).not.toContain(token);
});

it("rechaza token incorrecto, origen ajeno y contraseñas que no coinciden", async () => {
  expect((await submit({ ...valid, token: randomUUID() + randomUUID() })).status).toBe(403);
  expect((await submit(valid, "https://otra.test")).status).toBe(403);
  expect((await submit({ ...valid, confirm: randomUUID() })).status).toBe(400);
  expect((await submit({ ...valid, password: "corta", confirm: "corta" })).status).toBe(400);
  expect(await signIn(memberEmail, password)).toBeNull();
});

it("sin token de entorno configurado no siembra nada", async () => {
  vi.stubEnv("LIBERTY_MEMBER_SEED_TOKEN", undefined);
  expect((await submit(valid)).status).toBe(403);
  vi.stubEnv("LIBERTY_MEMBER_SEED_TOKEN", "corto");
  expect((await submit({ ...valid, token: "corto" })).status).toBe(403);
  expect(await signIn(memberEmail, password)).toBeNull();
});

it("nunca sobrescribe un registro existente", async () => {
  expect((await submit(valid)).status).toBe(200);
  const other = randomUUID();
  expect((await submit({ token, password: other, confirm: other })).status).toBe(409);
  expect(await signIn(memberEmail, password)).toBeTruthy();
  expect(await signIn(memberEmail, other)).toBeNull();
});
