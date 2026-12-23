import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readEdit } from "@/lib/admin-story";
import publications from "@/content/instagram-stories.json";
import { createStory, getStories, saveLocation, saveStoryEdit, storyVersion, type NewStory } from "@/lib/stories";

const blob = vi.hoisted(() => ({ put: vi.fn(), list: vi.fn(), del: vi.fn() }));
vi.mock("@vercel/blob", () => blob);
vi.mock("next/server", () => ({ connection: async () => {} }));

const story: NewStory = {
  slug: "ruta-nueva", title: "Viaje de prueba", summary: "Camino entre pinos.",
  region: "Teruel", location: "Albarracín", coordinates: null, publishedAt: "2027-01-01T10:00:00.000Z",
};
const place = {
  slug: "murallas-de-noviembre", location: "Medinaceli", region: "Soria",
  coordinates: { latitude: 41.17, longitude: -2.43, source: "" as const },
};
const bytes = await sharp({ create: { width: 3, height: 2, channels: 3, background: "green" } }).png().toBuffer();
const photo = { file: new File([bytes], "paisaje.png", { type: "image/png" }), alt: "Pradera" };
const download = vi.fn();
let directory: string;

beforeEach(async () => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", download);
  directory = await mkdtemp(path.join(tmpdir(), "liberty-stories-"));
  vi.stubEnv("LIBERTY_DATA_DIR", directory);
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", undefined);
  vi.stubEnv("VERCEL", undefined);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

it("mantiene los doce álbumes importados y las 69 fotos, incluida la compartida", async () => {
  const stories = await getStories();
  expect(stories).toEqual(publications);
  expect(stories.every(item => item.coordinates && item.location)).toBe(true);
  expect(new Set(stories.map(s => s.source)).size).toBe(12);
  const photos = stories.flatMap(s => s.photos);
  expect(photos).toHaveLength(69);
  expect(new Set(photos.map(p => p.sha256)).size).toBe(68);
  expect(photos.every(p => p.url.startsWith("https://l8pgjodngaeranzo.public.blob.vercel-storage.com/instagram/photos/"))).toBe(true);
  expect(download).not.toHaveBeenCalled();
});

it("corrige la ubicación sin cambiar el álbum ni la publicación original", async () => {
  const original = publications.find(p => p.slug === place.slug)!;
  expect(original.coordinates).toMatchObject({ latitude: 41.06461, longitude: -2.64137 });
  await saveLocation(place);
  expect((await getStories()).find(s => s.slug === place.slug)).toEqual({ ...original, ...place });
  expect(original.coordinates).toMatchObject({ latitude: 41.06461, longitude: -2.64137 });
});

it("rechaza ubicaciones inválidas o inexistentes antes de persistirlas", async () => {
  await expect(saveLocation({ ...place, coordinates: { ...place.coordinates, latitude: 91 } })).rejects.toThrow();
  await expect(saveLocation({ ...place, slug: "sin-historia" })).rejects.toMatchObject({ status: 400 });
  expect(await readdir(directory)).toEqual([]);
});

it("protege las rutas del catálogo y rechaza los envíos fuera de límites antes de guardar fotos", async () => {
  await expect(createStory({ ...story, slug: place.slug }, [photo])).rejects.toMatchObject({ status: 409 });
  await expect(createStory({ ...story, slug: "../mensajes" }, [photo])).rejects.toMatchObject({ status: 400 });
  await expect(createStory(story, [])).rejects.toMatchObject({ status: 400 });
  const large = new File([new Uint8Array(4_000_000)], "grande.jpg", { type: "image/jpeg" });
  await expect(createStory(story, [photo, { file: large, alt: "Lago" }])).rejects.toMatchObject({ status: 400 });
  expect(await readdir(directory)).toEqual([]);
});

it("guarda once fotos y permite llevar la undécima a la portada conservando el álbum", async () => {
  await createStory(story, Array(11).fill(photo));
  const [created] = await getStories();
  expect(created.photos).toHaveLength(11);
  const form = new FormData();
  for (const [key, value] of Object.entries(story)) if (typeof value === "string") form.set(key, value);
  form.set("version", storyVersion(created));
  for (let i = 10; i >= 0; i--) {
    form.append("photoId", String(i));
    form.append("alt", "Parada " + i);
  }
  const input = readEdit(form);
  expect(input).not.toBeNull();
  await saveStoryEdit(input!);
  const [updated] = await getStories();
  expect(updated.photos).toEqual(created.photos.toReversed().map((entry, i) => ({ ...entry, alt: "Parada " + (10 - i) })));
});

it("dos publicaciones simultáneas con el mismo enlace conservan una sola historia y su foto", async () => {
  const results = await Promise.allSettled([createStory(story, [photo]), createStory(story, [photo])]);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(results.find(result => result.status === "rejected")?.reason).toMatchObject({ status: 409 });
  const [first, ...rest] = await getStories();
  expect(first).toMatchObject({ ...story, source: "", photos: [{ alt: "Pradera", width: 3, height: 2 }] });
  expect(rest).toEqual(publications);
  expect(await readdir(path.join(directory, "photos"))).toEqual([path.basename(first.photos[0].url)]);
});

it("usa la revisión más reciente independientemente del orden de las páginas de Blob", async () => {
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", randomUUID());
  const current = { pathname: "stories/current.json", url: "https://example.test/current.json" };
  const old = { pathname: "stories/old.json", url: "https://example.test/old.json" };
  blob.list.mockResolvedValueOnce({ blobs: [current], cursor: "segunda" }).mockResolvedValueOnce({ blobs: [old] });
  download.mockResolvedValueOnce(Response.json({ ...place, updatedAt: "2026-12-01T00:00:00.000Z" }))
    .mockResolvedValueOnce(Response.json({ ...place, location: "Anterior", updatedAt: "2026-11-01T00:00:00.000Z" }));
  const stories = await getStories();
  expect(stories.find(s => s.slug === place.slug)).toMatchObject(place);
  expect(blob.list).toHaveBeenLastCalledWith(expect.objectContaining({ prefix: "stories/", cursor: "segunda" }));
  expect(download).toHaveBeenCalledWith(current.url, expect.objectContaining({ cache: "no-store" }));
});

it("guarda las correcciones en Blob sin reescribir los originales", async () => {
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", randomUUID());
  blob.list.mockResolvedValueOnce({ blobs: [] });
  await saveLocation(place);
  expect(blob.put).toHaveBeenCalledWith(expect.stringMatching(/^stories\/location-.+\.json$/),
    expect.any(String), expect.objectContaining({ allowOverwrite: false, access: "public" }));
  expect(JSON.parse(blob.put.mock.calls[0][1])).toMatchObject(place);
});

it("si falla la publicación en Blob retira sólo la nueva foto y propaga el error", async () => {
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", randomUUID());
  const url = "https://test.public.blob.vercel-storage.com/photos/" + randomUUID() + ".webp";
  blob.put.mockResolvedValueOnce({ url }).mockRejectedValueOnce(new Error("Sin espacio"));
  await expect(createStory(story, [photo])).rejects.toThrow("Sin espacio");
  expect(blob.put).toHaveBeenLastCalledWith("stories/ruta-nueva.json", expect.any(String),
    expect.objectContaining({ allowOverwrite: false, access: "public" }));
  expect(blob.del).toHaveBeenCalledExactlyOnceWith(url);
});

it("una descarga fallida no devuelve un catálogo incompleto", async () => {
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", randomUUID());
  blob.list.mockResolvedValueOnce({ blobs: [{ pathname: "stories/post.json", url: "https://example.test/post.json" }] });
  download.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await expect(getStories()).rejects.toThrow("No se pudo leer la historia");
});
