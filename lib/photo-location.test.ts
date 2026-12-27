import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { memberEmail } from "@/lib/admin-auth";
import { provision, testPassword } from "@/test-support/member";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sessionCookie, signIn } from "@/lib/admin-auth";
import { POST } from "@/app/api/admin/photo-location/route";
import { nearbyPlace } from "@/lib/photo-location";

const username = memberEmail;
const password = testPassword;
let directory: string;
beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "liberty-geo-"));
  vi.stubEnv("LIBERTY_DATA_DIR", directory);
  vi.stubEnv("VERCEL", undefined);
  await provision();
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

async function lookup(latitude: string, longitude: string, member = true, origin = "https://ruta.test") {
  const form = new FormData();
  form.set("latitude", latitude);
  form.set("longitude", longitude);
  const request = new NextRequest("https://ruta.test/api/admin/photo-location", {
    method: "POST", headers: { origin }, body: form,
  });
  if (member) request.cookies.set(sessionCookie.name, (await signIn(username, password))!);
  request.headers.set("content-length", String((await request.clone().arrayBuffer()).byteLength));
  return POST(request);
}

it("resuelve la población y provincia sin guardar en caché las consultas del panel", async () => {
  const response = await lookup("40.55", "-1.65");
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.json()).toEqual({ location: "Orihuela del Tremedal", region: "Teruel" });
  expect(nearbyPlace(0, 0)).toBeNull();
});

it("rechaza accesos sin sesión, otros orígenes y coordenadas incompletas o fuera de rango", async () => {
  expect((await lookup("40", "0", false)).status).toBe(401);
  expect((await lookup("40", "0", true, "https://otro.test")).status).toBe(403);
  expect((await lookup("40", "")).status).toBe(400);
  expect((await lookup("91", "0")).status).toBe(400);
  expect((await lookup("0", "-181")).status).toBe(400);
});

it("busca por nombre sin tildes y pagina todas las coincidencias", async () => {
  const { placesByName, placesNear } = await import("@/lib/photo-location");
  const point = placesByName("  orihuéla del tremedal ");
  expect(point.exact).toBe(1);
  expect(point.options[0]).toMatchObject({ location: "Orihuela del Tremedal", country: "ES", latitude: "40.55" });
  expect(placesByName("Cadiz").exact).toBeGreaterThan(1);
  const page = placesByName("san");
  expect(page.total).toBeGreaterThan(40);
  expect(page.options).toHaveLength(20);
  expect(placesByName("san", 20).options).not.toEqual(page.options);
  expect(placesByName("san", page.total).options).toEqual([]);
  expect(placesNear(40.551, -1.65).options[0]).toEqual(point.options[0]);
});

it("busca también por provincia o región y devuelve coordenadas", async () => {
  const { placesByName, placesByRegion } = await import("@/lib/photo-location");
  const byRegion = placesByRegion("Granada");
  expect(byRegion.total).toBeGreaterThan(0);
  expect(byRegion.options[0]).toMatchObject({ region: "Granada", country: "ES" });
  expect(byRegion.options[0].latitude).toBeTruthy();
  expect(placesByName("Teruel").options.some(o => o.region === "Teruel")).toBe(true);
});
