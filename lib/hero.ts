import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { list, put } from "@vercel/blob";
import { connection } from "next/server";
import { z } from "zod";
import { preparePhoto, type PhotoMetadata } from "@/lib/image";
import { localData } from "@/lib/storage";

export type HeroImage = {
  url: string; alt: string; width: number; height: number;
  caption?: string; metadata?: PhotoMetadata;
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
  metadata: z.object({
    format: z.string().max(20), sizeBytes: z.int().nonnegative(),
    capturedAt: z.string().max(40).optional(),
    cameraMake: z.string().max(200).optional(), cameraModel: z.string().max(200).optional(),
    exifAvailable: z.boolean(), gpsAvailable: z.boolean(),
    origin: z.string().max(40).optional(), instagramId: z.string().max(64).optional(),
    instagramShortcode: z.string().max(64).optional(), caption: z.string().max(5000).optional(),
  }).optional(),
});

async function readRecord(): Promise<HeroImage | null> {
  try {
    // Blob listing uses the current time internally: defer to request time
    // so prerendering home/portada never fails in Vercel builds.
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      await connection();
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

export async function getHeroImage(): Promise<HeroImage> {
  return (await readRecord()) ?? defaultHero;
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
  return parsed;
}

/** Upload a new hero photo; metadata (EXIF/GPS/camera) is extracted automatically. */
export async function saveHeroUpload(file: File, alt: string, caption?: string) {
  const { data, width, height, metadata } = await preparePhoto(file);
  const key = "photos/" + randomUUID() + ".webp";
  let url = "/api/" + key;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    url = (await put(key, data, {
      access: "public", addRandomSuffix: false, allowOverwrite: false,
      contentType: "image/webp",
    })).url;
  } else {
    const dir = path.join(localData(), "photos");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(path.join(localData(), key), data, { flag: "wx" });
  }
  return saveRecord({ url, alt, width, height, caption, metadata: { ...metadata, origin: "web" } });
}

/** Select an existing published photo as hero, keeping its metadata. */
export async function saveHeroSelection(hero: HeroImage) {
  return saveRecord(hero);
}
