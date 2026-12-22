import { createHash } from "node:crypto";
import sharp from "sharp";

const formats = new Set(["jpeg", "png", "webp"]);

export async function preparePhoto(file: File) {
  if (!file.size || file.size > 4_000_000) throw new Error("Tamaño de imagen no válido");
  const input = sharp(await file.arrayBuffer(), { limitInputPixels: 40_000_000, failOn: "warning" });
  const { format, pages } = await input.metadata();
  if (!formats.has(format) || file.type !== "image/" + format || (pages && pages > 1)) {
    throw new Error("Formato de imagen no válido");
  }
  // Decode before publishing. Auto-orientation is applied before stripping EXIF, including GPS.
  const { data, info } = await input.autoOrient()
    .resize(2560, 2560, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 88 }).toBuffer({ resolveWithObject: true });
  const sha256 = createHash("sha256").update(data).digest("hex");
  return { data, width: info.width, height: info.height, sha256 };
}
