import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { del, put } from "@vercel/blob";
import sharp from "sharp";
import { z } from "zod";
import type { NewStory } from "@/lib/stories";

const graph = "https://graph.instagram.com/v26.0/";
const id = z.string().regex(/^\d+$/);
const account = z.object({ user_id: id, username: z.string() });
const profile = z.union([account, z.object({ data: z.tuple([account]) }).transform(({ data }) => data[0])]);
const container = z.object({ id });
const processing = z.object({ status_code: z.string() });

export type InstagramResult = "disabled" | "wrong-account" | "failed" | "unconfirmed" | "published";

export function instagramEnabled() {
  return process.env.INSTAGRAM_PUBLISH_ENABLED === "true" &&
    Boolean(process.env.INSTAGRAM_ACCESS_TOKEN?.trim() && process.env.BLOB_READ_WRITE_TOKEN) &&
    process.env.NODE_ENV === "production" && !process.env.LIBERTY_DATA_DIR &&
    process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production";
}

function captionFor(story: NewStory) {
  const title = story.title + "\n📍 " + story.location + ", " + story.region;
  const text = title + "\n\n" + story.summary;
  if (text.length <= 2200) return text;
  return text.slice(0, 2199).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + "…";
}

function instagramApi(token: string, signal: AbortSignal) {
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

  return { request, ready };
}

// Only called after a member successfully publishes a new story on the website.
// Never replay a publish request, including after a timeout with an ambiguous result.
export async function publishToInstagram(
  story: NewStory,
  photos: { file: File; alt: string }[],
): Promise<InstagramResult> {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  if (!instagramEnabled() || !token) return "disabled";

  const temporary: string[] = [];
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(210_000)]);
  const api = instagramApi(token, signal);
  let publishing = false;
  try {
    const owner = profile.parse(await api.request("me?fields=user_id,username"));
    if (owner.username.toLowerCase() !== "liberty_en_ruta") return "wrong-account";

    const caption = captionFor(story);
    const carousel = photos.length > 1;
    const endpoint = owner.user_id + "/media";
    const children: string[] = [];
    for (const { file, alt } of photos) {
      // Instagram fetches public JPEGs. Keep the web originals and private inbox separate.
      const photo = sharp(await file.arrayBuffer(), { limitInputPixels: 40_000_000 }).autoOrient();
      const { width, height, orientation } = await photo.metadata();
      const ratio = orientation && orientation >= 5 ? height / width : width / height;
      const frameHeight = carousel ? 1080 : Math.min(1350, Math.max(566, Math.round(1080 / ratio)));
      const jpeg = await photo.resize(1080, frameHeight, { fit: "contain", background: "#ffffff" })
        .flatten({ background: "#ffffff" }).jpeg({ quality: 92 }).toBuffer();
      const { url } = await put("instagram-upload/" + randomUUID() + ".jpg", jpeg, {
        access: "public", contentType: "image/jpeg", addRandomSuffix: false,
        allowOverwrite: false, abortSignal: signal,
      });
      temporary.push(url);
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
    container.parse(await api.request(owner.user_id + "/media_publish", { creation_id: creationId }));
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
