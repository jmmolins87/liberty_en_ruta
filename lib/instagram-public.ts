import { createHash } from "node:crypto";
import { z } from "zod";
import type { InstagramPreview } from "@/lib/instagram-import";

/**
 * Best-effort public check of @liberty_en_ruta, used when no OAuth token is
 * connected (or the connected token fails) so entering the membership panel
 * can still detect posts that are not on the web yet, without depending on
 * the Meta app.
 *
 * This relies on the same undocumented endpoint the Instagram web client
 * uses. Instagram rate-limits it aggressively (HTTP 429) and may answer with
 * a login wall instead of JSON, especially from datacenter IPs, so every
 * failure is a normal outcome: callers must degrade to "could not check"
 * instead of breaking the panel. Nothing here sends cookies or credentials,
 * and download URLs are only ever taken from this server-side response,
 * never from the browser.
 */

export const instagramProfileUrl = "https://www.instagram.com/liberty_en_ruta/";

const username = "liberty_en_ruta";
// Public web-client app id, the same one instagram.com sends itself.
const webAppId = "936619743392459";
const endpoints = [
  "https://www.instagram.com/api/v1/users/web_profile_info/?username=" + username,
  // Same public endpoint on the mobile host: its rate limit is separate,
  // so a 429 from www does not always mean i is blocked too.
  "https://i.instagram.com/api/v1/users/web_profile_info/?username=" + username,
];
// Keep in sync with the story photo limit in lib/stories.ts.
const maxPhotos = 20;
// Short cache, positive and negative: entering the panel (and the demo)
// checks every time, but a burst of panel loads must not hammer Instagram
// into a longer 429, and a blocked check is retried after a minute instead
// of on every reload. Per-instance only; serverless instances do not share
// it, which is fine for a best-effort check.
const cacheMs = 60_000;
const negativeCacheMs = 5 * 60_000;
const maxResponseBytes = 2_000_000;

const shortcode = z.string().regex(/^[\w-]{5,30}$/);
const child = z.object({
  id: z.string().regex(/^\d{1,32}$/).optional(),
  shortcode: shortcode.optional(),
  display_url: z.string().optional(),
  is_video: z.boolean().optional(),
});
const node = z.object({
  id: z.string().regex(/^\d{1,32}$/),
  shortcode,
  taken_at_timestamp: z.number().int().positive(),
  display_url: z.string().optional(),
  is_video: z.boolean().optional(),
  edge_media_to_caption: z.object({
    edges: z.array(z.object({ node: z.object({ text: z.string().optional() }) })),
  }).optional(),
  edge_sidecar_to_children: z.object({
    edges: z.array(z.object({ node: child })),
  }).optional(),
});
const profile = z.object({
  data: z.object({
    user: z.object({
      username: z.string().optional(),
      is_private: z.boolean().optional(),
      edge_owner_to_timeline_media: z.object({
        page_info: z.object({ has_next_page: z.boolean().optional() }).optional(),
        edges: z.array(z.object({ node })),
      }),
    }),
  }),
});

export type PublicProfile = z.infer<typeof profile>;

export class PublicInstagramError extends Error {
  constructor(readonly status: number | null = null) {
    super(status ? "Instagram respondió " + status + " a la comprobación pública."
      : "No se pudo completar la comprobación pública de Instagram.");
  }
}

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * Stable slug derived from the shortcode alone, so re-checking or importing
 * the same post always targets the same story. The numeric middle keeps the
 * `instagram-<digits>-<hash8>` shape lib/stories.ts validates for imported
 * records; the source-link check also deduplicates against OAuth imports of
 * the same post, whose slug is derived from the media id instead.
 */
export function publicSlug(code: string) {
  const hash = digest("instagram-public:" + code);
  const numeric = BigInt("0x" + hash.slice(0, 12)).toString();
  return "instagram-" + numeric + "-" + hash.slice(0, 8);
}

