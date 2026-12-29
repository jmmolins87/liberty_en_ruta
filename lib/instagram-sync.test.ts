import { beforeEach, expect, it, vi } from "vitest";
import publications from "@/content/instagram-stories.json";
import {
  heroInstagramSlug, outgoingInstagramReview, publishExistingHero,
  publishExistingStory, webStoriesPendingInstagram,
} from "@/lib/instagram-sync";
import type { Story } from "@/lib/stories";

const mocks = vi.hoisted(() => ({
  publish: vi.fn(),
  records: vi.fn(),
  file: vi.fn(),
  stories: vi.fn(),
  hero: vi.fn(),
  savePrivate: vi.fn(),
  deletePrivate: vi.fn(),
}));

vi.mock("@/lib/instagram-publish", () => ({ publishToInstagram: mocks.publish }));
vi.mock("@/lib/storage", () => ({
  localData: () => "/tmp/liberty-test",
  privateRecords: mocks.records,
  privateFile: mocks.file,
  savePrivate: mocks.savePrivate,
  deletePrivate: mocks.deletePrivate,
}));
vi.mock("@/lib/hero", () => ({ getHeroImage: mocks.hero }));
vi.mock("@/lib/stories", () => ({ getStories: mocks.stories }));

function story(overrides: Partial<Story>): Story {
  return {
    slug: "ruta-web",
    title: "Ruta creada en la web",
    summary: "Relato",
    source: "",
    publishedAt: "2026-12-27T10:00:00.000Z",
    location: "Teruel",
    region: "Aragón",
    coordinates: null,
    photos: [{
      url: "https://example.public.blob.vercel-storage.com/photos/123e4567-e89b-12d3-a456-426614174000.webp",
      alt: "Foto", width: 100, height: 100, sha256: "a".repeat(64),
    }],
    ...overrides,
  } as Story;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.publish.mockResolvedValue("stories");
  mocks.records.mockResolvedValue([]);
  mocks.hero.mockResolvedValue({ metadata: { origin: "instagram" } });
});

it("ofrece solo historias web sin publicación confirmada en Instagram", () => {
  const catalog = [
    story({}),
    story({ slug: "ya-enviada", title: "Ya enviada" }),
    // Initial catalogue: it came from Instagram, hero baseline included.
    story({ slug: publications[0].slug, source: publications[0].source }),
    story({ slug: "instagram-123-abcd1234", title: "Importada por OAuth" }),
    story({ slug: "importada-publica", source: "https://www.instagram.com/p/ABC123/" }),
    story({
      slug: "editada-tras-importar",
      photos: [{
        url: "https://example.public.blob.vercel-storage.com/photos/123e4567-e89b-12d3-a456-426614174000.webp",
        alt: "Foto", width: 100, height: 100, sha256: "b".repeat(64),
        metadata: {
          format: "webp", sizeBytes: 10, exifAvailable: false, gpsAvailable: false,
          origin: "instagram", instagramShortcode: "ABC123",
        },
      }],
    }),
  ];
  expect(webStoriesPendingInstagram(catalog, new Set(["ya-enviada"]))).toEqual([{
    slug: "ruta-web",
    title: "Ruta creada en la web",
    summary: "Relato", location: "Teruel", region: "Aragón",
    publishedAt: "2026-12-27T10:00:00.000Z",
    photoCount: 1,
    image: catalog[0].photos[0].url,
    kind: "historia",
  }]);
  // New web photos in an already-sent (or imported) story ask again.
  expect(webStoriesPendingInstagram(catalog, new Set(["ya-enviada"]), new Set(["ya-enviada", "importada-publica"]))
    .map(item => item.slug)).toEqual(["ruta-web", "ya-enviada", "importada-publica"]);
});

it("lee los slugs enviados de los registros privados instagram-sent", async () => {
  mocks.stories.mockResolvedValue([story({}), story({ slug: "ya-enviada" })]);
  mocks.records.mockImplementation(async (folder: string) =>
    folder === "instagram-sent" ? ["instagram-sent/100.json", "instagram-sent/101.json"] : []);
  mocks.file.mockImplementation(async (key: string) =>
    Buffer.from(JSON.stringify({ slug: key.endsWith("100.json") ? "ya-enviada" : "otra" })));
  await expect(outgoingInstagramReview()).resolves.toEqual([
    expect.objectContaining({ slug: "ruta-web" }),
  ]);
  expect(mocks.records).toHaveBeenCalledWith("instagram-sent");
  expect(mocks.records).toHaveBeenCalledWith("instagram-dirty");
});

it("un registro de enviados ilegible bloquea la oferta en vez de duplicar", async () => {
  mocks.stories.mockResolvedValue([story({})]);
  mocks.records.mockImplementation(async (folder: string) =>
    folder === "instagram-sent" ? ["instagram-sent/100.json"] : []);
  mocks.file.mockResolvedValue(Buffer.from("{}"));
  await expect(outgoingInstagramReview()).rejects.toThrow();
});

it("publica una historia web existente leyendo sus fotos almacenadas", async () => {
  const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), {
    headers: { "content-type": "image/webp" },
  }));
  vi.stubGlobal("fetch", fetchMock);
  await expect(publishExistingStory(story({}), "stories")).resolves.toBe("stories");
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining(".public.blob.vercel-storage.com/photos/"),
    expect.objectContaining({ redirect: "error" }),
  );
  const [outgoing, photos, destination] = mocks.publish.mock.calls[0];
  expect(outgoing).toMatchObject({ slug: "ruta-web", location: "Teruel", region: "Aragón" });
  expect(photos[0].file).toBeInstanceOf(File);
  expect(photos[0].alt).toBe("Foto");
  expect(destination).toBe("stories");
  vi.unstubAllGlobals();
});

it("no publica si una foto almacenada no se reconoce", async () => {
  const broken = story({
    photos: [{
      url: "https://example.test/foto.webp", alt: "Foto",
      width: 100, height: 100, sha256: "c".repeat(64),
    }],
  });
  await expect(publishExistingStory(broken, "feed")).rejects.toThrow("Foto no reconocida");
  expect(mocks.publish).not.toHaveBeenCalled();
});

it("pregunta por la foto de portada subida en la web y la publica solo al confirmar", async () => {
  const url = "https://example.public.blob.vercel-storage.com/photos/123e4567-e89b-12d3-a456-426614174000.webp";
  mocks.stories.mockResolvedValue([]);
  mocks.hero.mockResolvedValue({
    url, alt: "Portada nueva", caption: "Pie de portada",
    metadata: { origin: "web", capturedAt: "2026-12-27T10:00:00", location: "Teruel", region: "Aragón" },
  });
  await expect(outgoingInstagramReview()).resolves.toEqual([{
    slug: heroInstagramSlug(url), title: "Pie de portada",
    summary: "Portada nueva", location: "Teruel", region: "Aragón",
    publishedAt: "2026-12-27T10:00:00", photoCount: 1, image: url, kind: "portada",
  }]);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([1]), {
    headers: { "content-type": "image/webp" },
  })));
  await expect(publishExistingHero(heroInstagramSlug(url), "stories")).resolves.toBe("stories");
  expect(mocks.publish.mock.calls[0][0]).toMatchObject({
    slug: heroInstagramSlug(url), location: "Teruel", region: "Aragón",
  });
  vi.unstubAllGlobals();
});
