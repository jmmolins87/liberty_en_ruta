import type { ExpandedTags } from "exifreader";

type Point = { latitude: string; longitude: string };
type Place = { location: string; region: string };
type Metadata = Place & {
  title: string; caption: string; alt: string; date: string; point?: Point;
};
export type Suggestions = {
  fields: Place & Point & { title: string; summary: string; startDate: string; endDate: string };
  descriptions: string[];
  points: (Point | undefined)[];
  usedGazetteer: boolean;
};

function text(group: unknown, ...keys: string[]) {
  if (!group || typeof group !== "object") return "";
  for (const key of keys) {
    const tag = (group as Record<string, { description?: unknown }>)[key];
    if (typeof tag?.description === "string") {
      const value = tag.description.replaceAll("\0", "").trim();
      if (value) return value;
    }
  }
  return "";
}

function captureDate(...values: string[]) {
  for (const value of values) {
    const parts = value.match(/(?:^|\D)((?:19|20)\d\d)[:_-]?(\d\d)[:_-]?(\d\d)(?!\d{7})/);
    if (!parts) continue;
    const iso = parts.slice(1).join("-");
    const date = new Date(iso);
    if (Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso)) return iso;
  }
  return "";
}

function decimal(value: string) {
  const match = value.match(/^(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?))?\s*([NSEW])?$/i);
  if (!match || Number(match[2]) >= 60) return NaN;
  const n = Number(match[1]) + Number(match[2] || 0) / 60;
  return /[SW]/i.test(match[3] || "") ? -Math.abs(n) : n;
}

// GPS read from a photo is rounded to three decimals (about 100 m) before it
// reaches the form, the place lookup or the public map. Publishing an exact
// point is still possible, but only by typing it and explicitly confirming it
// in the form; the server applies the same rounding by default.
export function roundCoordinate(value: number) {
  // Round halves away from zero so western/southern coordinates round the
  // same way as eastern/northern ones (Math.round alone rounds -1662.5 up).
  // The epsilon absorbs binary float error from the EXIF degrees/minutes/
  // seconds sum (40.5525 can arrive as 40.55249999… and round down to
  // 40.552); at 1e-9 of the scaled value it cannot move a real coordinate
  // across a boundary, only restore an exact half.
  return String(Math.sign(value) * Math.round(Math.abs(value) * 1000 + 1e-9) / 1000);
}

function coordinates({ gps, xmp }: ExpandedTags): Point | undefined {
  const [lat, lon] = gps?.Latitude !== undefined && gps.Longitude !== undefined
    ? [gps.Latitude, gps.Longitude]
    : [decimal(text(xmp, "GPSLatitude")), decimal(text(xmp, "GPSLongitude"))];
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180) || (lat === 0 && lon === 0)) return;
  return { latitude: roundCoordinate(lat), longitude: roundCoordinate(lon) };
}

async function metadata(file: File): Promise<Metadata> {
  let tags: ExpandedTags = {};
  try {
    const { load } = await import("exifreader");
    // Process originals sequentially. Limit both the input and compressed text chunks.
    tags = await load(await file.slice(0, 32 * 1024 * 1024).arrayBuffer(), {
      expanded: true, async: true, decompress: { maxDecompressedSize: 1024 * 1024 },
      includeTags: { exif: true, gps: true, xmp: true, iptc: true, png: true },
    });
  } catch {
    // A missing or malformed metadata block must not discard the rest of the album.
  }
  const { exif, xmp, iptc, pngText } = tags;
  return {
    title: text(xmp, "title", "Headline") || text(iptc, "Object Name", "Headline") ||
      text(exif, "XPTitle", "DocumentName") || text(pngText, "Title"),
    caption: text(xmp, "description") || text(iptc, "Caption/Abstract") ||
      text(exif, "ImageDescription", "UserComment", "XPComment") || text(pngText, "Description", "Comment"),
    alt: text(xmp, "AltTextAccessibility", "ExtDescrAccessibility"),
    location: text(xmp, "City", "Location", "Sublocation") || text(iptc, "City", "Sub-location"),
    region: text(xmp, "State", "Province") || text(iptc, "Province/State"),
    date: captureDate(text(exif, "DateTimeOriginal"), text(xmp, "DateTimeOriginal", "DateCreated", "CreateDate"),
      text(iptc, "Date Created"), text(exif, "DateTimeDigitized", "DateTime"), file.name),
    point: coordinates(tags),
  };
}

async function locate(point: Point, signal: AbortSignal): Promise<Place | null> {
  const body = new FormData();
  body.set("latitude", point.latitude);
  body.set("longitude", point.longitude);
  try {
    const response = await fetch("/api/admin/photo-location", {
      method: "POST", body, signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    });
    const data = response.ok && await response.json();
    if (typeof data?.location === "string" && typeof data?.region === "string") return data;
  } catch {
    // The rounded GPS point remains editable even if the lookup fails.
  }
  return null;
}

function limit(value: string, size: number) {
  return value.trim().slice(0, size).replace(/[\uD800-\uDBFF]$/, "").trim();
}

function fileLabel(file: File) {
  const stem = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  return /^(?:IMG|DSC|DCIM|PXL|PHOTO|VID|WhatsApp|Screenshot|Captura de pantalla)\b/i.test(stem) ||
    !/\p{L}{3}/u.test(stem) || /^[a-f0-9 ]+$/i.test(stem) ? "" : stem;
}

export async function suggestStory(files: File[], signal: AbortSignal): Promise<Suggestions> {
  const photos: Metadata[] = [];
  for (const file of files) {
    signal.throwIfAborted();
    photos.push(await metadata(file));
  }
  signal.throwIfAborted();
  // An album may span several towns. Never borrow another stop's GPS point.
  const reference = photos.find(photo => photo.point || photo.location) ??
    photos.find(photo => photo.region) ?? photos[0];
  const point = reference.point;
  const nearby = point && (!reference.location || !reference.region) ? await locate(point, signal) : null;
  const location = limit(reference.location || nearby?.location || "", 120);
  const region = limit(reference.region || nearby?.region || "", 120);
  const dates = photos.map(photo => photo.date).filter(Boolean).sort();
  const startDate = dates[0] ?? "";
  const endDate = dates.at(-1) ?? "";
  const place = [location, region !== location && region].filter(Boolean).join(", ");
  const where = location || region;
  const title = photos[0].title || (where && "Una parada en " + where) || fileLabel(files[0]) ||
    "En ruta en autocaravana";
  const captions = [...new Set(photos.map(photo => photo.caption).filter(Boolean))];
  const count = files.length === 1 ? "Una fotografía" : files.length + " fotografías";
  const summary = captions.join("\n\n") || (place ? place + "\n\n" : "") + count + " de nuestra ruta en autocaravana.";
  return {
    fields: {
      title: limit(title, 120), summary: limit(summary, 5000), startDate, endDate, location, region,
      latitude: point?.latitude ?? "", longitude: point?.longitude ?? "",
    },
    points: photos.map(photo => photo.point),
    descriptions: photos.map((photo, i) => limit(photo.alt || photo.caption || photo.title || fileLabel(files[i]) ||
      `${photo.location || where || title} · Foto ${i + 1} de ${files.length}`, 250)),
    usedGazetteer: Boolean(nearby),
  };
}

export async function suggestPhoto(file: File) {
  const photo = await metadata(file);
  return { alt: limit(photo.alt || photo.caption || photo.title || fileLabel(file), 250), point: photo.point };
}
