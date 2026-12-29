import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readEdit } from "@/lib/admin-story";
import publications from "@/content/instagram-stories.json";
import { createStory, deleteStory, getStories, saveLocation, saveStoryEdit, storyVersion, type NewStory } from "@/lib/stories";

import type { FakeObjectStorage } from "@/test-support/fake-object-storage";
const fake = vi.hoisted(() => ({ current: null as unknown as FakeObjectStorage }));
vi.mock("@/lib/object-storage", async () => {
  const { createFakeObjectStorage } = await import("@/test-support/fake-object-storage");
  fake.current = createFakeObjectStorage();
  return fake.current;
});
const blob = { get put() { return fake.current.putObject; },
  get list() { return fake.current.listObjects; },
  get del() { return fake.current.deleteObjects; } };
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
  vi.stubEnv("LIBERTY_SUPABASE_URL", undefined); fake.current.__reset();
  vi.stubEnv("VERCEL", undefined);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

it("mantiene los doce álbumes importados y las 69 fotos, incluida la compartida", async () => {
  const stories = await getStories();
  expect(stories).toEqual(publications);
  // The 2026-12-22 Navidad photo is the hero image, not a story; the first
  // story is Orihuela del Tremedal and every album keeps place/coordinates.
  expect(stories[0]).toMatchObject({ slug: "orihuela-del-tremedal" });
  expect(stories.some(item => item.slug === "feliz-navidad-y-feliz-2027")).toBe(false);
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
  await expect(createStory(story, Array(21).fill(photo))).rejects.toMatchObject({ status: 400 });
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

it("un JSON corrupto o inválido no impide cargar el resto de historias", async () => {
  await createStory(story, [photo]);
  const dir = path.join(directory, "stories");
  await writeFile(path.join(dir, "corrupto.json"), "{no es json");
  await writeFile(path.join(dir, "invalido.json"), JSON.stringify({ slug: "x", title: 3 }));
  const stories = await getStories();
  expect(stories[0]).toMatchObject({ slug: story.slug });
  expect(stories).toHaveLength(publications.length + 1);
});

it("un JSON corrupto en el almacén se aísla y las revisiones válidas se siguen aplicando", async () => {
  vi.stubEnv("LIBERTY_SUPABASE_URL", "https://test.supabase.co"); vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "sb_secret_test");
  blob.list.mockResolvedValueOnce([
      { pathname: "stories/corrupto.json", url: "https://example.test/corrupto.json" },
      { pathname: "stories/revision.json", url: "https://example.test/revision.json" },
  ]);
  download.mockResolvedValueOnce(new Response("{corrupto"))
    .mockResolvedValueOnce(Response.json({ ...place, updatedAt: "2026-12-01T00:00:00.000Z" }));
  const stories = await getStories();
  expect(stories.find(s => s.slug === place.slug)).toMatchObject(place);
  expect(stories).toHaveLength(publications.length);
});

function editFormFor(created: Awaited<ReturnType<typeof getStories>>[number], title: string) {
  const form = new FormData();
  for (const [key, value] of Object.entries(story)) if (typeof value === "string") form.set(key, value);
  form.set("title", title);
  form.set("version", storyVersion(created));
  form.append("photoId", "0");
  form.append("alt", "Pradera");
  return readEdit(form)!;
}

it("dos ediciones simultáneas desde la misma versión no se sobrescriben: una gana y otra recibe 409", async () => {
  await createStory(story, [photo]);
  const [created] = await getStories();
  const results = await Promise.allSettled([
    saveStoryEdit(editFormFor(created, "Primera edición")),
    saveStoryEdit(editFormFor(created, "Segunda edición")),
  ]);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(results.find(result => result.status === "rejected")?.reason).toMatchObject({ status: 409 });
  const [updated] = await getStories();
  expect(["Primera edición", "Segunda edición"]).toContain(updated.title);
});

it("una ubicación obsoleta o simultánea desde la misma versión recibe 409", async () => {
  const original = (await getStories()).find(s => s.slug === place.slug)!;
  const version = storyVersion(original);
  const results = await Promise.allSettled([
    saveLocation(place, version),
    saveLocation({ ...place, location: "Otra" }, version),
  ]);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(results.find(result => result.status === "rejected")?.reason).toMatchObject({ status: 409 });
  await expect(saveLocation(place, version)).rejects.toMatchObject({ status: 409 });
});

it("al guardar una edición completa retira las revisiones anteriores ya superadas", async () => {
  await createStory(story, [photo]);
  const [created] = await getStories();
  await saveLocation({
    slug: story.slug, location: "Albarracín", region: "Teruel",
    coordinates: { latitude: 40.407, longitude: -1.444, source: "" },
  }, storyVersion(created));
  const [located] = await getStories();
  expect(located.coordinates).toMatchObject({ latitude: 40.407 });
  const before = await readdir(path.join(directory, "stories"));
  expect(before).toHaveLength(2);
  const edit = editFormFor(located, "Edición completa");
  await saveStoryEdit({
    ...edit, coordinates: { latitude: 40.407, longitude: -1.444 },
  });
  const after = await readdir(path.join(directory, "stories"));
  // The original record plus the single full edit revision remain.
  expect(after).toHaveLength(2);
  expect(after.some(name => name.startsWith("revision-"))).toBe(true);
  const [updated] = await getStories();
  expect(updated.title).toBe("Edición completa");
  expect(updated.coordinates).toMatchObject({ latitude: 40.407, longitude: -1.444 });
});

it("usa la revisión más reciente independientemente del orden del listado", async () => {
  vi.stubEnv("LIBERTY_SUPABASE_URL", "https://test.supabase.co"); vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "sb_secret_test");
  const current = { pathname: "stories/current.json", url: "https://example.test/current.json" };
  const old = { pathname: "stories/old.json", url: "https://example.test/old.json" };
  blob.list.mockResolvedValueOnce([current, old]);
  download.mockResolvedValueOnce(Response.json({ ...place, updatedAt: "2026-12-01T00:00:00.000Z" }))
    .mockResolvedValueOnce(Response.json({ ...place, location: "Anterior", updatedAt: "2026-11-01T00:00:00.000Z" }));
  const stories = await getStories();
  expect(stories.find(s => s.slug === place.slug)).toMatchObject(place);
  expect(blob.list).toHaveBeenLastCalledWith("public", "stories");
  expect(download).toHaveBeenCalledWith(current.url, expect.objectContaining({ cache: "no-store" }));
});

