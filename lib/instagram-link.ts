import { createHash } from "node:crypto";
import type { InstagramPreview } from "@/lib/instagram-import";
import { uncroppedEmbedCandidate } from "@/lib/instagram-public";

/**
 * Import by post link: the simple path that needs no Instagram credentials.
 *
 * Instagram rate-limits the public profile check (HTTP 429) from datacenter
 * IPs, so automatic detection often cannot run from production, and the
 * official OAuth sync needs the @liberty_en_ruta login, which the web owner
 * does not have. The public embed page of a single post is not rate-limited
 * the same way, so the member can copy the post link in Instagram, paste it
 * in the panel, review the preview and confirm the import. Nothing is
 * imported or published without that confirmation, and no email is sent.
 *
 * The embed HTML is untrusted input: the owner must be exactly
 * @liberty_en_ruta, image URLs must be Instagram CDN https URLs, videos are
 * rejected, and download URLs only ever come from this server-side fetch,
 * never from the browser (the browser sends only the link/shortcode).
 */

const username = "liberty_en_ruta";
const maxPhotos = 20;
const maxHtmlBytes = 2_000_000;

export function parseInstagramPostLink(input: string): string | null {
  const value = input.trim();
  // Accept the exact link and the share text Instagram copies around it.
  const match = value.match(
    /https:\/\/(?:www\.)?instagram\.com\/(?:liberty_en_ruta\/)?p\/([\w-]{5,30})(?:[/?#\s]|$)/i,
  ) ?? value.match(/^([\w-]{5,30})$/);
  return match ? match[1] : null;
}

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function unescapeEmbed(html: string) {
  return html
    .replaceAll("\\u0026", "&")
    .replaceAll("&amp;", "&")
    .replaceAll("\\/", "/")
    .replaceAll('\\"', '"');
}

function cdnImageUrl(value: string) {
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.port || url.username || url.password ||
      !/\.(?:cdninstagram\.com|fbcdn\.net)$/.test(url.hostname)) return null;
  return url.href;
}

/**
 * Parses the public embed page of one post into an import candidate.
 * Returns null for another account, a video, or no usable photos.
 * `publishedAt` is the import day: the embed carries no reliable date, and
 * the story date stays editable in the panel after importing.
 */
export function parseInstagramEmbed(
  html: string,
  shortcode: string,
  now = new Date(),
): InstagramPreview | null {
  const text = unescapeEmbed(html.slice(0, maxHtmlBytes));
  const owner = text.match(/"owner":\{"id":"\d+","username":"([^"]+)"/);
  if (!owner || owner[1].toLowerCase() !== username) return null;
  if (/"is_video":true/.test(text)) return null;

  // Carousel children and single posts both expose display_url entries;
  // keep the first (largest, uncropped) URL per media file, in order.
  const byFile = new Map<string, string>();
  for (const match of text.matchAll(/"display_url":"(https:[^"]+)"/g)) {
    const url = cdnImageUrl(match[1]);
    const file = url ? URL.parse(url)?.pathname.split("/").pop() : null;
    if (!url || !file || byFile.has(file)) continue;
    byFile.set(file, uncroppedEmbedCandidate(text, file) ?? url);
  }
  const images = [...byFile.values()];
  if (!images.length || images.length > maxPhotos) return null;

  const caption = text.match(
    /"edge_media_to_caption":\{"edges":\[\{"node":\{"text":"((?:[^"\\]|\\.)*)"/,
  )?.[1];
  let summary = "";
  if (caption) {
    try {
      summary = JSON.parse(`"${caption}"`).replaceAll("\\n", "\n").trim();
    } catch { summary = ""; }
  }
  const publishedAt = now.toISOString();
  // Tagged place name when the embed shows one. Never invented coordinates:
  // Instagram does not expose them for other accounts' posts.
  const location = text.match(/locationClick"[^>]*>([^<]{1,80})<\/a>/)?.[1]?.trim() || null;
  if (!summary) {
    summary = location || "Publicación de Instagram · " + publishedAt.slice(0, 10);
  }
  const title = Array.from(summary.split("\n")[0]).slice(0, 60).join("");
  const source = "https://www.instagram.com/p/" + shortcode + "/";
  // Bind approval to the post content, not to rotating CDN signatures or
  // to the import day, so preview and confirmation keys match.
  const version = digest(JSON.stringify([
    "Publicación", summary, source,
    images.map(url => URL.parse(url)?.pathname.split("/").pop() ?? ""),
  ]));
  return {
    key: shortcode + "." + version,
    kind: "Publicación", title, summary, publishedAt, source, images, location,
  };
}

export async function fetchInstagramLinkPreview(
  shortcode: string,
  fetchImpl: typeof fetch = fetch,
): Promise<InstagramPreview | null> {
  let response: Response;
  try {
    response = await fetchImpl(
      "https://www.instagram.com/p/" + shortcode + "/embed/",
      {
        headers: { "user-agent": "Mozilla/5.0", "accept-language": "es-ES,es;q=0.9" },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      },
    );
  } catch {
    return null;
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  const html = (await response.text().catch(() => "")).slice(0, maxHtmlBytes);
  return html ? parseInstagramEmbed(html, shortcode) : null;
}
