import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { saveInstagramToken } from "@/lib/instagram-connection";
import { instagramDestination, publishToInstagram, storyForSlides } from "@/lib/instagram-publish";
import { storyPages } from "@/lib/instagram-slides";
import type { NewStory } from "@/lib/stories";

import type { FakeObjectStorage } from "@/test-support/fake-object-storage";
const fake = vi.hoisted(() => ({ current: null as unknown as FakeObjectStorage }));
vi.mock("@/lib/object-storage", async () => {
  const { createFakeObjectStorage } = await import("@/test-support/fake-object-storage");
  fake.current = createFakeObjectStorage();
  return fake.current;
});
const blob = { get put() { return fake.current.putObject; },
  get del() { return fake.current.deleteObjects; },
  get list() { return fake.current.listObjects; } };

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
vi.stubEnv("LIBERTY_SUPABASE_URL", "https://test.supabase.co");
  vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "sb_secret_test");
  fake.current.__reset();
  media.length = published.length = failAt = 0;
  blob.put.mockImplementation(async (kind, name, data, contentType, options) => {
    const result = await fake.current.__put(kind, name, data, contentType, options);
    return kind === "public" ? { url: "https://photos.test/" + name } : result;
  });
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

it("conserva en las diapositivas el relato completo, título y lugar, sin imprimir coordenadas", async () => {
  const summary = story.summary.repeat(120);
  const pages = await storyPages(storyForSlides({ ...story, summary }), 2);
  expect(pages.length).toBeGreaterThan(2);
  expect(pages.join("")).toBe("Luz & sombra\nCádiz, Andalucía\n\n" + summary);
  expect(pages.join("")).not.toContain("36.5");
  expect(storyForSlides(story).coordinates).toBeNull();
});

it("envía las fotos en orden como Stories verticales y retira las copias temporales una a una", async () => {
  const result = await publishToInstagram(story, [await photo("red"), await photo("blue")]);
  expect(result).toBe("stories");
  expect(published).toEqual(["1", "2"]);
  expect(media).toEqual([1, 2].map(() => ({ media_type: "STORIES", image_url: expect.stringMatching(/^https:\/\/photos.test\//) })));
  for (const [i, channel] of [0, 2].entries()) {
    const image = sharp(blob.put.mock.calls[i][2] as Buffer);
    expect(await image.metadata()).toMatchObject({ width: 1080, height: 1920, format: "jpeg" });
    const pixel = await image.extract({ left: 540, top: 650, width: 1, height: 1 }).raw().toBuffer();
    expect(pixel[channel]).toBeGreaterThan(240);
  }
  expect(blob.del.mock.calls.map(call => call[1][0])).toEqual(media.map(item => item.image_url));
});

it("reintenta la limpieza temporal y un fallo no impide borrar el resto ni publicar", async () => {
  let failures = 1;
  blob.del.mockImplementation(async () => {
    if (failures-- > 0) throw new Error("Almacén no disponible");
  });
  const result = await publishToInstagram(story, [await photo("red"), await photo("blue")]);
  expect(result).toBe("stories");
  // First pass deletes one and fails the other; the retry removes the rest.
  expect(blob.del).toHaveBeenCalledTimes(3);
  expect(new Set(blob.del.mock.calls.map(call => call[1][0]))).toEqual(new Set(media.map(item => item.image_url)));
});

it("localiza y retira una copia temporal cuya subida perdió la respuesta", async () => {
  const orphan = "https://photos.test/instagram-upload/huerfana.jpg";
  blob.put.mockImplementation(async (kind, name: string) => {
    if (String(name).startsWith("instagram-upload/")) throw new Error("Respuesta perdida");
    return { url: "https://photos.test/" + name };
  });
  blob.list.mockImplementation(async () => [{ pathname: blob.put.mock.calls[0][1] as string, url: orphan }]);
  const result = await publishToInstagram(story, [await photo("red")]);
  expect(result).toBe("failed");
  expect(blob.list).toHaveBeenCalledWith("public", "instagram-upload");
  expect(blob.del).toHaveBeenCalledWith("public", [orphan]);
});

it("avisa si Meta deja una serie a medias y evita duplicarla", async () => {
  failAt = 2;
  const result = await publishToInstagram(story, [await photo("red"), await photo("blue"), await photo("green")]);
  expect(result).toBe("unconfirmed");
  expect(published).toEqual(["1", "2"]);
  expect(blob.del).toHaveBeenCalledTimes(3);
});

it("usa Stories por defecto al conectar y respeta feed o desactivación explícitos", async () => {
  vi.stubEnv("INSTAGRAM_PUBLISH_MODE", undefined);
  expect(await instagramDestination()).toBe("stories");
  vi.stubEnv("INSTAGRAM_PUBLISH_MODE", "feed");
  expect(await instagramDestination()).toBe("feed");
  expect(await publishToInstagram(story, [await photo("red")])).toBe("published");
  expect(media[0]).toMatchObject({ alt_text: "red", caption: expect.stringContaining(story.summary) });
  expect(media[0].caption).not.toContain("36.5");
  vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", "false");
  expect(await instagramDestination()).toBe("disabled");
  vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", undefined);
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(await instagramDestination()).toBe("disabled");
});

it("publica en el destino recalculado al enviar que le pasa la ruta", async () => {
  // Configured mode says stories, but the route recalculated feed at send time.
  expect(await publishToInstagram(story, [await photo("red")], "feed")).toBe("published");
  expect(media[0]).toMatchObject({ caption: expect.stringContaining(story.summary) });
  vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", "false");
  expect(await publishToInstagram(story, [await photo("red")], "feed")).toBe("disabled");
});

it("registra el ID de una publicación confirmada en privado para excluirla de próximas revisiones", async () => {
  expect(await publishToInstagram(story, [await photo("green")])).toBe("stories");
  expect(blob.put).toHaveBeenCalledWith(
    "private", "instagram-sent/100.json", JSON.stringify({ slug: story.slug }),
    "application/json",
  );
});

it("conserva solo los dos registros de conexión más recientes al guardar un token", async () => {
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID() + randomUUID());
  const records = [3, 2, 1].map(n => ({
    pathname: `instagram-connection/000000000000${n}-token.json`,
    url: "https://private.test/" + n,
  }));
  blob.list.mockResolvedValue(records);
  await saveInstagramToken("token-de-prueba", "55", 3600, 1_700_000_000_000);
  expect(blob.del).toHaveBeenCalledTimes(1);
  expect(blob.del).toHaveBeenCalledWith("private", [records[2].pathname]);
});
