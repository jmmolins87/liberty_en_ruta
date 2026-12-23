import { randomUUID } from "node:crypto";
import { z } from "zod";

const text = z.string().trim().min(1);
const coordinate = (range: number) => z.string().trim()
  .regex(/^[+-]?\d+(?:[.,]\d+)?$/)
  .transform((value) => Number(value.replace(",", ".")))
  .pipe(z.number().min(-range).max(range));
const date = z.iso.date().or(z.literal(""));
const image = z.file().min(1).max(4_000_000).mime(["image/jpeg", "image/png", "image/webp"]);
const point = z.object({ latitude: coordinate(90), longitude: coordinate(180) });
const storyFields = z.object({
  title: text.max(120),
  summary: text.max(5000),
  location: text.max(120),
  region: text.max(120),
  startDate: date,
  endDate: date,
  coordinates: point.nullable(),
  points: z.array(point.nullable()),
  photos: z.array(image).min(1),
  descriptions: z.array(text.max(250)).min(1),
});
const editFields = storyFields.extend({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  version: z.string().regex(/^[a-f0-9]{64}$/),
  location: z.string().trim().max(120),
  region: z.string().trim().max(120),
  photos: z.array(image),
  photoIds: z.array(z.string().regex(/^(?:0|[1-9]\d*|new)$/)).min(1),
});

function values(form: FormData) {
  const latitude = form.get("latitude");
  const longitude = form.get("longitude");
  const latitudes = form.getAll("photoLatitude");
  const longitudes = form.getAll("photoLongitude");
  const legacy = !form.has("startDate") && !form.has("endDate") ? form.get("date") : null;
  return {
    ...Object.fromEntries(form),
    startDate: form.get("startDate") ?? legacy ?? "",
    endDate: form.get("endDate") ?? legacy ?? "",
    coordinates: latitude || longitude ? { latitude, longitude } : null,
    points: latitudes.length !== longitudes.length ? null : latitudes.map((lat, i) =>
      lat === "" && longitudes[i] === "" ? null : { latitude: lat, longitude: longitudes[i] }),
    photos: form.getAll("photos"),
    descriptions: form.getAll("alt"),
  };
}

function valid({ startDate, endDate, photos, points, descriptions }: z.infer<typeof storyFields>) {
  return (!points.length || points.length === descriptions.length) &&
    Boolean(startDate) === Boolean(endDate) && startDate <= endDate &&
    photos.reduce((total, file) => total + file.size, 0) <= 4_000_000;
}

export function readStory(form: FormData) {
  const result = storyFields.safeParse(values(form));
  if (!result.success || !valid(result.data)) return null;
  const { startDate, endDate, coordinates, photos, descriptions, points, ...fields } = result.data;
  if (photos.length !== descriptions.length) return null;
  const prefix = fields.title.toLowerCase().normalize("NFKD")
    .replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-|-$/g, "");
  return {
    story: {
      ...fields,
      slug: `${prefix || "viaje"}-${randomUUID().slice(0, 8)}`,
      coordinates: coordinates && { ...coordinates, source: "" },
      ...(startDate && { startDate, endDate }),
      publishedAt: startDate ? new Date(startDate).toISOString() : new Date().toISOString(),
    },
    photos: photos.map((file, index) => ({ file, alt: descriptions[index], point: points[index] ?? undefined })),
  };
}

export function readEdit(form: FormData) {
  const result = editFields.safeParse({ ...values(form), photoIds: form.getAll("photoId") });
  if (!result.success || !valid(result.data)) return null;
  const { photoIds, descriptions, photos } = result.data;
  const existing = photoIds.filter(id => id !== "new");
  if (photoIds.length !== descriptions.length || existing.length + photos.length !== photoIds.length ||
      new Set(existing).size !== existing.length) return null;
  return result.data;
}

export type StoryEdit = NonNullable<ReturnType<typeof readEdit>>;
