import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, list, put } from "@vercel/blob";
import { connection } from "next/server";
import { z } from "zod";
import publications from "@/content/instagram-stories.json";
import { localData } from "@/lib/storage";
import type { StoryEdit } from "@/lib/admin-story";
import { preparePhoto } from "@/lib/image";

type Publication = (typeof publications)[number];
export type GeoPoint = { latitude: number; longitude: number };
type Photo = Publication["photos"][number] & { point?: GeoPoint };
type Upload = { file: File; alt: string; point?: GeoPoint };
export type Story = Omit<Publication, "location" | "region" | "coordinates" | "photos"> & {
  location: string | null;
  region: string | null;
  coordinates: (GeoPoint & { source: string }) | null;
  photos: Photo[];
  startDate?: string;
  endDate?: string;
};
export type NewStory = Omit<Story, "photos" | "source" | "location" | "region"> & {
  location: string;
  region: string;
};

export class StoryError extends Error {
  constructor(message: string, readonly status: 400 | 409) { super(message); }
}

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);
const text = z.string().min(1);
const point = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) });
const record = z.object({
  slug, title: text, location: text, region: text, summary: text, source: z.literal(""),
  publishedAt: z.iso.datetime(),
  startDate: z.iso.date().optional(), endDate: z.iso.date().optional(),
  coordinates: point.extend({ source: z.literal("") }).nullable(),
  photos: z.array(z.object({
    point: point.optional(),
    url: z.string().regex(/^(?:https:\/\/[a-z\d-]+\.public\.blob\.vercel-storage\.com|\/api)\/photos\/[a-f\d-]{36}\.webp$/),
    alt: text, width: z.int().positive(), height: z.int().positive(), sha256: z.string().regex(/^[a-f\d]{64}$/),
  })).min(1),
});

const instagramRecord = record.extend({
  slug: z.string().regex(/^instagram-\d+-[a-f0-9]{8}$/),
  source: z.union([z.literal(""), z.string().regex(/^https:\/\/www\.instagram\.com\/p\/[\w-]+\/$/)]),
  location: z.null(), region: z.null(), coordinates: z.null(),
});
type InstagramStory = Omit<z.infer<typeof instagramRecord>, "photos">;

export const place = z.object({
  slug, location: text.max(120), region: text.max(120),
  coordinates: record.shape.coordinates,
});
const revision = place.extend({ updatedAt: z.iso.datetime() });
const importedUrls = new Set(publications.flatMap(story => story.photos.map(photo => photo.url)));
const photo = record.shape.photos.element;
const edit = revision.extend({
  kind: z.literal("edit"),
  title: text.max(120), summary: text.max(5000),
  location: text.max(120).nullable(), region: text.max(120).nullable(),
  startDate: z.iso.date().optional(), endDate: z.iso.date().optional(),
  album: z.array(photo.extend({
    url: z.union([photo.shape.url, z.string().refine(url => importedUrls.has(url))]),
  })).min(1),
});
function ordered({ startDate, endDate }: { startDate?: string; endDate?: string }) {
  return !startDate && !endDate || Boolean(startDate && endDate && startDate <= endDate);
}
const stored = z.union([record.refine(ordered), instagramRecord, edit.refine(ordered), revision.strict()]);
type Revision = z.infer<typeof revision> | z.infer<typeof edit>;

export function storyVersion(story: Story) {
  return createHash("sha256").update(JSON.stringify(story)).digest("hex");
}

async function localStories() {
  const dir = path.join(localData(), "stories");
  const files = await readdir(dir).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  return Promise.all(files.filter(name => name.endsWith(".json")).map(async name =>
    stored.parse(JSON.parse(await readFile(path.join(dir, name), "utf8")))));
}

async function blobStories() {
  const stories: z.infer<typeof stored>[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: "stories/", limit: 20, cursor });
    const batch = await Promise.all(page.blobs.filter(blob => blob.pathname.endsWith(".json")).map(async blob => {
      const response = await fetch(blob.url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error("No se pudo leer la historia");
      return stored.parse(await response.json());
    }));
    stories.push(...batch);
    cursor = page.cursor;
  } while (cursor);
  return stories;
}

export async function getStories(): Promise<Story[]> {
  await connection();
  const added = process.env.BLOB_READ_WRITE_TOKEN ? await blobStories() : await localStories();
  const stories: Story[] = [...publications];
  const changes: Revision[] = [];
  for (const entry of added) {
    if ("photos" in entry) stories.push(entry);
    else changes.push(entry);
  }
  const catalog = new Map(stories.map(story => [story.slug, story]));
  // Location-only changes must not undo the title, dates or album of an earlier edit.
  for (const change of changes.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))) {
    const current = catalog.get(change.slug);
    if (!current) continue;
    const { location, region, coordinates } = change;
    const next: Story = { ...current, location, region, coordinates };
    if ("album" in change) {
      const { title, summary, startDate, endDate, album } = change;
      if (coordinates && current.coordinates?.latitude === coordinates.latitude &&
          current.coordinates.longitude === coordinates.longitude) next.coordinates = current.coordinates;
      catalog.set(change.slug, { ...next, title, summary, startDate, endDate, photos: album });
    } else catalog.set(change.slug, next);
  }
  return [...catalog.values()].sort((a, b) =>
    (b.startDate || b.publishedAt).localeCompare(a.startDate || a.publishedAt));
}

