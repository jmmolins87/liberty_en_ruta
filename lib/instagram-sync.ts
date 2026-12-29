import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import publications from "@/content/instagram-stories.json";
import {
  publishToInstagram, type InstagramDestination, type InstagramResult,
} from "@/lib/instagram-publish";
import { createHash } from "node:crypto";
import { getHeroImage } from "@/lib/hero";
import { deletePrivate, localData, privateFile, privateRecords, savePrivate } from "@/lib/storage";
import { getStories, type NewStory, type Story } from "@/lib/stories";

/**
 * Outgoing half of the Instagram sync review that runs on every entry to
 * the private area. A web story still needs Instagram when it was created
 * on the web and no confirmed web -> Instagram publication is recorded for
 * it. Stories that came from Instagram (the initial catalogue, an import,
 * or photos carrying Instagram origin metadata) are never offered back, so
 * entering the panel cannot suggest republishing what Instagram already
 * has. Nothing here publishes: the panel asks first and only an explicit
 * member confirmation reaches publishExistingStory.
 */
export type OutgoingStory = {
  slug: string;
  title: string;
  summary: string;
  location: string | null;
  region: string | null;
  publishedAt: string;
  photoCount: number;
  image: string;
  kind: "historia" | "portada";
};

const baselineSlugs = new Set(publications.map(story => story.slug));
const sentRecord = z.object({ slug: z.string().min(1) });

function cameFromInstagram(story: Story) {
  return baselineSlugs.has(story.slug) ||
    /^instagram-\d+-[a-f0-9]{8}$/.test(story.slug) ||
    /^https:\/\/(?:www\.)?instagram\.com\//i.test(story.source) ||
    story.photos.some(photo => photo.metadata?.origin === "instagram" ||
      photo.metadata?.instagramId || photo.metadata?.instagramShortcode);
}

export function webStoriesPendingInstagram(
  catalog: Story[],
  sentSlugs: ReadonlySet<string>,
  dirtySlugs: ReadonlySet<string> = new Set(),
): OutgoingStory[] {
  return catalog
    // A story edited with new web photos is offered again even if an
    // earlier version already reached Instagram (dirtySlugs); the panel
    // asks first, so republishing is always the member's explicit choice.
    .filter(story => dirtySlugs.has(story.slug) ||
      (!cameFromInstagram(story) && !sentSlugs.has(story.slug)))
    .map(story => ({
      slug: story.slug,
      title: story.title,
      summary: story.summary,
      location: story.location,
      region: story.region,
      publishedAt: story.publishedAt,
      photoCount: story.photos.length,
      image: story.photos[0]?.url ?? "",
      kind: "historia" as const,
    }));
}

/**
 * Marks a story whose album gained web photos as pending Instagram sync.
 * The sent records stay untouched, so the Instagram post is never offered
 * back for import; only the outgoing question reappears.
 */
export async function markStoryInstagramDirty(slug: string) {
  await savePrivate(
    "instagram-dirty/" + slug + ".json",
    JSON.stringify({ slug, at: new Date().toISOString() }),
    "application/json",
  ).catch(() => undefined);
}

export async function clearStoryInstagramDirty(slug: string) {
  await deletePrivate("instagram-dirty/" + slug + ".json").catch(() => undefined);
}

async function dirtyStorySlugs(): Promise<Set<string>> {
  const keys = await privateRecords("instagram-dirty");
  return new Set(keys.map(key => key.slice("instagram-dirty/".length, -5)));
}

/** Stable pseudo-slug for the uploaded hero image in sent records. */
export function heroInstagramSlug(url: string) {
  return "portada-" + createHash("sha256").update(url).digest("hex").slice(0, 12);
}

/**
 * Slugs with a confirmed web -> Instagram publication. The private
 * instagram-sent records are keyed by Instagram media id (one per Story
 * slide or feed post) and carry the web slug. An unreadable record throws
 * instead of being ignored: guessing here could offer an already
 * published story again and duplicate it on Instagram.
 */
export async function sentStorySlugs(): Promise<Set<string>> {
  const keys = await privateRecords("instagram-sent");
  const slugs = new Set<string>();
  for (const key of keys) {
    const record = sentRecord.parse(
      JSON.parse((await privateFile(key)).toString("utf8")));
    slugs.add(record.slug);
  }
  return slugs;
}

