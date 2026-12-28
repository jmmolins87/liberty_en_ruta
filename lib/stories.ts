import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  deleteObjects, listObjects, publicKeyFromUrl, putObject,
  rewriteLegacyPublicUrl, StorageConflictError, storageConfigured,
} from "@/lib/object-storage";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { invalidateStories, STORIES_TAG } from "@/lib/content-cache";
import { z } from "zod";
import publications from "@/content/instagram-stories.json";
import { localData } from "@/lib/storage";
import { nearbyPlace } from "@/lib/photo-location";
import type { StoryEdit } from "@/lib/admin-story";
import { preparePhoto, type PhotoMetadata } from "@/lib/image";

type Publication = (typeof publications)[number];
export type GeoPoint = { latitude: number; longitude: number };
type Photo = Omit<Publication["photos"][number], "metadata"> & { point?: GeoPoint; metadata?: PhotoMetadata };
// point: null means the member explicitly removed the photo point, so the
// file GPS must not resurrect it; undefined lets the GPS fill it in.
type Upload = { file: File; alt: string; point?: GeoPoint | null; origin?: string; instagramId?: string; instagramShortcode?: string; caption?: string };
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
    url: z.string().regex(/^(?:https:\/\/(?:[a-z\d-]+\.public\.blob\.vercel-storage\.com|[a-z\d-]+\.supabase\.co\/storage\/v1\/object\/public\/[a-z\d-_]+)|\/api)\/photos\/[a-f\d-]{36}\.webp$/),
    alt: text, width: z.int().positive(), height: z.int().positive(), sha256: z.string().regex(/^[a-f\d]{64}$/),
    metadata: z.object({
      format: text.max(20), sizeBytes: z.int().nonnegative(),
      capturedAt: z.string().max(40).optional(),
      cameraMake: text.max(200).optional(), cameraModel: text.max(200).optional(),
      exifAvailable: z.boolean(), gpsAvailable: z.boolean(),
      location: text.max(120).optional(), region: text.max(120).optional(),
      origin: text.max(40).optional(), instagramId: text.max(64).optional(),
      instagramShortcode: text.max(64).optional(), caption: text.max(5000).optional(),
    }).optional(),
  })).min(1),
});

const instagramRecord = record.extend({
  slug: z.string().regex(/^instagram-\d+-[a-f0-9]{8}$/),
  source: z.union([z.literal(""), z.string().regex(/^https:\/\/www\.instagram\.com\/p\/[\w-]+\/$/)]),
  // Null until the imported photos' own metadata (GPS/XMP/IPTC) proves a
  // place; createStory fills these from that metadata, never by guessing.
  location: text.max(120).nullable(), region: text.max(120).nullable(),
  coordinates: point.extend({ source: z.literal("") }).nullable(),
});
type InstagramStory = Omit<z.infer<typeof instagramRecord>, "photos">;

export const place = z.object({
  slug, location: text.max(120), region: text.max(120),
  coordinates: record.shape.coordinates,
});
const baseVersion = z.string().regex(/^[a-f0-9]{64}$/).optional();
const revision = place.extend({ updatedAt: z.iso.datetime(), baseVersion });
// Imported catalogue photos keep their identity by bucket key, so an edit
// validates whether the album still carries the legacy Blob URL or the
// rewritten Supabase URL for the same object.
const importedKeys = new Set(publications.flatMap(story =>
  story.photos.map(photo => publicKeyFromUrl(photo.url)).filter(Boolean)));
const photo = record.shape.photos.element;
const edit = revision.extend({
  kind: z.literal("edit"),
  title: text.max(120), summary: text.max(5000),
  location: text.max(120).nullable(), region: text.max(120).nullable(),
  startDate: z.iso.date().optional(), endDate: z.iso.date().optional(),
  album: z.array(photo.extend({
    url: z.union([photo.shape.url, z.string().refine(url => {
      const key = publicKeyFromUrl(url);
      return key !== null && importedKeys.has(key);
    })]),
  })).min(1),
});
function ordered({ startDate, endDate }: { startDate?: string; endDate?: string }) {
  return !startDate && !endDate || Boolean(startDate && endDate && startDate <= endDate);
}
const tombstone = z.object({
  kind: z.literal("deleted"), slug, deletedAt: z.iso.datetime(),
});
const stored = z.union([record.refine(ordered), instagramRecord, edit.refine(ordered), revision.strict(), tombstone]);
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

