import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { sessionCookie, signIn } from "@/lib/admin-auth";
import { POST } from "@/app/api/admin/photo-location/route";
import { nearbyPlace } from "@/lib/photo-location";

const username = randomUUID();
const password = randomUUID();
beforeEach(() => {
  vi.stubEnv("ADMIN_USERNAME", username);
  vi.stubEnv("ADMIN_PASSWORD", password);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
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
