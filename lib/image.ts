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

export async function preparePhoto(file: File) {
  if (!file.size || file.size > 4_000_000) throw new Error("Tamaño de imagen no válido");
  const input = sharp(await file.arrayBuffer(), { limitInputPixels: 40_000_000, failOn: "warning" });
  const { format, pages } = await input.metadata();
  if (!formats.has(format) || !declaredTypeMatches(format, file.type) || (pages && pages > 1)) {
    throw new Error("Formato de imagen no válido");
  }
  // Decode before publishing. Auto-orientation is applied before stripping EXIF, including GPS.
  const { data, info } = await input.autoOrient()
    .resize(2560, 2560, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 88 }).toBuffer({ resolveWithObject: true });
  const sha256 = createHash("sha256").update(data).digest("hex");
  return { data, width: info.width, height: info.height, sha256 };
}