async function remoteEntries(): Promise<AddedEntry[]> {
  const objects = (await listObjects("public", "stories"))
    .filter(item => item.pathname.endsWith(".json"));
  const batch = await Promise.all(objects.map(async (item): Promise<AddedEntry | null> => {
    const response = await fetch(item.url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("No se pudo leer la historia");
    let value: unknown;
    try {
      value = await response.json();
    } catch {
      console.warn("Historia almacenada ilegible; se omite:", item.pathname);
      return null;
    }
    const entry = parseEntry(item.pathname, value);
    return entry ? { name: item.pathname, url: item.url, entry } : null;
  }));
  return batch.filter((item): item is AddedEntry => item !== null);
}

function addedEntries() {
  return storageConfigured() ? remoteEntries() : localEntries();
}

async function loadStories(): Promise<Story[]> {
  const added = (await addedEntries()).map(({ entry }) => entry);
  const stories: Story[] = [...publications];
  const changes: Revision[] = [];
  const deleted = new Set<string>();
  for (const entry of added) {
    if ("kind" in entry && entry.kind === "deleted") deleted.add(entry.slug);
    else if ("photos" in entry) stories.push(entry);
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
  return [...catalog.values()]
    .filter(story => !deleted.has(story.slug))
    // Legacy records may carry the 0,0 no-GPS sentinel; present it as no
    // coordinates everywhere (web, panel inputs and map) instead of 0°.
    .map(story => ({
      ...story,
      photos: story.photos.map(photo => ({ ...photo, url: rewriteLegacyPublicUrl(photo.url) })),
    }))
    .map(story => {
      const zero = (point?: GeoPoint | null) =>
        point && point.latitude === 0 && point.longitude === 0;
      if (!zero(story.coordinates) && !story.photos.some(photo => zero(photo.point))) return story;
      return {
        ...story,
        coordinates: zero(story.coordinates) ? null : story.coordinates,
        photos: story.photos.map(photo => zero(photo.point) ? { ...photo, point: undefined } : photo),
      };
    })
    .sort((a, b) =>
      (b.startDate || b.publishedAt).localeCompare(a.startDate || a.publishedAt));
}

// Remote catalogue cached on the server: without this every page view
// ran list() (an Advanced Request) plus a download of every story JSON.
// Mutations invalidate the tag with expire: 0, so reads after a save are
// fresh; the hourly revalidate only covers changes made outside the app.
// Local/test data (no remote storage) bypasses the cache entirely.
async function cachedStories(): Promise<Story[]> {
  "use cache";
  cacheTag(STORIES_TAG);
  cacheLife({ stale: 300, revalidate: 3600, expire: 86400 });
  return loadStories();
}

export async function getStories(): Promise<Story[]> {
  if (!storageConfigured()) return loadStories();
  // Defer to request time as before, so builds never list storage; the cached
  // catalogue itself is shared across requests until a mutation invalidates.
  await connection();
  return cachedStories();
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
  invalidateStories();
}

async function saveRevision(change: Revision, base: string) {
  // Compare-and-swap by name: the revision file is derived from the version
  // it was based on and is created without overwriting, so two concurrent
  // saves from the same base (edit or location) cannot both win — the loser
  // gets a 409 instead of silently overwriting the winner.
  const id = "revision-" + change.slug + "-" +
    createHash("sha256").update(base).digest("hex").slice(0, 16);
  try {
    if (storageConfigured()) {
      await putObject("public", "stories/" + id + ".json", JSON.stringify(change),
        "application/json");
    } else await publishLocal(change, id);
  } catch (error) {
    if (error instanceof StoryError && error.status === 409) throw stale();
    if (error instanceof StorageConflictError) throw stale();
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
    await Promise.allSettled(obsolete.map(({ name }) =>
      storageConfigured()
        ? deleteObjects("public", [name])
        : unlink(path.join(localData(), "stories", path.basename(name)))));
  } catch {
    console.warn("No se pudieron retirar revisiones anteriores de una historia.");
  }
}

function duplicate() {
  return new StoryError("Ya existe una historia con ese enlace.", 409);
}

async function publishLocal(story: Story | Revision | z.infer<typeof tombstone>, id = story.slug) {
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

/**
 * Place proven by the uploaded photos themselves: the first GPS point
 * (rounded in preparePhoto), the XMP/IPTC place names when present, and
 * the nearest locality to that point for whichever name is missing.
 * Nothing is invented: with no GPS and no place names this returns nulls.
 */
function derivedPlace(added: Story["photos"]) {
  const point = added.find(photo => photo.point &&
    !(photo.point.latitude === 0 && photo.point.longitude === 0))?.point;
  const metadata = added.map(photo => photo.metadata);
  const nearby = point ? nearbyPlace(point.latitude, point.longitude) : null;
  return {
    location: metadata.find(item => item?.location)?.location || nearby?.location || null,
    region: metadata.find(item => item?.region)?.region || nearby?.region || null,
    coordinates: point ? { ...point, source: "" as const } : null,
  };
}

export async function createStory(story: NewStory | InstagramStory, photos: Upload[]) {
  if (!slug.safeParse(story.slug).success || !photos.length || photos.length > maxPhotos ||
      (!("source" in story) && photos.reduce((sum, photo) => sum + photo.file.size, 0) > 4_000_000)) {
    throw new StoryError(
      `Revisa el enlace, el número de fotos (máximo ${maxPhotos}) y el tamaño de las fotos.`, 400);
  }
  if (publications.some(post => post.slug === story.slug)) throw duplicate();
  // A retry of an idempotent create (or an import) collides here before any
  // photo is uploaded again. A deleted slug stays deleted.
  const entries = await addedEntries();
  if (entries.some(({ entry }) => "kind" in entry && entry.kind === "deleted" && entry.slug === story.slug)) {
    throw new StoryError("Esa historia se borró de la web y su enlace no se puede reutilizar.", 409);
  }
  if ((await getStories()).some(post => post.slug === story.slug)) throw duplicate();
  await withPhotos(photos, async added => {
    const derived = derivedPlace(added);
    let post;
    if ("source" in story) {
      post = instagramRecord.parse({
        ...story,
        location: story.location || derived.location,
        region: story.region || derived.region,
        coordinates: story.coordinates || derived.coordinates,
        photos: added,
      });
    } else {
      const location = story.location.trim() || derived.location || "";
      const region = story.region.trim() || derived.region || "";
      if (!location || !region) {
        throw new StoryError(
          "Añade el lugar y la provincia o región: las fotos no traen GPS ni localización en sus metadatos.", 400);
      }
      post = record.refine(ordered).parse({
        ...story, location, region,
        coordinates: story.coordinates || derived.coordinates,
        source: "", photos: added,
      });
    }
    try {
      if (storageConfigured()) {
        await putObject("public", "stories/" + story.slug + ".json",
          JSON.stringify(post), "application/json");
      } else await publishLocal(post);
      invalidateStories();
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
  const newIndexes = photoIds.flatMap((id, i) => id === "new" ? [i] : []);
  const uploads = photos.map((file, i) => ({
    file, alt: "",
    point: input.points.length ? input.points[newIndexes[i]] ?? null : undefined,
  }));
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
    // New photos can complete an empty place from their own metadata;
    // values the member typed (or deliberately kept) are never overwritten,
    // and clearing a place without adding photos stays cleared.
    const derived = derivedPlace(added);
    savedAt = revisionTime();
    const change = edit.refine(ordered).parse({
      kind: "edit", slug, title, summary, album, updatedAt: savedAt, baseVersion: version,
      startDate: startDate || undefined, endDate: endDate || undefined,
      location: location || derived.location, region: region || derived.region,
      coordinates: coordinates ? { ...coordinates, source: "" } : derived.coordinates,
    });
    savedName = await saveRevision(change, version);
  });
  invalidateStories();
  await removeSupersededRevisions(slug, savedName, savedAt);
}

/**
 * Deletes a story from the web only. A tombstone record hides it from the
 * catalogue (including the initial Instagram catalogue, which lives in the
 * repository), its added records/revisions are removed best-effort, and
 * photo files no remaining story (or the hero) references are deleted
 * best-effort. Instagram is never touched here: the panel asks explicitly
 * and, since the Instagram Login API cannot delete media, guides the
 * member to remove it in the Instagram app if they choose to.
 */
export async function deleteStory(slugValue: string, expectedVersion?: string) {
  if (!slug.safeParse(slugValue).success) {
    throw new StoryError("La historia no existe.", 400);
  }
  const catalog = await getStories();
  const current = catalog.find(story => story.slug === slugValue);
  if (!current) throw new StoryError("La historia no existe o ya se borró.", 400);
  if (expectedVersion && expectedVersion !== storyVersion(current)) throw stale();

  const record = { kind: "deleted" as const, slug: slugValue, deletedAt: revisionTime() };
  const id = "deleted-" + slugValue;
  try {
    if (storageConfigured()) {
      await putObject("public", "stories/" + id + ".json", JSON.stringify(record),
        "application/json");
    } else await publishLocal(record, id);
  } catch (error) {
    if (error instanceof StoryError && error.status === 409) {
      throw new StoryError("La historia ya se borró.", 409);
    }
    if (error instanceof StorageConflictError) {
      throw new StoryError("La historia ya se borró.", 409);
    }
    throw error;
  }

  invalidateStories();

  // The tombstone already hides the story; record/photo cleanup is
  // best-effort and reported, never a reason to resurrect it.
  const remaining = catalog.filter(story => story.slug !== slugValue);
  const referenced = new Set(remaining.flatMap(story => story.photos.map(photo => photo.url)));
  const { getHeroImage } = await import("@/lib/hero");
  const hero = await getHeroImage().catch(() => null);
  if (hero) referenced.add(hero.url);

  let photosRemoved = 0;
  let photosFailed = 0;
  const ownPhotos = [...new Set(current.photos.map(photo => photo.url))]
    .filter(url => !referenced.has(url));
  for (const url of ownPhotos) {
    try {
      const local = url.match(/^\/api\/photos\/([a-f\d-]{36}\.webp)$/);
      if (local) await unlink(path.join(localData(), "photos", local[1]));
      else if (publicKeyFromUrl(url)) {
        // Baseline catalogue photos live in remote storage; without it
        // configured they cannot be removed and must be reported as such.
        if (!storageConfigured()) throw new Error("Foto remota no disponible");
        await deleteObjects("public", [publicKeyFromUrl(url)!]);
      }
      else continue;
      photosRemoved++;
    } catch {
      photosFailed++;
    }
  }

  try {
    const entries = await addedEntries();
    const obsolete = entries.filter(({ entry }) =>
      "slug" in entry && entry.slug === slugValue &&
      !("kind" in entry && entry.kind === "deleted"));
    await Promise.allSettled(obsolete.map(({ name }) =>
      storageConfigured()
        ? deleteObjects("public", [name])
        : unlink(path.join(localData(), "stories", path.basename(name)))));
  } catch {
    console.warn("No se pudieron retirar los registros de una historia borrada.");
  }
  return { slug: slugValue, photosRemoved, photosFailed };
}

// On a failed write only discard files created by this request.
async function withPhotos(photos: Upload[], commit: (added: Story["photos"]) => Promise<void>) {
  const remote = storageConfigured();
  const added: Story["photos"] = [];
  const options = { cacheControl: "31536000" } as const;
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
      if (remote) url = (await putObject("public", key, data, "image/webp", options)).url;
      else await writeFile(path.join(localData(), key), data, { flag: "wx" });
      added.push({ url, alt, ...metadata, point: point === null ? undefined : point ?? gpsPoint, metadata: { ...photoMetadata, origin: origin ?? "web", instagramId, instagramShortcode, caption } });
    }
    await commit(added);
  } catch (error) {
    await Promise.allSettled(added.map(({ url }) =>
      remote
        ? deleteObjects("public", [publicKeyFromUrl(url) ?? url])
        : unlink(path.join(localData(), "photos", path.basename(url)))));
    throw error;
  }
}
