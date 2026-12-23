import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { del, put } from "@vercel/blob";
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

export async function instagramDestination() {
  if (process.env.INSTAGRAM_PUBLISH_ENABLED === "false" || !instagramProductionConfigured()) {
    return "disabled" as const;
  }
  const mode = process.env.INSTAGRAM_PUBLISH_MODE?.trim();
  if (mode && mode !== "feed" && mode !== "stories") return "disabled" as const;
  const token = await getInstagramAccessToken().catch(() => null);
  if (!token) return "disabled" as const;
  // Once the member accepts the connection, new web stories go to Instagram
  // Stories by default, with every web field rendered into the slides.
  return mode === "feed" ? "feed" as const : "stories" as const;
}

function captionFor(story: NewStory) {
  const title = story.title + "\n📍 " + story.location + ", " + story.region;
  const text = title + "\n\n" + story.summary;
  if (text.length <= 2200) return text;
  return text.slice(0, 2199).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + "…";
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

// Only called after a member successfully publishes a new story on the website.
// Never replay a publish request, including after a timeout with an ambiguous result.
export async function publishToInstagram(
  story: NewStory,
  photos: { file: File; alt: string }[],
): Promise<InstagramResult> {
  const token = await getInstagramAccessToken().catch(() => null);
  const destination = await instagramDestination();
  if (destination === "disabled" || !token) return "disabled";

  const temporary: string[] = [];
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(210_000)]);
  const api = instagramApi(token, signal);
  async function upload(jpeg: Buffer) {
    const { url } = await put("instagram-upload/" + randomUUID() + ".jpg", jpeg, {
      access: "public", contentType: "image/jpeg", addRandomSuffix: false,
      allowOverwrite: false, abortSignal: signal,
    });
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
      if (process.env.INBOX_READ_WRITE_TOKEN) {
        await savePrivate("instagram-sent/" + media.id + ".json", JSON.stringify({ slug: story.slug }), "application/json");
      }
    }
    const endpoint = owner + "/media";
    const children: string[] = [];
    if (destination === "stories") {
      const pages = await storyPages(story, photos.length);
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
    if (temporary.length) {
      await del(temporary, { abortSignal: AbortSignal.timeout(10_000) }).catch(() => {
        console.warn("No se pudieron retirar todas las copias temporales de Instagram.");
      });
    }
  }
}