function cdnImageUrl(value?: string) {
  const url = URL.parse(value ?? "");
  if (!url || url.protocol !== "https:" || url.port || url.username || url.password ||
      !/\.(?:cdninstagram\.com|fbcdn\.net)$/.test(url.hostname)) return null;
  return url.href;
}

export type PublicCatalogState = {
  /** Slugs already on the web. */
  existing: ReadonlySet<string>;
  /** Normalized Instagram post links already on the web. */
  links: ReadonlySet<string>;
  /** Media ids already sent from the web, so they are not offered back. */
  known: ReadonlySet<string>;
};

/**
 * Turns a parsed public profile into import candidates, applying the same
 * rules as the OAuth preview: only posts after the initial catalogue
 * baseline, not already on the web (by slug or source link), photo posts or
 * complete photo carousels of at most 20 images from the Instagram CDN.
 * Videos and incompatible albums are counted as skipped, never imported
 * partially. Only the first timeline page is available without a session,
 * so `truncated` flags that more new posts may sit on later pages.
 */
export function publicCandidates(
  payload: PublicProfile,
  state: PublicCatalogState,
  baseline: number,
) {
  const user = payload.data.user;
  if (user.username && user.username.toLowerCase() !== username) {
    throw new PublicInstagramError();
  }
  if (user.is_private) throw new PublicInstagramError();
  const timeline = user.edge_owner_to_timeline_media;
  const items: InstagramPreview[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const { node: entry } of timeline.edges) {
    const time = entry.taken_at_timestamp * 1000;
    const source = "https://www.instagram.com/p/" + entry.shortcode + "/";
    if (time <= baseline || seen.has(entry.shortcode) || state.known.has(entry.id) ||
        state.existing.has(publicSlug(entry.shortcode)) || state.links.has(source)) continue;
    seen.add(entry.shortcode);
    const children = entry.edge_sidecar_to_children?.edges.map(edge => edge.node);
    const assets = children?.length ? children : [entry];
    const images = assets.map(asset =>
      asset.is_video ? null : cdnImageUrl(asset.display_url));
    if (assets.length > maxPhotos || images.some(url => !url)) {
      skipped++;
      continue;
    }
    const publishedAt = new Date(time).toISOString();
    const fallback = "Publicación de Instagram · " + publishedAt.slice(0, 10);
    const summary = entry.edge_media_to_caption?.edges[0]?.node.text?.trim() || fallback;
    const title = Array.from(summary.split("\n")[0]).slice(0, 60).join("");
    // CDN signatures rotate. Bind approval to the stable shortcode and the
    // content/assets, so a changed caption or album needs a fresh review.
    const version = digest(JSON.stringify([
      "Publicación", summary, publishedAt, source,
      assets.map(asset => asset.id ?? asset.shortcode ?? ""),
    ]));
    items.push({
      key: entry.shortcode + "." + version,
      kind: "Publicación", title, summary, publishedAt, source,
      images: images as string[],
    });
  }
  const oldest = timeline.edges.at(-1)?.node.taken_at_timestamp;
  const truncated = Boolean(timeline.page_info?.has_next_page &&
    oldest !== undefined && oldest * 1000 > baseline);
  return { items, skipped, truncated };
}

type CacheEntry =
  | { at: number; payload: PublicProfile }
  | { at: number; error: PublicInstagramError };
let cache: CacheEntry | null = null;
let inFlight: Promise<PublicProfile> | null = null;

/** Test hook: the cache is module state shared by every panel load. */
export function resetPublicInstagramCache() {
  cache = null;
  inFlight = null;
}

async function requestEndpoint(fetchImpl: typeof fetch, endpoint: string) {
  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      headers: {
        "x-ig-app-id": webAppId,
        "x-requested-with": "XMLHttpRequest",
        accept: "application/json",
        "accept-language": "es-ES,es;q=0.9",
        referer: instagramProfileUrl,
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
          "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new PublicInstagramError();
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new PublicInstagramError(response.status);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new PublicInstagramError(response.status);
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxResponseBytes) throw new PublicInstagramError(response.status);
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error instanceof PublicInstagramError ? error : new PublicInstagramError();
  }
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    // A login wall or challenge page instead of JSON.
    throw new PublicInstagramError(response.status);
  }
  const parsed = profile.safeParse(payload);
  if (!parsed.success) throw new PublicInstagramError(response.status);
  return parsed.data;
}

