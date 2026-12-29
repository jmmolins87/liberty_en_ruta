import { createHash } from "node:crypto";
import { z } from "zod";
import publications from "@/content/instagram-stories.json";
import {
  fetchPublicProfile, publicCandidates, publicSlug, uncroppedInstagramUrl,
} from "@/lib/instagram-public";
import { fetchInstagramLinkPreview } from "@/lib/instagram-link";
import { instagramApi } from "@/lib/instagram-publish";
import { privateRecords } from "@/lib/storage";
import { createStory, getStories } from "@/lib/stories";

const id = z.string().regex(/^\d{1,32}$/);
const asset = z.object({ id, media_type: z.string(), media_url: z.string().optional() });
const page = z.object({
  data: z.array(asset.extend({
    timestamp: z.string(), caption: z.string().nullish(), permalink: z.string().nullish(),
    children: z.object({ data: z.array(asset), paging: z.object({ next: z.string().optional() }).optional() }).optional(),
  })),
  paging: z.object({ next: z.string().optional(), cursors: z.object({ after: z.string().optional() }).optional() }).optional(),
});

// Keep in sync with the story photo limit in lib/stories.ts.
const maxPhotos = 20;

// The 2026-12-22 Navidad post is the hero image, not a story; keep the
// baseline at its date so scraping never re-offers it as a story.
const baseline = Math.max(
  Date.parse("2026-12-22T04:18:45.000Z"),
  ...publications.map(post => Date.parse(post.publishedAt)),
);

function postLink(value?: string | null) {
  const match = value?.match(/^https:\/\/(?:www\.)?instagram\.com\/(?:liberty_en_ruta\/)?p\/([\w-]+)\/?(?:\?.*)?$/i);
  return match ? "https://www.instagram.com/p/" + match[1] + "/" : "";
}

function imageUrl(item: z.infer<typeof asset>) {
  const url = URL.parse(item.media_url ?? "");
  if (item.media_type !== "IMAGE" || !url || url.protocol !== "https:" || url.port || url.username || url.password ||
      !/\.(?:cdninstagram\.com|fbcdn\.net)$/.test(url.hostname)) return null;
  return url.href;
}

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export type InstagramPreview = {
  key: string; kind: "Story" | "Publicación"; title: string; summary: string;
  publishedAt: string; source: string; images: string[];
  /** Tagged place name when Instagram exposes it; never coordinates. */
  location?: string | null;
};

async function catalogState() {
  const [catalog, sent] = await Promise.all([getStories(), privateRecords("instagram-sent")]);
  return {
    existing: new Set(catalog.map(story => story.slug)),
    links: new Set(catalog.map(story => postLink(story.source)).filter(Boolean)),
    known: new Set(sent.map(key => key.slice("instagram-sent/".length, -5))),
  };
}

// Refresh the account and candidates for both preview and confirmation. Never accept
// download URLs, captions or account IDs from the browser.
export async function instagramPreview(token: string) {
  const api = instagramApi(token, AbortSignal.timeout(25_000));
  const owner = await api.ownerId();
  if (!owner) throw new Error("Cuenta distinta");
  const { existing, links, known } = await catalogState();
  const items: InstagramPreview[] = [];
  let skipped = 0;
  let truncated = false;
  for (const edge of ["stories", "media"] as const) {
    const active = edge === "stories";
    const fields = "id,timestamp,media_type,media_url" + (active ? "" : ",caption,permalink,children{id,media_type,media_url}");
    let cursor = "";
    for (let index = 0; index < 5; index++) {
      const query = new URLSearchParams({ fields, limit: "50" });
      if (cursor) query.set("after", cursor);
      const result = page.parse(await api.request(owner + "/" + edge + "?" + query));
      for (const entry of result.data) {
        const time = Date.parse(entry.timestamp);
        const source = active ? "" : postLink(entry.permalink);
        if (!Number.isFinite(time) || (!active && time <= baseline) || known.has(entry.id) ||
            existing.has(slugFor(entry.id)) || links.has(source)) continue;
        known.add(entry.id);
        const assets = entry.media_type === "CAROUSEL_ALBUM" ? entry.children?.data ?? [] : [entry];
        const images = assets.map(imageUrl).filter((url): url is string => Boolean(url));
        if (!images.length || images.length !== assets.length || assets.length > maxPhotos ||
            entry.children?.paging?.next) {
          skipped++;
          continue;
        }
        const publishedAt = new Date(time).toISOString();
        const kind = active ? "Story" : "Publicación";
        const fallback = kind + " de Instagram · " + publishedAt.slice(0, 10);
        const summary = entry.caption?.trim() || fallback;
        const title = Array.from(summary.split("\n")[0]).slice(0, 60).join("");
        // CDN signatures rotate. Bind approval to the stable media IDs and content.
        const version = digest(JSON.stringify([kind, summary, publishedAt, source, assets.map(item => item.id)]));
        items.push({ key: entry.id + "." + version, kind, title, summary, publishedAt, source, images });
      }
      if (!result.paging?.next || (!active && result.data.every(item => Date.parse(item.timestamp) <= baseline))) break;
      cursor = result.paging.cursors?.after ?? "";
      if (!cursor || index === 4) { truncated = true; break; }
    }
  }
  return { items, skipped, truncated };
}

