import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import {
  deleteObjects, listObjects, publicKeyFromUrl, putObject, storageConfigured,
  StorageConflictError,
} from "@/lib/object-storage";
import sharp from "sharp";
import { z } from "zod";
import { getInstagramAccessToken, instagramProductionConfigured } from "@/lib/instagram-connection";
import { storyPages, storySlide } from "@/lib/instagram-slides";
import { savePrivate } from "@/lib/storage";
import type { NewStory } from "@/lib/stories";

const graph = "https://graph.instagram.com/v26.0/";
const id = z.string().regex(/^\d+$/);
const account = z.object({ user_id: id, username: z.string() });
const profile = z.union([account, z.object({ data: z.tuple([account]) }).transform(({ data }) => data[0])]);
const container = z.object({ id });
const processing = z.object({ status_code: z.string() });

export type InstagramResult = "disabled" | "wrong-account" | "failed" | "unconfirmed" | "published" | "stories";
export type InstagramDestination = "disabled" | "feed" | "stories";

export async function instagramDestination(): Promise<InstagramDestination> {
  if (process.env.INSTAGRAM_PUBLISH_ENABLED === "false" || !instagramProductionConfigured()) {
    return "disabled";
  }
  const mode = process.env.INSTAGRAM_PUBLISH_MODE?.trim();
  if (mode && mode !== "feed" && mode !== "stories") return "disabled";
  const token = await getInstagramAccessToken().catch(() => null);
  if (!token) return "disabled";
  // Once the member accepts the connection, new web stories go to Instagram
  // Stories by default, with every web field rendered into the slides.
  return mode === "feed" ? "feed" : "stories";
}

function captionFor(story: NewStory) {
  const date = story.publishedAt.slice(0, 10);
  const title = story.title + "\n📍 " + story.location + ", " + story.region +
    (date ? "\n🗓 " + date : "");
  const text = title + "\n\n" + story.summary;
  if (text.length <= 2200) return text;
  return text.slice(0, 2199).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + "…";
}

// Coordinates are never printed on Instagram slides, exact or rounded: the
// place name is enough there, and the public web map keeps the rounded point.
export function storyForSlides(story: NewStory): NewStory {
  return { ...story, coordinates: null };
}

export function instagramApi(token: string, signal: AbortSignal) {
  async function request(path: string, data?: Record<string, string | boolean>) {
    const response = await fetch(graph + path, {
      method: data ? "POST" : "GET",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: data ? JSON.stringify(data) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    });
    if (!response.ok) throw new Error("Instagram rechazó la operación.");
    return response.json() as Promise<unknown>;
  }

  async function ready(containerId: string) {
    for (;;) {
      const { status_code } = processing.parse(await request(containerId + "?fields=status_code"));
      if (status_code === "FINISHED") return;
      if (status_code !== "IN_PROGRESS") throw new Error("Instagram no pudo procesar la imagen.");
      await wait(60_000, undefined, { signal });
    }
  }

  async function ownerId() {
    const owner = profile.parse(await request("me?fields=user_id,username"));
    return owner.username.toLowerCase() === "liberty_en_ruta" ? owner.user_id : null;
  }

  return { request, ready, ownerId };
}

// Best-effort removal of the temporary public copies Instagram fetched from.
// Each file is deleted individually with one retry, so one failure neither
// blocks the rest nor fails the publication; uploads whose response was lost
// are looked up by their key so they do not linger as orphans.
async function removeTemporary(urls: string[], orphanKeys: string[]) {
  const targets = [...urls];
  for (const key of orphanKeys) {
    const folder = key.split("/").slice(0, -1).join("/");
    const found = await listObjects("public", folder).catch(() => []);
    for (const item of found) if (item.pathname === key) targets.push(item.url);
  }
  let remaining = [...new Set(targets)];
  for (let attempt = 0; attempt < 2 && remaining.length; attempt++) {
    if (attempt) await wait(1000).catch(() => undefined);
    const results = await Promise.allSettled(remaining.map(url =>
      deleteObjects("public", [publicKeyFromUrl(url) ?? url])));
    remaining = remaining.filter((_, index) => results[index].status === "rejected");
  }
  if (remaining.length) {
    console.warn("No se pudieron retirar todas las copias temporales de Instagram:", remaining.length);
  }
}