export async function saveLocation(input: z.infer<typeof place>) {
  const update = place.parse(input);
  if (!(await getStories()).some(story => story.slug === update.slug)) {
    throw new StoryError("La historia no existe.", 400);
  }
  const change = { ...update, updatedAt: new Date().toISOString() };
  await saveRevision(change);
}

async function saveRevision(change: Revision) {
  const id = ("album" in change ? "edit-" : "location-") + randomUUID();
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await put("stories/" + id + ".json", JSON.stringify(change), {
      access: "public", contentType: "application/json", addRandomSuffix: false, allowOverwrite: false,
    });
  } else await publishLocal(change, id);
}

function duplicate() {
  return new StoryError("Ya existe una historia con ese enlace.", 409);
}

async function publishLocal(story: Story | Revision, id = story.slug) {
  const dir = path.join(localData(), "stories");
  await mkdir(dir, { recursive: true });
  const temp = path.join(dir, randomUUID());
  await writeFile(temp, JSON.stringify(story), { flag: "wx" });
  try {
    // A hard link makes a complete record visible atomically without replacing a concurrent upload.
    await link(temp, path.join(dir, id + ".json"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw duplicate();
    throw error;
  } finally {
    await unlink(temp).catch(() => undefined);
  }
}

export async function createStory(story: NewStory | InstagramStory, photos: Upload[]) {
  if (!slug.safeParse(story.slug).success || !photos.length ||
      (!("source" in story) && photos.reduce((sum, photo) => sum + photo.file.size, 0) > 4_000_000)) {
    throw new StoryError("Revisa el enlace y el tamaño de las fotos.", 400);
  }
  if (publications.some(post => post.slug === story.slug)) throw duplicate();
  await withPhotos(photos, async added => {
    const post = "source" in story
      ? instagramRecord.parse({ ...story, photos: added })
      : record.refine(ordered).parse({ ...story, source: "", photos: added });
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      await put("stories/" + story.slug + ".json", JSON.stringify(post), {
        access: "public", addRandomSuffix: false, allowOverwrite: false, contentType: "application/json",
      });
    } else await publishLocal(post);
  });
}

export async function saveStoryEdit(input: StoryEdit) {
  const { slug, version, title, summary, startDate, endDate, coordinates, location, region, photos, photoIds, descriptions } = input;
  const current = (await getStories()).find(story => story.slug === slug);
  if (!current) throw new StoryError("La historia no existe.", 400);
  if (version !== storyVersion(current)) {
    throw new StoryError("La historia ha cambiado. Recarga la página para revisar la última versión.", 409);
  }
  if (photoIds.some(id => id !== "new" && !current.photos[Number(id)])) {
    throw new StoryError("Revisa las fotos de la historia.", 400);
  }
  const uploads = photos.map(file => ({ file, alt: "" }));
  await withPhotos(uploads, async added => {
    let index = 0;
    const album = photoIds.map((id, i) => ({
      ...(id === "new" ? added[index++] : current.photos[Number(id)]), alt: descriptions[i],
      ...(input.points.length && { point: input.points[i] ?? undefined }),
    }));
    await saveRevision(edit.refine(ordered).parse({
      kind: "edit", slug, title, summary, album, updatedAt: new Date().toISOString(),
      startDate: startDate || undefined, endDate: endDate || undefined,
      location: location || null, region: region || null,
      coordinates: coordinates && { ...coordinates, source: "" },
    }));
  });
}

// On a failed write only discard files created by this request.
async function withPhotos(photos: Upload[], commit: (added: Story["photos"]) => Promise<void>) {
  const remote = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const added: Story["photos"] = [];
  const options = { access: "public", addRandomSuffix: false, allowOverwrite: false } as const;
  if (!remote && photos.length) await mkdir(path.join(localData(), "photos"), { recursive: true });
  try {
    for (const { file, alt, point } of photos) {
      const { data, ...metadata } = await preparePhoto(file).catch(() => {
        throw new StoryError("Comprueba que cada foto sea JPEG, PNG o WebP válida, de hasta 40 megapíxeles.", 400);
      });
      const key = "photos/" + randomUUID() + ".webp";
      let url = "/api/" + key;
      if (remote) url = (await put(key, data, { ...options, contentType: "image/webp" })).url;
      else await writeFile(path.join(localData(), key), data, { flag: "wx" });
      added.push({ url, alt, ...metadata, point });
    }
    await commit(added);
  } catch (error) {
    await Promise.allSettled(added.map(({ url }) =>
      remote ? del(url) : unlink(path.join(localData(), "photos", path.basename(url)))));
    throw error;
  }
}
