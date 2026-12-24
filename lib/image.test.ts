import { createHash } from "node:crypto";
import sharp from "sharp";
import { expect, it } from "vitest";
import { preparePhoto } from "@/lib/image";

const jpeg = await sharp({ create: { width: 3200, height: 100, channels: 3, background: "blue" } })
  .withMetadata({ orientation: 6 }).jpeg().toBuffer();

it("aplica la orientación EXIF antes de eliminar metadatos y limitar el lado largo a 2560 píxeles", async () => {
  const result = await preparePhoto(new File([jpeg], "ruta.jpg", { type: "image/jpeg" }));
  const metadata = await sharp(result.data).metadata();
  expect(metadata.exif).toBeUndefined();
  expect(metadata).toMatchObject({ format: "webp", width: 80, height: 2560 });
  expect(result.metadata).toMatchObject({ format: "jpeg", sizeBytes: jpeg.byteLength, exifAvailable: true, gpsAvailable: false });
  expect(result).toMatchObject({
    width: metadata.width, height: metadata.height,
    sha256: createHash("sha256").update(result.data).digest("hex"),
  });
});

it.each([
  ["vacío", new Uint8Array(0)],
  ["demasiado grande", new Uint8Array(4_000_001)],
  ["JPEG declarado como PNG", jpeg],
  ["texto", "imagen"],
] as const)("rechaza un archivo %s", async (_, data) => {
  await expect(preparePhoto(new File([data], "imagen.png", { type: "image/png" }))).rejects.toThrow();
});

it("rechaza un HEIC ilegible en vez de guardarlo sin convertir", async () => {
  // A real HEIC is converted on the device by the panel; if one reaches the
  // server, it is only accepted when the image library can decode it.
  await expect(preparePhoto(new File(["no es heic"], "IMG_1.heic", { type: "image/heic" })))
    .rejects.toThrow();
  await expect(preparePhoto(new File([jpeg], "IMG_1.heic", { type: "image/heic" })))
    .rejects.toThrow("Formato de imagen no válido");
});
