import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";

// Keep in sync with maxPhotos in app/admin/prepare-photos.ts.
export const maxStoryPhotos = 20;

const text = z.string().trim().min(1);
const coordinate = (range: number) => z.string().trim()
  .regex(/^[+-]?\d+(?:[.,]\d+)?$/)
  .transform((value) => Number(value.replace(",", ".")))
  .pipe(z.number().min(-range).max(range));
const date = z.iso.date().or(z.literal(""));
const image = z.file().min(1).max(4_000_000)
  .mime(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);
const point = z.object({ latitude: coordinate(90), longitude: coordinate(180) });
const storyFields = z.object({
  title: text.max(120),
  summary: text.max(5000),
  // May arrive empty when the photos carry GPS/place metadata; createStory
  // completes them from that metadata or rejects with a clear message.
  location: z.string().trim().max(120),
  region: z.string().trim().max(120),
  startDate: date,
  endDate: date,
  coordinates: point.nullable(),
  points: z.array(point.nullable()).max(maxStoryPhotos),
  photos: z.array(image).min(1).max(maxStoryPhotos),
  descriptions: z.array(text.max(250)).min(1).max(maxStoryPhotos),
});
const editFields = storyFields.extend({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  version: z.string().regex(/^[a-f0-9]{64}$/),
  location: z.string().trim().max(120),
  region: z.string().trim().max(120),
  photos: z.array(image).max(maxStoryPhotos),
  photoIds: z.array(z.string().regex(/^(?:0|[1-9]\d*|new)$/)).min(1).max(maxStoryPhotos),
});

type GeoPoint = { latitude: number; longitude: number };

// Coordinates are rounded to three decimals (about 100 m) unless the member
// explicitly confirms exact publication with the gpsExact checkbox. This is
// the server-side backstop for the rounding already applied to photo GPS.
function rounded<T extends GeoPoint | null>(value: T, exact: boolean): T {
  if (!value) return value;
  // 0,0 means no GPS fix, not a place: store no coordinates instead.
  if (value.latitude === 0 && value.longitude === 0) return null as T;
  if (exact) return value;
  // Halves away from zero, matching roundCoordinate in photo-metadata,
  // including its epsilon for binary float error at exact halves.
  const round = (n: number) => Math.sign(n) * Math.round(Math.abs(n) * 1000 + 1e-9) / 1000;
  return { ...value, latitude: round(value.latitude), longitude: round(value.longitude) };
}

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

const clientKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readStory(form: FormData) {
  const result = storyFields.safeParse(values(form));
  if (!result.success || !valid(result.data)) return null;
  const { startDate, endDate, coordinates, photos, descriptions, points, ...fields } = result.data;
  if (photos.length !== descriptions.length) return null;
  // Idempotency: the panel sends a stable client key for one draft. Deriving
  // the slug from it makes a retry after a lost response collide with the
  // story already created instead of publishing a duplicate; the route then
  // returns the existing story without re-sending it to Instagram. Without a
  // key the previous random slug is kept.
  const clientKey = form.get("clientKey");
  if (clientKey !== null && (typeof clientKey !== "string" || !clientKeyPattern.test(clientKey))) return null;
  const suffix = clientKey
    ? createHash("sha256").update("liberty-story:" + clientKey.toLowerCase()).digest("hex").slice(0, 12)
    : randomUUID().slice(0, 8);
  const exact = form.get("gpsExact") === "on";
  const prefix = fields.title.toLowerCase().normalize("NFKD")
    .replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-|-$/g, "");
  return {
    story: {
      ...fields,
      slug: `${prefix || "viaje"}-${suffix}`,
      coordinates: rounded(coordinates, exact) && { ...rounded(coordinates, exact)!, source: "" as const },
      ...(startDate && { startDate, endDate }),
      publishedAt: startDate ? new Date(startDate).toISOString() : new Date().toISOString(),
    },
    photos: photos.map((file, index) => ({
      file, alt: descriptions[index],
      // An explicitly empty photo point stays empty: the file GPS does
      // not resurrect a location the member removed in the form.
      point: points.length ? rounded(points[index] ?? null, exact) : undefined,
    })),
    idempotent: Boolean(clientKey),
  };
}

export function readEdit(form: FormData) {
  const result = editFields.safeParse({ ...values(form), photoIds: form.getAll("photoId") });
  if (!result.success || !valid(result.data)) return null;
  const { photoIds, descriptions, photos } = result.data;
  const existing = photoIds.filter(id => id !== "new");
  if (photoIds.length !== descriptions.length || existing.length + photos.length !== photoIds.length ||
      new Set(existing).size !== existing.length) return null;
  const exact = form.get("gpsExact") === "on";
  return {
    ...result.data,
    coordinates: rounded(result.data.coordinates, exact),
    points: result.data.points.map(entry => rounded(entry, exact)),
  };
}

export type StoryEdit = NonNullable<ReturnType<typeof readEdit>>;