async function requestProfile(fetchImpl: typeof fetch) {
  let lastError: PublicInstagramError | null = null;
  for (const endpoint of endpoints) {
    try {
      return await requestEndpoint(fetchImpl, endpoint);
    } catch (error) {
      lastError = error instanceof PublicInstagramError ? error : new PublicInstagramError();
      // Only a rate limit is worth retrying on the other host; a login
      // wall or a changed shape will fail there too.
      if (lastError.status !== 429) throw lastError;
    }
  }
  throw lastError ?? new PublicInstagramError();
}

/**
 * Fetches the public profile with the 60-second positive/negative cache and
 * in-flight deduplication. Throws PublicInstagramError on any block, limit
 * or unexpected shape; callers turn that into a clear, non-breaking notice.
 */
export async function fetchPublicProfile(
  now = Date.now(),
  fetchImpl: typeof fetch = fetch,
  force = false,
): Promise<PublicProfile> {
  // A manual "Sincronizar" press retries past a cached rate-limit failure;
  // automatic panel entries keep the negative cache so navigation does not
  // hammer Instagram. A fresh positive result is still reused.
  if (cache && now - cache.at < ("error" in cache ? negativeCacheMs : cacheMs) &&
      !(force && "error" in cache)) {
    if ("error" in cache) throw cache.error;
    return cache.payload;
  }
  if (!inFlight) {
    inFlight = requestProfile(fetchImpl).then(
      payload => {
        // Stamp the cache with the caller's clock (the same `now` the
        // freshness check above uses), not a second Date.now() reading.
        cache = { at: now, payload };
        return payload;
      },
      (error: unknown) => {
        const failure = error instanceof PublicInstagramError
          ? error : new PublicInstagramError();
        cache = { at: now, error: failure };
        throw failure;
      },
    ).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

/**
 * Instagram's og:image/feed URLs are square crops (stp=c<...>) that cut text
 * and faces from portrait posts. The public embed page carries a signed
 * srcset with the full-frame variant (no crop in stp) at the largest width;
 * prefer that candidate for the same media file so imports keep the complete
 * photo. Returns null when the embed offers no uncropped variant.
 */
export function uncroppedEmbedCandidate(html: string, mediaFile: string) {
  const candidates = [...html.matchAll(/https:\/\/[^\s"',]+/g)]
    .map(match => match[0].replaceAll("\\u0026", "&").replaceAll("&amp;", "&"))
    .filter(url => url.includes("/" + mediaFile) && !/[?&]stp=c\d/.test(url));
  const sized = candidates.map(url => {
    const width = Number(url.match(/[?&]stp=[^&]*_p(\d+)x\d+/)?.[1] ?? 0);
    return { url, width };
  });
  // The no-size variant (stp=dst-jpg_e35_tt6) is the full-resolution original.
  const original = sized.find(item => /[?&]stp=dst-jpg_e35_tt6(?:&|$)/.test(item.url));
  if (original) return original.url;
  return sized.sort((a, b) => b.width - a.width)[0]?.url ?? null;
}

export async function uncroppedInstagramUrl(url: string, shortcode: string) {
  if (!/[?&]stp=c\d/.test(url)) return url;
  const mediaFile = URL.parse(url)?.pathname.split("/").pop();
  if (!mediaFile) return url;
  try {
    const response = await fetch(
      "https://www.instagram.com/p/" + shortcode + "/embed/",
      { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(12_000) },
    );
    if (!response.ok) return url;
    const html = (await response.text()).slice(0, 2_000_000);
    return uncroppedEmbedCandidate(html, mediaFile) ?? url;
  } catch {
    return url;
  }
}
