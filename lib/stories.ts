import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, list, put } from "@vercel/blob";
import { connection } from "next/server";
import { z } from "zod";
import publications from "@/content/instagram-stories.json";
import { localData } from "@/lib/storage";
import type { StoryEdit } from "@/lib/admin-story";
import { preparePhoto, type PhotoMetadata } from "@/lib/image";

type Publication = (typeof publications)[number];
export type GeoPoint = { latitude: number; longitude: number };
type Photo = Omit<Publication["photos"][number], "metadata"> & { point?: GeoPoint; metadata?: PhotoMetadata };
type Upload = { file: File; alt: string; point?: GeoPoint; origin?: string; instagramId?: string; instagramShortcode?: string; caption?: string };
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

// Keep in sync with maxPhotos in app/admin/prepare-photos.ts.
const maxPhotos = 20;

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
    metadata: z.object({
      format: text.max(20), sizeBytes: z.int().nonnegative(),
      capturedAt: z.string().max(40).optional(),
      cameraMake: text.max(200).optional(), cameraModel: text.max(200).optional(),
      exifAvailable: z.boolean(), gpsAvailable: z.boolean(),
      origin: text.max(40).optional(), instagramId: text.max(64).optional(),
      instagramShortcode: text.max(64).optional(), caption: text.max(5000).optional(),
    }).optional(),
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
const baseVersion = z.string().regex(/^[a-f0-9]{64}$/).optional();
const revision = place.extend({ updatedAt: z.iso.datetime(), baseVersion });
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
type AddedEntry = { name: string; url?: string; entry: z.infer<typeof stored> };

// One corrupt or invalid JSON record must not take the whole catalogue down:
// it is skipped (and logged by name only) while every other story still
// loads. A failed download is different — that still aborts, so a partial
// catalogue is never presented as complete.
function parseEntry(name: string, value: unknown): z.infer<typeof stored> | null {
  const result = stored.safeParse(value);
  if (!result.success) {
    console.warn("Historia almacenada no válida; se omite:", name);
    return null;
  }
  return result.data;
}

async function localEntries(): Promise<AddedEntry[]> {
  const dir = path.join(localData(), "stories");
  const files = await readdir(dir).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const entries = await Promise.all(files.filter(name => name.endsWith(".json")).map(async name => {
    let value: unknown;
    try {
      value = JSON.parse(await readFile(path.join(dir, name), "utf8"));
    } catch {
      console.warn("Historia almacenada ilegible; se omite:", name);
      return null;
    }
    const entry = parseEntry(name, value);
    return entry ? { name, entry } : null;
  }));
  return entries.filter((item): item is AddedEntry => item !== null);
}

async function blobEntries(): Promise<AddedEntry[]> {
  const entries: AddedEntry[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: "stories/", limit: 20, cursor });
    const batch = await Promise.all(page.blobs.filter(blob => blob.pathname.endsWith(".json")).map(async (blob): Promise<AddedEntry | null> => {
      const response = await fetch(blob.url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error("No se pudo leer la historia");
      let value: unknown;
      try {
        value = await response.json();
      } catch {
        console.warn("Historia almacenada ilegible; se omite:", blob.pathname);
        return null;
      }
      const entry = parseEntry(blob.pathname, value);
      return entry ? { name: blob.pathname, url: blob.url, entry } : null;
    }));
    entries.push(...batch.filter((item): item is AddedEntry => item !== null));
    cursor = page.cursor;
  } while (cursor);
  return entries;
}

function addedEntries() {
  return process.env.BLOB_READ_WRITE_TOKEN ? blobEntries() : localEntries();
}

export async function getStories(): Promise<Story[]> {
  await connection();
  const added = (await addedEntries()).map(({ entry }) => entry);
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

export function storyVersion(story: Story) {
  return createHash("sha256").update(JSON.stringify(story)).digest("hex");
}

// Revisions applied in updatedAt order need distinct timestamps even when two
// saves land in the same millisecond on this instance.
let lastRevisionAt = 0;
function revisionTime() {
  lastRevisionAt = Math.max(Date.now(), lastRevisionAt + 1);
  return new Date(lastRevisionAt).toISOString();
}

const stale = () => new StoryError(
  "La historia ha cambiado. Recarga la página para revisar la última versión.", 409);

export async function saveLocation(input: z.infer<typeof place>, expectedVersion?: string) {
  const update = place.parse(input);
  const current = (await getStories()).find(story => story.slug === update.slug);
  if (!current) throw new StoryError("La historia no existe.", 400);
  const base = storyVersion(current);
  if (expectedVersion && expectedVersion !== base) throw stale();
  const change = { ...update, updatedAt: revisionTime(), baseVersion: base };
  await saveRevision(change, base);
}

async function saveRevision(change: Revision, base: string) {
  // Compare-and-swap by name: the revision file is derived from the version
  // it was based on and is created without overwriting, so two concurrent
  // saves from the same base (edit or location) cannot both win — the loser
  // gets a 409 instead of silently overwriting the winner.
  const id = "revision-" + change.slug + "-" +
    createHash("sha256").update(base).digest("hex").slice(0, 16);
  try {
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      await put("stories/" + id + ".json", JSON.stringify(change), {
        access: "public", contentType: "application/json", addRandomSuffix: false, allowOverwrite: false,
      });
    } else await publishLocal(change, id);
  } catch (error) {
    if (error instanceof StoryError && error.status === 409) throw stale();
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const existing = await list({ prefix: "stories/" + id + ".json", limit: 1 }).catch(() => null);
      if (existing?.blobs.length) throw stale();
    }
    throw error;
  }
  return id + ".json";
}

