import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { list, put } from "@vercel/blob";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { HERO_TAG, invalidateHero } from "@/lib/content-cache";
import { z } from "zod";
import { preparePhoto, type PhotoMetadata } from "@/lib/image";
import { localData } from "@/lib/storage";

export type HeroContent = {
  title: string; intro: string; secondary: string;
};

export const defaultHeroContent: HeroContent = {
  title: "Viajar sin prisas, despertar frente al horizonte",
  intro: "En Liberty en ruta recorremos carreteras secundarias, acantilados atlánticos y valles de montaña a bordo de nuestra autocaravana. No buscamos coleccionar destinos, sino vivir cada parada con calma y guardar su luz en fotografías.",
  secondary: "Descubre nuestra última salida en fotos y pulsa en una de ellas para leer la historia completa. Más abajo encontrarás todas las paradas del viaje.",
};

export type HeroImage = {
  url: string; alt: string; width: number; height: number;
  caption?: string; metadata?: PhotoMetadata;
  // Editable cover text, stored with the hero record; defaults above.
  content?: HeroContent;
  coordinates?: { latitude: number; longitude: number } | null;
};

// Independent of the first story: this is only the initial hero until the
// member replaces it from the panel (upload or selection).
export const defaultHero: HeroImage = {
  url: "/api/photos/navidad-2026-completa",
  alt: "Familia Molins-Cortés celebrando la Navidad",
  width: 1206, height: 1595,
  caption: "¡Feliz Navidad y feliz 2027!",
  metadata: {
    format: "jpeg", sizeBytes: 311042, exifAvailable: false, gpsAvailable: false,
    origin: "instagram", instagramShortcode: "DhQCTPSDlBe",
  },
};

const record = z.object({
  url: z.string().min(1).max(500), alt: z.string().min(1).max(300),
  width: z.int().positive(), height: z.int().positive(),
  caption: z.string().max(300).optional(),
  content: z.object({
    title: z.string().min(1).max(160),
    intro: z.string().min(1).max(1000),
    secondary: z.string().max(1000),
  }).optional(),
  coordinates: z.object({
    latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
  }).nullable().optional(),
  metadata: z.object({
    format: z.string().max(20), sizeBytes: z.int().nonnegative(),
    capturedAt: z.string().max(40).optional(),
    cameraMake: z.string().max(200).optional(), cameraModel: z.string().max(200).optional(),
    exifAvailable: z.boolean(), gpsAvailable: z.boolean(),
    location: z.string().max(120).optional(), region: z.string().max(120).optional(),
    origin: z.string().max(40).optional(), instagramId: z.string().max(64).optional(),
    instagramShortcode: z.string().max(64).optional(), caption: z.string().max(5000).optional(),
  }).optional(),
});

async function readRecord(): Promise<HeroImage | null> {
  try {
    // Blob listing uses the current time internally: defer to request time
    // so prerendering home/portada never fails in Vercel builds.
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const { blobs } = await list({ prefix: "site/hero-", limit: 100 });
      const latest = blobs.filter(b => b.pathname.endsWith(".json"))
        .sort((a, b) => b.pathname.localeCompare(a.pathname))[0];
      if (!latest) return null;
      const response = await fetch(latest.url, { cache: "no-store" });
      if (!response.ok) return null;
      return record.parse(await response.json());
    }
    const file = path.join(localData(), "site", "hero.json");
    return record.parse(JSON.parse(await readFile(file, "utf8")));
  } catch {
    return null;
  }
}

async function loadHeroImage(): Promise<HeroImage> {
  const hero = (await readRecord()) ?? defaultHero;
  return { ...hero, content: hero.content ?? defaultHeroContent };
}

// Same server-cache treatment as the story catalogue: no list() of
// site/hero-* on every home view; saveRecord invalidates the tag.
async function cachedHeroImage(): Promise<HeroImage> {
  "use cache";
  cacheTag(HERO_TAG);
  cacheLife({ stale: 300, revalidate: 3600, expire: 86400 });
  return loadHeroImage();
}

export async function getHeroImage(): Promise<HeroImage> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return loadHeroImage();
  await connection();
  return cachedHeroImage();
}

async function saveRecord(hero: HeroImage) {
  const parsed = record.parse(hero);
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await put("site/hero-" + Date.now() + ".json", JSON.stringify(parsed), {
      access: "public", addRandomSuffix: false, allowOverwrite: false,
      contentType: "application/json",
    });
  } else {
    const dir = path.join(localData(), "site");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(path.join(dir, "hero.json"), JSON.stringify(parsed), { mode: 0o600 });
  }
  invalidateHero();
  return parsed;
}

/** Upload a new hero photo; metadata (EXIF/GPS/camera/place) is extracted automatically. */
export async function saveHeroUpload(
  file: File, alt: string, caption?: string, content?: HeroContent,
) {
  const { data, width, height, metadata, point } = await preparePhoto(file);
  const key = "photos/" + randomUUID() + ".webp";
  let url = "/api/" + key;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    url = (await put(key, data, {
      access: "public", addRandomSuffix: false, allowOverwrite: false,
      contentType: "image/webp", cacheControlMaxAge: 31536000,
    })).url;
  } else {
    const dir = path.join(localData(), "photos");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(path.join(localData(), key), data, { flag: "wx" });
  }
  const current = await getHeroImage().catch(() => defaultHero);
  return saveRecord({
    url, alt, width, height, caption,
    content: content ?? current.content ?? defaultHeroContent,
    coordinates: point ?? null,
    metadata: { ...metadata, origin: "web" },
  });
}

/** Select an existing published photo as hero, keeping its metadata. */
export async function saveHeroSelection(hero: HeroImage) {
  const current = await getHeroImage().catch(() => defaultHero);
  return saveRecord({ ...hero, content: hero.content ?? current.content ?? defaultHeroContent });
}

/** Change only the cover text (and caption/alt), keeping the current photo. */
export async function saveHeroText(content: HeroContent, caption?: string, alt?: string) {
  const current = await getHeroImage();
  return saveRecord({
    ...current,
    content,
    caption: caption === undefined ? current.caption : caption || undefined,
    alt: alt?.trim() ? alt.trim().slice(0, 300) : current.alt,
  });
}
