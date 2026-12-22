import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/admin/stories/edit/route";
import publications from "@/content/instagram-stories.json";
import { sessionCookie, signIn } from "@/lib/admin-auth";
import { getStories, saveLocation, storyVersion, type Story } from "@/lib/stories";

vi.mock("next/server", async importOriginal => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: async () => {},
}));
const blob = vi.hoisted(() => ({ list: vi.fn(), put: vi.fn(), del: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

const origin = "https://viaje.test";
const store = "https://test.public.blob.vercel-storage.com/";
const files = new Map<string, string | Uint8Array<ArrayBuffer>>();
const user = randomUUID();
const password = randomUUID();
const original = publications.find(story => story.slug === "murallas-de-noviembre")!;
const edited = {
  title: "De la muralla a la plaza", summary: "Entramos por la puerta sur y seguimos bajo los soportales.",
  startDate: "2026-11-06", endDate: "2026-11-08",
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
  vi.stubEnv("ADMIN_USERNAME", user);
  vi.stubEnv("ADMIN_PASSWORD", password);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", randomUUID());

  files.clear();
  vi.clearAllMocks();
  blob.put.mockImplementation(async (pathname: string, data: string | Buffer) => {
    if (files.has(pathname)) throw new Error("Intento de sobrescribir un objeto de Blob");
    files.set(pathname, typeof data === "string" ? data : new Uint8Array(data));
    return { pathname, url: store + pathname };
  });
  blob.list.mockImplementation(async ({ prefix }: { prefix: string }) => ({
    blobs: [...files.keys()].filter(key => key.startsWith(prefix)).map(pathname => ({ pathname, url: store + pathname })),
    hasMore: false,
  }));
  vi.stubGlobal("fetch", async (url: string) => {
    if (!url.startsWith(store)) throw new Error("Petición fuera del almacén de pruebas");
    const data = files.get(url.slice(store.length));
    return data === undefined ? new Response(null, { status: 404 }) : new Response(data);
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function formFor(story: Story, ids = ["3", "0"]) {
  const form = new FormData();
  const fields = {
    ...edited, slug: story.slug, version: storyVersion(story),
    location: story.location ?? "", region: story.region ?? "",
    latitude: String(story.coordinates?.latitude ?? ""), longitude: String(story.coordinates?.longitude ?? ""),
  };
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  ids.forEach((id, i) => {
    form.append("photoId", id);
    form.append("alt", "Parada " + (i + 1));
  });
  return form;
}

async function submit(body: FormData, member = true, source = origin) {
  const request = new NextRequest(origin + "/api/admin/stories/edit", {
    method: "POST", headers: { origin: source }, body,
  });
  request.headers.set("content-length", String((await request.clone().arrayBuffer()).byteLength));
  if (member) request.cookies.set(sessionCookie.name, (await signIn(user, password))!);
  return POST(request);
}

async function readEdited() {
  const stories = await getStories();
  const matches = stories.filter(story => story.slug === original.slug);
  expect(matches).toHaveLength(1);
  return matches[0];
}

it("edita una importada sin ubicación, intercala fotos nuevas y conserva el origen y el orden elegido", async () => {
  const form = formFor(original, ["3", "new", "0"]);
  const png = await sharp({ create: { width: 7, height: 4, channels: 3, background: "blue" } }).png().toBuffer();
  form.append("photos", new File([png], "plaza.png", { type: "image/png" }));
  expect((await submit(form)).ok).toBe(true);

  const story = await readEdited();
  expect(story).toMatchObject({ ...edited, slug: original.slug, source: original.source });
  expect(story.photos).toEqual([
    { ...original.photos[3], alt: "Parada 1" },
    expect.objectContaining({ width: 7, height: 4, alt: "Parada 2" }),
    { ...original.photos[0], alt: "Parada 3" },
  ]);
  expect(story.photos[1].url.startsWith(store)).toBe(true);
  expect(files.get(story.photos[1].url.slice(store.length))).toBeInstanceOf(Uint8Array);
  expect(blob.del).not.toHaveBeenCalled();
  expect(original.photos).toHaveLength(6);
});

it("una corrección de ubicación posterior conserva la edición de texto, fechas y fotos", async () => {
  expect((await submit(formFor(original))).ok).toBe(true);
  const story = await readEdited();
  vi.setSystemTime(new Date("2026-12-20T12:01:00Z"));
  const change = {
    slug: original.slug, location: "Medinaceli", region: "Soria",
    coordinates: { latitude: 41.17, longitude: -2.43, source: "" as const },
  };
  await saveLocation(change);
  expect(await readEdited()).toMatchObject({ ...change, ...edited, source: original.source, photos: story.photos });
});

it("rechaza una edición obsoleta sin perder los cambios ya guardados", async () => {
  const stale = formFor(original);
  stale.set("title", "Cambios en otra pestaña");
  expect((await submit(formFor(original))).ok).toBe(true);
  const story = await readEdited();
  expect(storyVersion(story)).not.toBe(storyVersion(original));
  blob.put.mockClear();
  expect((await submit(stale)).status).toBe(409);
  expect(blob.put).not.toHaveBeenCalled();
  expect(await readEdited()).toEqual(story);
});

it("impide editar sin sesión y desde otro origen", async () => {
  expect((await submit(formFor(original), false)).status).toBe(401);
  expect((await submit(formFor(original), true, "https://otro.test")).status).toBe(403);
  expect(blob.put).not.toHaveBeenCalled();
});

it.each([
  ["índice inventado", ["0", "99"]],
  ["índice repetido", ["0", "0"]],
  ["foto nueva sin archivo", ["new", "0"]],
] as const)("rechaza un álbum con %s antes de guardarlo", async (_, ids) => {
  expect((await submit(formFor(original, [...ids]))).status).toBe(400);
  expect(blob.put).not.toHaveBeenCalled();
});

it("rechaza un intervalo de viaje invertido", async () => {
  const form = formFor(original);
  form.set("endDate", "2026-11-05");
  expect((await submit(form)).status).toBe(400);
  expect(blob.put).not.toHaveBeenCalled();
});