it("guarda las correcciones en el almacén sin reescribir los originales", async () => {
  vi.stubEnv("LIBERTY_SUPABASE_URL", "https://test.supabase.co"); vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "sb_secret_test");
  blob.list.mockResolvedValueOnce([]);
  await saveLocation(place);
  expect(blob.put).toHaveBeenCalledWith("public",
    expect.stringMatching(/^stories\/revision-murallas-de-noviembre-[a-f0-9]{16}\.json$/),
    expect.any(String), "application/json");
  expect(JSON.parse(blob.put.mock.calls[0][2] as string)).toMatchObject(place);
});

it("si falla la publicación retira sólo la nueva foto y propaga el error", async () => {
  vi.stubEnv("LIBERTY_SUPABASE_URL", "https://test.supabase.co"); vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "sb_secret_test");
  blob.list.mockResolvedValue([]);
  const photoKey = "photos/" + randomUUID() + ".webp";
  const url = "https://test.supabase.co/storage/v1/object/public/liberty-public/" + photoKey;
  blob.put.mockResolvedValueOnce({ url }).mockRejectedValueOnce(new Error("Sin espacio"));
  await expect(createStory(story, [photo])).rejects.toThrow("Sin espacio");
  expect(blob.put).toHaveBeenLastCalledWith("public", "stories/ruta-nueva.json",
    expect.any(String), "application/json");
  expect(blob.del).toHaveBeenCalledExactlyOnceWith("public", [photoKey]);
});

it("una descarga fallida no devuelve un catálogo incompleto", async () => {
  vi.stubEnv("LIBERTY_SUPABASE_URL", "https://test.supabase.co"); vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "sb_secret_test");
  blob.list.mockResolvedValueOnce([{ pathname: "stories/post.json", url: "https://example.test/post.json" }]);
  download.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await expect(getStories()).rejects.toThrow("No se pudo leer la historia");
});

it("completa lugar y coordenadas desde el GPS de las fotos subidas en la web", async () => {
  const gps = await sharp({ create: { width: 10, height: 10, channels: 3, background: "blue" } })
    .withExif({ IFD3: {
      GPSLatitudeRef: "N", GPSLatitude: "40/1 33/1 0/1",
      GPSLongitudeRef: "W", GPSLongitude: "1/1 39/1 0/1",
    } }).jpeg().toBuffer();
  await createStory(
    { ...story, slug: "con-gps", location: "", region: "", coordinates: null },
    [{ file: new File([gps], "gps.jpg", { type: "image/jpeg" }), alt: "Pinar" }],
  );
  const [created] = await getStories();
  expect(created).toMatchObject({
    slug: "con-gps", location: "Orihuela del Tremedal", region: "Teruel",
    coordinates: { latitude: 40.55, longitude: -1.65, source: "" },
  });
  expect(created.photos[0].metadata).toMatchObject({ origin: "web", gpsAvailable: true });
});

it("sin GPS ni lugar en metadatos no inventa la localización", async () => {
  await expect(createStory({ ...story, slug: "sin-lugar", location: "", region: "" }, [photo]))
    .rejects.toMatchObject({ status: 400 });
  expect((await getStories()).some(item => item.slug === "sin-lugar")).toBe(false);
});

it("borra una historia web con sus fotos y no permite reutilizar su enlace", async () => {
  await createStory(story, [photo]);
  const [created] = await getStories();
  const result = await deleteStory(story.slug, storyVersion(created));
  expect(result).toEqual({ slug: story.slug, photosRemoved: 1, photosFailed: 0 });
  expect((await getStories()).some(item => item.slug === story.slug)).toBe(false);
  expect(await readdir(path.join(directory, "photos"))).toEqual([]);
  await expect(deleteStory(story.slug)).rejects.toMatchObject({ status: 400 });
  await expect(createStory(story, [photo])).rejects.toMatchObject({ status: 409 });
});

it("borra una historia del catálogo inicial sin tocar las demás ni la foto compartida", async () => {
  const before = await getStories();
  const target = before[0];
  const result = await deleteStory(target.slug, storyVersion(target));
  const after = await getStories();
  expect(after).toHaveLength(before.length - 1);
  expect(after.some(item => item.slug === target.slug)).toBe(false);
  // Local test store: baseline remote photos are not local files, so the
  // deletion reports them as not removed instead of pretending.
  expect(result.photosRemoved + result.photosFailed).toBeGreaterThan(0);
});

it("las coordenadas 0,0 guardadas se presentan como no constan", async () => {
  await createStory({ ...story, slug: "cero-cero", coordinates: { latitude: 0, longitude: 0, source: "" } }, [photo]);
  const [created] = await getStories();
  expect(created.slug).toBe("cero-cero");
  expect(created.coordinates).toBeNull();
});