export async function outgoingInstagramReview(): Promise<OutgoingStory[]> {
  const [catalog, sent, dirty, hero] = await Promise.all([
    getStories(), sentStorySlugs(), dirtyStorySlugs(), getHeroImage().catch(() => null),
  ]);
  const pending = webStoriesPendingInstagram(catalog, sent, dirty);
  // A hero photo uploaded on the web is asked about too; the default
  // Navidad hero came from Instagram and is never offered back.
  if (hero?.metadata?.origin === "web" && !sent.has(heroInstagramSlug(hero.url))) {
    pending.push({
      slug: heroInstagramSlug(hero.url),
      title: hero.caption || hero.alt,
      summary: hero.alt,
      location: hero.metadata.location ?? null,
      region: hero.metadata.region ?? null,
      publishedAt: hero.metadata.capturedAt || new Date().toISOString(),
      photoCount: 1,
      image: hero.url,
      kind: "portada",
    });
  }
  return pending;
}

const storedPhotoUrl = /^https:\/\/(?:[a-z\d-]+\.public\.blob\.vercel-storage\.com|[a-z\d-]+\.supabase\.co\/storage\/v1\/object\/public\/[a-z\d-_]+)\/photos\/[a-f\d-]{36}\.webp$/;
const localPhoto = /^\/api\/photos\/([a-f\d-]{36}\.webp)$/;
const maxPhotoBytes = 8_000_000;

async function storedPhoto(url: string, alt: string) {
  const local = url.match(localPhoto);
  if (local) {
    const bytes = await readFile(path.join(localData(), "photos", local[1]));
    if (bytes.byteLength > maxPhotoBytes) throw new Error("Foto demasiado grande.");
    return { file: new File([bytes], local[1], { type: "image/webp" }), alt };
  }
  if (!storedPhotoUrl.test(url)) throw new Error("Foto no reconocida.");
  const response = await fetch(url, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15_000),
  });
  const type = response.headers.get("content-type")?.split(";")[0];
  const reader = response.body?.getReader();
  if (!response.ok || !reader || !type ||
      !["image/webp", "image/jpeg", "image/png"].includes(type)) {
    await reader?.cancel().catch(() => undefined);
    throw new Error("Foto no disponible.");
  }
  const chunks: BlobPart[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxPhotoBytes) throw new Error("Foto demasiado grande.");
      chunks.push(new Uint8Array(value));
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  }
  return { file: new File(chunks, "foto", { type }), alt };
}

/**
 * Publishes one existing web story to Instagram after the member confirmed
 * it in the sync review. The caller revalidates that the story is still
 * pending and recalculates the destination at send time; the photos are
 * read back from the web storage, never taken from the browser.
 */
export async function publishExistingStory(
  story: Story,
  destination: Exclude<InstagramDestination, "disabled">,
): Promise<InstagramResult> {
  const photos = [];
  for (const photo of story.photos) {
    photos.push(await storedPhoto(photo.url, photo.alt));
  }
  const outgoing: NewStory = {
    slug: story.slug,
    title: story.title,
    summary: story.summary,
    publishedAt: story.publishedAt,
    startDate: story.startDate,
    endDate: story.endDate,
    location: story.location || "Liberty en ruta",
    region: story.region || "en ruta",
    coordinates: story.coordinates,
  };
  return publishToInstagram(outgoing, photos, destination);
}

/**
 * Publishes the uploaded hero image after the member confirmed it in the
 * sync review. Revalidates that the current hero is still the web upload
 * the slug was derived from.
 */
export async function publishExistingHero(
  slug: string,
  destination: Exclude<InstagramDestination, "disabled">,
): Promise<InstagramResult | "already-synced"> {
  const hero = await getHeroImage();
  if (hero.metadata?.origin !== "web" || heroInstagramSlug(hero.url) !== slug) {
    return "already-synced";
  }
  const photo = await storedPhoto(hero.url, hero.alt);
  const outgoing: NewStory = {
    slug,
    title: hero.caption || hero.alt,
    summary: hero.alt,
    publishedAt: hero.metadata.capturedAt || new Date().toISOString(),
    location: hero.metadata.location || "Liberty en ruta",
    region: hero.metadata.region || "en ruta",
    coordinates: null,
  };
  return publishToInstagram(outgoing, [photo], destination);
}
