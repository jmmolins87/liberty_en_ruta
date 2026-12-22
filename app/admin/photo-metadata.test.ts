import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import { suggestStory } from "@/app/admin/photo-metadata";

const picture = () => sharp({ create: { width: 10, height: 10, channels: 3, background: "blue" } });
const signal = new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());

it.each(["jpeg", "webp", "png"] as const)("lee fecha, GPS y pie de foto en %s", async format => {
  const data = await picture().withExif({
    IFD0: { ImageDescription: "Paseo por el pinar" },
    IFD2: { DateTimeOriginal: "2026:09:17 23:56:01" },
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "40/1 33/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "1/1 39/1 0/1" },
  })[format]().toBuffer();
  const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
    Response.json({ location: "Orihuela del Tremedal", region: "Teruel" }));
  vi.stubGlobal("fetch", request);
  const draft = await suggestStory([new File([data], "IMG_001." + format)], signal);
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0];
  expect(url).toBe("/api/admin/photo-location");
  expect(Object.fromEntries(options.body as FormData)).toEqual({ latitude: "40.55", longitude: "-1.65" });
  expect(draft.fields).toEqual({
    title: "Una parada en Orihuela del Tremedal", startDate: "2026-09-17", endDate: "2026-09-17", latitude: "40.55",
    longitude: "-1.65", location: "Orihuela del Tremedal", region: "Teruel", summary: "Paseo por el pinar",
  });
  expect(draft.descriptions).toEqual(["Paseo por el pinar"]);
});

it("respeta el título, el lugar, la región y el día local en XMP sin consultar la red", async () => {
  const data = await picture().withXmp(`<x:xmpmeta xmlns:x="adobe:ns:meta/">
    <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
      <rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"
        photoshop:City="Málaga" photoshop:State="Andalucía" photoshop:DateCreated="2026-05-01T00:12:34+02:00">
        <dc:title><rdf:Alt><rdf:li xml:lang="x-default">De ruta</rdf:li></rdf:Alt></dc:title>
        <dc:description>Una parada junto al mar</dc:description>
      </rdf:Description>
    </rdf:RDF></x:xmpmeta>`).jpeg().toBuffer();
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  const draft = await suggestStory([new File([data], "IMG_20261222.jpg")], signal);
  expect(draft.fields).toMatchObject({
    title: "De ruta", location: "Málaga", region: "Andalucía", startDate: "2026-05-01", endDate: "2026-05-01",
    summary: "Una parada junto al mar", latitude: "", longitude: "",
  });
  expect(request).not.toHaveBeenCalled();
});

it("usa el siguiente original si la portada carece de GPS y mantiene el par de coordenadas ante un error", async () => {
  const data = await picture().withExif({
    IFD3: { GPSLatitudeRef: "S", GPSLatitude: "10/1 30/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "0/1 0/1 0/1" },
    IFD0: { ImageDescription: "A".repeat(300) },
  }).jpeg().toBuffer();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sin conexión")));
  const draft = await suggestStory([new File(["sin datos"], "primer-paseo.jpg"), new File([data], "IMG_20261010.jpg")], signal);
  expect(draft.fields).toMatchObject({ startDate: "2026-10-10", endDate: "2026-10-10", latitude: "-10.5", longitude: "0", location: "", region: "" });
  expect(draft.descriptions[0]).toBe("primer paseo");
  expect(draft.descriptions[1]).toHaveLength(250);
  expect(draft.usedGazetteer).toBe(false);
});

it("no inventa fecha ni lugar si no hay metadatos ni una fecha válida en el nombre", async () => {
  const draft = await suggestStory([new File(["x"], "IMG_20260229.jpg")], signal);
  expect(draft.fields).toMatchObject({ location: "", region: "", startDate: "", endDate: "", latitude: "", longitude: "" });
  expect(draft.descriptions[0]).not.toContain("IMG");
});

it("calcula los extremos entre años sin reordenar las fotos ni contar días inexistentes", async () => {
  const files = await Promise.all(["2027:01:02", "2026:12:30", "2027:02:29", "2027:01:01"].map(async (day, i) => {
    const data = await picture().withExif({
      IFD0: { ImageDescription: "Parada " + i },
      IFD2: { DateTimeOriginal: day + " 23:59:59" },
    }).jpeg().toBuffer();
    return new File([data], "IMG_" + i + ".jpg");
  }));
  const draft = await suggestStory(files, signal);
  expect(draft.fields).toMatchObject({ startDate: "2026-12-30", endDate: "2027-01-02" });
  expect(draft.descriptions).toEqual(["Parada 0", "Parada 1", "Parada 2", "Parada 3"]);
});

it("no atribuye a la ciudad de portada las coordenadas de otra parada", async () => {
  const cover = await picture().withXmp(`<x:xmpmeta xmlns:x="adobe:ns:meta/">
    <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
      <rdf:Description xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"
        photoshop:City="Málaga" photoshop:State="Andalucía"/>
    </rdf:RDF></x:xmpmeta>`).jpeg().toBuffer();
  const other = await picture().withExif({
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "40/1 33/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "1/1 39/1 0/1" },
  }).jpeg().toBuffer();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ location: "Orihuela del Tremedal", region: "Teruel" })));
  const draft = await suggestStory([new File([cover], "playa.jpg"), new File([other], "pinar.jpg")], signal);
  expect(draft.fields).toMatchObject({ location: "Málaga", region: "Andalucía", latitude: "", longitude: "" });
});
