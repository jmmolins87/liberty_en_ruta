import { createHash } from "node:crypto";
import sharp from "sharp";

// HEIF is accepted when the bundled libvips can decode it; the panel normally
// converts HEIC/HEIF to JPEG on the device first, so this is a fallback for
// direct submissions. A build without a HEIF decoder rejects the file with a
// clear error instead of storing something unreadable.
const formats = new Set(["jpeg", "png", "webp", "heif"]);

function declaredTypeMatches(format: string, type: string) {
  if (format === "heif") return type === "image/heic" || type === "image/heif";
  return type === "image/" + format;
}

export type PhotoMetadata = {
  format: string; sizeBytes: number; capturedAt?: string;
  cameraMake?: string; cameraModel?: string;
  exifAvailable: boolean; gpsAvailable: boolean;
  // Place names exactly as the source metadata states them (XMP/IPTC);
  // absent when the file does not carry them, never invented.
  location?: string; region?: string;
  origin?: string; instagramId?: string; instagramShortcode?: string; caption?: string;
};

function tagText(group: unknown, ...keys: string[]) {
  if (!group || typeof group !== "object") return undefined;
  for (const key of keys) {
    const value = (group as Record<string, { description?: unknown }>)[key]?.description;
    if (typeof value === "string" && value.replaceAll("\0", "").trim()) {
      return value.replaceAll("\0", "").trim().slice(0, 200);
    }
  }
  return undefined;
}

// Extract every metadata field the source actually exposes before the stored
// copy is re-encoded without EXIF. Absence is recorded explicitly
// (exifAvailable/gpsAvailable false) instead of inventing values; GPS is
// rounded to ~100 m, matching the panel's privacy rule.
async function extractMetadata(buffer: ArrayBuffer, format: string, sizeBytes: number) {
  const metadata: PhotoMetadata = { format, sizeBytes, exifAvailable: false, gpsAvailable: false };
  let point: { latitude: number; longitude: number } | undefined;
  try {
    const { load } = await import("exifreader");
    const tags = await load(buffer, {
      expanded: true, async: true, decompress: { maxDecompressedSize: 1024 * 1024 },
      includeTags: { exif: true, gps: true, xmp: true, iptc: true, png: true },
    });
    const { exif, gps, xmp, iptc } = tags;
    metadata.cameraMake = tagText(exif, "Make");
    metadata.cameraModel = tagText(exif, "Model");
    const rawDate = tagText(exif, "DateTimeOriginal", "DateTimeDigitized", "DateTime") ||
      tagText(xmp, "DateTimeOriginal", "DateCreated", "CreateDate");
    const parts = rawDate?.match(/^((?:19|20)\d\d)[:\-](\d\d)[:\-](\d\d)[T ](\d\d):(\d\d):(\d\d)/);
    if (parts) metadata.capturedAt = `${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}:${parts[5]}:${parts[6]}`;
    metadata.exifAvailable = Boolean(exif && Object.keys(exif).length);
    metadata.location = tagText(xmp, "City", "Location", "Sublocation") ||
      tagText(iptc, "City", "Sub-location");
    metadata.region = tagText(xmp, "State", "Province") || tagText(iptc, "Province/State");
    if (metadata.location) metadata.location = metadata.location.slice(0, 120);
    if (metadata.region) metadata.region = metadata.region.slice(0, 120);
    // EXIF GPS first, XMP GPS as the fallback the panel reader also uses.
    const decimal = (value?: string) => {
      const match = value?.match(/^(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?))?\s*([NSEW])?$/i);
      if (!match || Number(match[2]) >= 60) return NaN;
      const n = Number(match[1]) + Number(match[2] || 0) / 60;
      return /[SW]/i.test(match[3] || "") ? -Math.abs(n) : n;
    };
    const lat = gps?.Latitude ?? decimal(tagText(xmp, "GPSLatitude"));
    const lon = gps?.Longitude ?? decimal(tagText(xmp, "GPSLongitude"));
    if (typeof lat === "number" && typeof lon === "number" && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 &&
        !(lat === 0 && lon === 0)) {
      metadata.gpsAvailable = true;
      const round = (v: number) => Math.sign(v) * Math.round(Math.abs(v) * 1000 + 1e-9) / 1000;
      point = { latitude: round(lat), longitude: round(lon) };
    }
  } catch {
    // Unreadable metadata never blocks publishing the photo itself.
  }
  return { metadata, point };
}

export async function preparePhoto(file: File) {
  if (!file.size || file.size > 4_000_000) throw new Error("Tamaño de imagen no válido");
  const buffer = await file.arrayBuffer();
  const input = sharp(buffer, { limitInputPixels: 40_000_000, failOn: "warning" });
  const { format, pages } = await input.metadata();
  if (!formats.has(format) || !declaredTypeMatches(format, file.type) || (pages && pages > 1)) {
    throw new Error("Formato de imagen no válido");
  }
  // Decode before publishing. Auto-orientation is applied before stripping EXIF, including GPS.
  const { data, info } = await input.autoOrient()
    .resize(2560, 2560, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 88 }).toBuffer({ resolveWithObject: true });
  const sha256 = createHash("sha256").update(data).digest("hex");
  const { metadata, point } = await extractMetadata(buffer, format, file.size);
  return { data, width: info.width, height: info.height, sha256, metadata, point };
}