// Only called after a member successfully publishes a new story on the website.
// Never replay a publish request, including after a timeout with an ambiguous result.
// The caller may pass the destination it recalculated at send time; when it
// does not, the destination is resolved here, also at send time.
export async function publishToInstagram(
  story: NewStory,
  photos: { file: File; alt: string }[],
  requested?: Exclude<InstagramDestination, "disabled">,
): Promise<InstagramResult> {
  const token = await getInstagramAccessToken().catch(() => null);
  const destination = process.env.INSTAGRAM_PUBLISH_ENABLED === "false" || !instagramProductionConfigured()
    ? "disabled" as const
    : requested ?? await instagramDestination();
  if (!token) return "disabled";
  if (destination === "disabled") return "disabled";

  const temporary: string[] = [];
  const attempted: string[] = [];
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(210_000)]);
  const api = instagramApi(token, signal);
  async function upload(jpeg: Buffer) {
    const key = "instagram-upload/" + randomUUID() + ".jpg";
    attempted.push(key);
    const { url } = await putObject("public", key, jpeg, "image/jpeg", { signal });
    temporary.push(url);
    return url;
  }
  let publishing = false;
  try {
    const owner = await api.ownerId();
    if (!owner) return "wrong-account";

    async function publish(creation_id: string) {
      const media = container.parse(await api.request(owner + "/media_publish", { creation_id }));
      // A confirmed outgoing post must not be suggested as a new trip on the next login.
      if (storageConfigured()) {
        // Create-only: a repeated confirmation for the same media id is
        // already recorded, which is exactly the state we want.
        await savePrivate("instagram-sent/" + media.id + ".json",
          JSON.stringify({ slug: story.slug }), "application/json")
          .catch(error => {
            if (!(error instanceof StorageConflictError)) throw error;
          });
      }
    }
    const endpoint = owner + "/media";
    const children: string[] = [];
    if (destination === "stories") {
      const pages = await storyPages(storyForSlides(story), photos.length);
      for (let i = 0; i < Math.max(photos.length, pages.length); i++) {
        signal.throwIfAborted();
        const url = await upload(await storySlide(photos[i]?.file, pages[i]));
        const item = container.parse(await api.request(endpoint, { media_type: "STORIES", image_url: url }));
        children.push(item.id);
      }
      // Prepare every slide before publishing the first. Publish in reading order.
      await Promise.all(children.map(api.ready));
      publishing = true;
      for (const creation_id of children) {
        await publish(creation_id);
      }
      return "stories";
    }

    const caption = captionFor(story);
    const carousel = photos.length > 1;
    for (const { file, alt } of photos) {
      // Instagram fetches public JPEGs. Keep the web originals and private inbox separate.
      const photo = sharp(await file.arrayBuffer(), { limitInputPixels: 40_000_000 }).autoOrient();
      const { width, height, orientation } = await photo.metadata();
      const ratio = orientation && orientation >= 5 ? height / width : width / height;
      const frameHeight = carousel ? 1080 : Math.min(1350, Math.max(566, Math.round(1080 / ratio)));
      const jpeg = await photo.resize(1080, frameHeight, { fit: "contain", background: "#ffffff" })
        .flatten({ background: "#ffffff" }).jpeg({ quality: 92 }).toBuffer();
      const url = await upload(jpeg);
      const item = container.parse(await api.request(endpoint, {
        image_url: url, alt_text: alt,
        ...(carousel ? { is_carousel_item: true } : { caption }),
      }));
      children.push(item.id);
    }

    await Promise.all(children.map(api.ready));
    let creationId = children[0];
    if (carousel) {
      const album = container.parse(await api.request(endpoint, {
        media_type: "CAROUSEL", children: children.join(","), caption,
      }));
      creationId = album.id;
      await api.ready(creationId);
    }

    publishing = true;
    await publish(creationId);
    return "published";
  } catch {
    return publishing ? "unconfirmed" : "failed";
  } finally {
    controller.abort();
    const orphans = attempted.filter(key => !temporary.some(url => url.endsWith(key)));
    if (temporary.length || orphans.length) await removeTemporary(temporary, orphans);
  }
}
