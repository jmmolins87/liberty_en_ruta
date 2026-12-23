import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { instagramDestination, publishToInstagram } from "@/lib/instagram-publish";
import { storyPages } from "@/lib/instagram-slides";
import type { NewStory } from "@/lib/stories";

const blob = vi.hoisted(() => ({ put: vi.fn(), del: vi.fn(), get: vi.fn(), list: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

const story: NewStory = {
  slug: "ruta", title: "Luz & sombra", location: "Cádiz", region: "Andalucía",
  coordinates: { latitude: 36.5, longitude: -6.25, source: "" },
  summary: "Paseo por la bahía <al atardecer>.", publishedAt: "2026-03-08T10:00:00Z",
};

async function photo(background: string) {
  const bytes = await sharp({ create: { width: 20, height: 20, channels: 3, background } }).png().toBuffer();
  return { file: new File([bytes], "foto.png", { type: "image/png" }), alt: background };
}

const media: Record<string, string>[] = [];
const published: string[] = [];
let failAt = 0;
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("LIBERTY_DATA_DIR", undefined);
  vi.stubEnv("INSTAGRAM_PUBLISH_MODE", "stories");
  vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", undefined);
  vi.stubEnv("INSTAGRAM_ACCESS_TOKEN", randomUUID());
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", randomUUID());
  vi.stubEnv("INBOX_READ_WRITE_TOKEN", randomUUID());
  vi.clearAllMocks();
  blob.list.mockResolvedValue({ blobs: [] });
  media.length = published.length = failAt = 0;
  blob.put.mockImplementation(async name => ({ url: "https://photos.test/" + name }));
  blob.del.mockResolvedValue(undefined);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/me")) return Response.json({ user_id: "55", username: "liberty_en_ruta" });
    if (path.endsWith("/media")) {
      media.push(JSON.parse(String(init.body)));
      return Response.json({ id: String(media.length) });
    }
    if (path.endsWith("/media_publish")) {
      published.push(JSON.parse(String(init.body)).creation_id);
      if (published.length === failAt) return new Response(null, { status: 500 });
      return Response.json({ id: "100" });
    }
    return Response.json({ status_code: "FINISHED" });
  });
});

afterEach(() => vi.unstubAllGlobals());

it("conserva en las diapositivas el relato completo, título, lugar y coordenadas", async () => {
  const summary = story.summary.repeat(120);
  const pages = await storyPages({ ...story, summary }, 2);
  expect(pages.length).toBeGreaterThan(2);
  expect(pages.join("")).toBe("Luz & sombra\nCádiz, Andalucía\n36.5, -6.25\n\n" + summary);
});

it("envía las fotos en orden como Stories verticales y retira las copias temporales", async () => {
  const result = await publishToInstagram(story, [await photo("red"), await photo("blue")]);
  expect(result).toBe("stories");
  expect(published).toEqual(["1", "2"]);
  expect(media).toEqual([1, 2].map(() => ({ media_type: "STORIES", image_url: expect.stringMatching(/^https:\/\/photos.test\//) })));
  for (const [i, channel] of [0, 2].entries()) {
    const image = sharp(blob.put.mock.calls[i][1]);
    expect(await image.metadata()).toMatchObject({ width: 1080, height: 1920, format: "jpeg" });
    const pixel = await image.extract({ left: 540, top: 650, width: 1, height: 1 }).raw().toBuffer();
    expect(pixel[channel]).toBeGreaterThan(240);
  }
  expect(blob.del.mock.calls[0][0]).toEqual(media.map(item => item.image_url));
});

it("avisa si Meta deja una serie a medias y evita duplicarla", async () => {
  failAt = 2;
  const result = await publishToInstagram(story, [await photo("red"), await photo("blue"), await photo("green")]);
  expect(result).toBe("unconfirmed");
  expect(published).toEqual(["1", "2"]);
  expect(blob.del).toHaveBeenCalledOnce();
});

it("usa Stories por defecto al conectar y respeta feed o desactivación explícitos", async () => {
  vi.stubEnv("INSTAGRAM_PUBLISH_MODE", undefined);
  expect(await instagramDestination()).toBe("stories");
  vi.stubEnv("INSTAGRAM_PUBLISH_MODE", "feed");
  expect(await instagramDestination()).toBe("feed");
  expect(await publishToInstagram(story, [await photo("red")])).toBe("published");
  expect(media[0]).toMatchObject({ alt_text: "red", caption: expect.stringContaining(story.summary) });
  vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", "false");
  expect(await instagramDestination()).toBe("disabled");
  vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", undefined);
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(await instagramDestination()).toBe("disabled");
});

it("registra el ID de una publicación confirmada en privado para excluirla de próximas revisiones", async () => {
  expect(await publishToInstagram(story, [await photo("green")])).toBe("stories");
  expect(blob.put).toHaveBeenCalledWith(
    "instagram-sent/100.json", JSON.stringify({ slug: story.slug }),
    expect.objectContaining({ access: "private", token: process.env.INBOX_READ_WRITE_TOKEN }),
  );
});