// Retention mitigation: a full edit supersedes every earlier revision of the
// same story, so those public JSON files (old titles, places and points) are
// removed best-effort once the edit is safely stored. Revisions newer than
// the edit are kept, and a cleanup failure never fails the save. The original
// story record itself is not rewritten here; compacting that needs a
// separate, reviewed migration.
async function removeSupersededRevisions(slugValue: string, keepName: string, before: string) {
  try {
    const entries = await addedEntries();
    const obsolete = entries.filter((item): item is AddedEntry & { entry: Revision } =>
      !("photos" in item.entry) && item.entry.slug === slugValue &&
      !item.name.endsWith(keepName) &&
      (item.entry as Revision).updatedAt < before);
    await Promise.allSettled(obsolete.map(({ name, url }) =>
      process.env.BLOB_READ_WRITE_TOKEN
        ? del(url ?? name)
        : unlink(path.join(localData(), "stories", path.basename(name)))));
  } catch {
    console.warn("No se pudieron retirar revisiones anteriores de una historia.");
  }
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
  if (!slug.safeParse(story.slug).success || !photos.length || photos.length > maxPhotos ||
      (!("source" in story) && photos.reduce((sum, photo) => sum + photo.file.size, 0) > 4_000_000)) {
    throw new StoryError(
      `Revisa el enlace, el número de fotos (máximo ${maxPhotos}) y el tamaño de las fotos.`, 400);
  }
  if (publications.some(post => post.slug === story.slug)) throw duplicate();
  // A retry of an idempotent create (or an import) collides here before any
  // photo is uploaded again.
  if ((await getStories()).some(post => post.slug === story.slug)) throw duplicate();
  await withPhotos(photos, async added => {
    const post = "source" in story
      ? instagramRecord.parse({ ...story, photos: added })
      : record.refine(ordered).parse({ ...story, source: "", photos: added });
    try {
      if (process.env.BLOB_READ_WRITE_TOKEN) {
        await put("stories/" + story.slug + ".json", JSON.stringify(post), {
          access: "public", addRandomSuffix: false, allowOverwrite: false, contentType: "application/json",
        });
      } else await publishLocal(post);
    } catch (error) {
      if (error instanceof StoryError) throw error;
      // A concurrent create with the same slug won the race between the
      // check above and this write; report it as the duplicate it is.
      if ((await getStories().catch(() => [])).some(post => post.slug === story.slug)) throw duplicate();
      throw error;
    }
  });
}

export async function saveStoryEdit(input: StoryEdit) {
  const { slug, version, title, summary, startDate, endDate, coordinates, location, region, photos, photoIds, descriptions } = input;
  const current = (await getStories()).find(story => story.slug === slug);
  if (!current) throw new StoryError("La historia no existe.", 400);
  if (version !== storyVersion(current)) throw stale();
  if (photoIds.length > maxPhotos || photoIds.some(id => id !== "new" && !current.photos[Number(id)])) {
    throw new StoryError(`Revisa las fotos de la historia (máximo ${maxPhotos}).`, 400);
  }
  const uploads = photos.map(file => ({ file, alt: "" }));
  let savedName = "";
  let savedAt = "";
  await withPhotos(uploads, async added => {
    // Re-check after uploading: another save may have landed meanwhile. The
    // deterministic revision name in saveRevision closes the remaining race.
    const latest = (await getStories()).find(story => story.slug === slug);
    if (!latest || storyVersion(latest) !== version) throw stale();
    let index = 0;
    const album = photoIds.map((id, i) => ({
      ...(id === "new" ? added[index++] : current.photos[Number(id)]), alt: descriptions[i],
      ...(input.points.length && { point: input.points[i] ?? undefined }),
    }));
    savedAt = revisionTime();
    const change = edit.refine(ordered).parse({
      kind: "edit", slug, title, summary, album, updatedAt: savedAt, baseVersion: version,
      startDate: startDate || undefined, endDate: endDate || undefined,
      location: location || null, region: region || null,
      coordinates: coordinates && { ...coordinates, source: "" },
    });
    savedName = await saveRevision(change, version);
  });
  await removeSupersededRevisions(slug, savedName, savedAt);
}

// On a failed write only discard files created by this request.
async function withPhotos(photos: Upload[], commit: (added: Story["photos"]) => Promise<void>) {
  const remote = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const added: Story["photos"] = [];
  const options = { access: "public", addRandomSuffix: false, allowOverwrite: false } as const;
  if (!remote && photos.length) await mkdir(path.join(localData(), "photos"), { recursive: true });
  try {
    for (const { file, alt, point, origin, instagramId, instagramShortcode, caption } of photos) {
      const { data, point: gpsPoint, metadata: photoMetadata, ...metadata } = await preparePhoto(file).catch(() => {
        throw new StoryError(
          "Comprueba que cada foto sea JPEG, PNG, WebP o HEIC/HEIF válida, de hasta 40 megapíxeles. " +
          "Si es HEIC y sigue fallando, expórtala como JPEG.", 400);
      });
      const key = "photos/" + randomUUID() + ".webp";
      let url = "/api/" + key;
      if (remote) url = (await put(key, data, { ...options, contentType: "image/webp" })).url;
      else await writeFile(path.join(localData(), key), data, { flag: "wx" });
      added.push({ url, alt, ...metadata, point: point ?? gpsPoint, metadata: { ...photoMetadata, origin, instagramId, instagramShortcode, caption } });
    }
    await commit(added);
  } catch (error) {
    await Promise.allSettled(added.map(({ url }) =>
      remote ? del(url) : unlink(path.join(localData(), "photos", path.basename(url)))));
    throw error;
  }
}