function slugFor(id: string) {
  return "instagram-" + id + "-" + digest(id).slice(0, 8);
}

async function download(url: string) {
  const response = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12_000) });
  const type = response.headers.get("content-type")?.split(";")[0];
  const reader = response.body?.getReader();
  if (!response.ok || !reader || !type || !["image/jpeg", "image/png", "image/webp"].includes(type)) {
    await reader?.cancel().catch(() => undefined);
    throw new Error("Imagen no disponible");
  }
  const chunks: BlobPart[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 4_000_000) throw new Error("Imagen demasiado grande");
      chunks.push(new Uint8Array(value));
    }
  } catch (error) {
    // Release the connection instead of leaving the download hanging.
    await reader.cancel().catch(() => undefined);
    throw error;
  }
  return new File(chunks, "foto", { type });
}

async function importItems(
  items: InstagramPreview[],
  keys: string[],
  slug: (key: string) => string,
) {
  const selected = items.filter(item => keys.includes(item.key));
  if (!keys.length || selected.length !== keys.length) return null;
  const saved: string[] = [];
  for (const item of selected) {
    const { title, summary, publishedAt, source, images, location } = item;
    try {
      const photos = [];
      const shortcode = source.match(/\/p\/([\w-]+)\//)?.[1];
      for (const image of images) {
        const url = shortcode ? await uncroppedInstagramUrl(image, shortcode) : image;
        photos.push({
          file: await download(url), alt: title + " · Foto " + (photos.length + 1),
          origin: "instagram", instagramId: item.key.split(".")[0],
          instagramShortcode: source.match(/\/p\/([\w-]+)\//)?.[1], caption: summary,
        });
      }
      await createStory({
        slug: slug(item.key), title, summary, publishedAt, source,
        location: location ?? null, region: null, coordinates: null,
      }, photos);
      saved.push(item.key);
    } catch {
      // Only complete albums are committed. Keep failed items in the review list.
    }
  }
  return saved;
}

export async function importSelection(token: string, keys: string[]) {
  const { items } = await instagramPreview(token);
  return importItems(items, keys, key => slugFor(key.split(".")[0]));
}

/**
 * Public fallback preview: no Meta app or token needed. The raw profile is
 * cached for 60 seconds in lib/instagram-public, but candidates are rebuilt
 * against the current catalogue on every call, so a post imported a moment
 * ago is not offered again. Throws when Instagram blocks or rate-limits the
 * public check; the route turns that into a clear notice, not an error page.
 */
export async function publicInstagramPreview(force = false) {
  const [payload, state] = await Promise.all([fetchPublicProfile(Date.now(), fetch, force), catalogState()]);
  return publicCandidates(payload, state, baseline);
}

/**
 * Imports a confirmed public selection. The candidates are rebuilt on the
 * server (from the short-lived cache or a fresh public check), so download
 * URLs, captions and slugs never come from the browser: the browser only
 * sends the shortcode.version keys it was shown, and a changed post no
 * longer matches its key. Downloads reuse the same CDN download validation
 * as the OAuth import.
 */
export async function importPublicSelection(keys: string[]) {
  const { items } = await publicInstagramPreview();
  return importItems(items, keys, key => publicSlug(key.split(".")[0]));
}

/**
 * Link preview: one post pasted by the member, read from its public embed
 * page. Needs no Instagram credentials and works while the public profile
 * check is rate-limited. Returns null when the post is not @liberty_en_ruta,
 * is a video, or is already on the web.
 */
export async function instagramLinkPreview(shortcode: string) {
  const [item, state] = await Promise.all([
    fetchInstagramLinkPreview(shortcode), catalogState(),
  ]);
  if (!item || state.existing.has(publicSlug(shortcode)) ||
      state.links.has(item.source)) return null;
  return item;
}

/**
 * Imports a confirmed link selection. Each key is revalidated against a
 * fresh embed fetch, so a changed post no longer matches its key.
 */
export async function importLinkSelection(keys: string[]) {
  const items: InstagramPreview[] = [];
  for (const key of keys) {
    const item = await instagramLinkPreview(key.split(".")[0]);
    if (item) items.push(item);
  }
  return importItems(items, keys, key => publicSlug(key.split(".")[0]));
}
