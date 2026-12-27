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

it("extrae cámara, fecha de captura y GPS redondeado de los metadatos EXIF", async () => {
  const withExif = await sharp({ create: { width: 64, height: 48, channels: 3, background: "red" } })
    .withExif({
      IFD0: { Make: "Apple", Model: "iPhone 16 Pro" },
      IFD2: { DateTimeOriginal: "2026:12:22 18:30:00" },
      IFD3: {
        GPSLatitudeRef: "N", GPSLatitude: "40/1 33/1 900/100",
        GPSLongitudeRef: "W", GPSLongitude: "3/1 42/1 1800/100",
      },
    }).jpeg().toBuffer();
  const result = await preparePhoto(new File([withExif], "navidad.jpg", { type: "image/jpeg" }));
  expect(result.metadata).toMatchObject({
    format: "jpeg", exifAvailable: true, gpsAvailable: true,
    cameraMake: "Apple", cameraModel: "iPhone 16 Pro", capturedAt: "2026-12-22T18:30:00",
  });
  expect(result.point?.latitude).toBeCloseTo(40.553, 3);
  expect(result.point?.longitude).toBeCloseTo(-3.705, 3);
});

it("GPS 0,0 significa sin fijación: no constan coordenadas", async () => {
  const zero = await sharp({ create: { width: 10, height: 10, channels: 3, background: "red" } })
    .withExif({ IFD3: {
      GPSLatitudeRef: "N", GPSLatitude: "0/1 0/1 0/1",
      GPSLongitudeRef: "E", GPSLongitude: "0/1 0/1 0/1",
    } }).jpeg().toBuffer();
  const result = await preparePhoto(new File([zero], "cero.jpg", { type: "image/jpeg" }));
  expect(result.point).toBeUndefined();
  expect(result.metadata.gpsAvailable).toBe(false);
});

it("extrae lugar y región de XMP sin inventarlos si faltan", async () => {
  const xmp = await sharp({ create: { width: 10, height: 10, channels: 3, background: "red" } })
    .withXmp(`<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
      <rdf:Description xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"
        photoshop:City="Málaga" photoshop:State="Andalucía" />
    </rdf:RDF></x:xmpmeta>`).jpeg().toBuffer();
  const result = await preparePhoto(new File([xmp], "xmp.jpg", { type: "image/jpeg" }));
  expect(result.metadata).toMatchObject({ location: "Málaga", region: "Andalucía" });
  const plain = await preparePhoto(new File([jpeg], "plana.jpg", { type: "image/jpeg" }));
  expect(plain.metadata.location).toBeUndefined();
  expect(plain.metadata.region).toBeUndefined();
});
