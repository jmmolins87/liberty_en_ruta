import { expect, it } from "vitest";
import { readEdit, readStory } from "./admin-story";

function submission() {
  const form = new FormData();
  form.set("title", "¡Día de playa!");
  form.set("summary", "El camino al mar.");
  form.set("location", "Cádiz");
  form.set("region", "Andalucía");
  form.append("photos", new File(["a"], "costa.jpg", { type: "image/jpeg" }));
  form.append("photos", new File(["b"], "sol.png", { type: "image/png" }));
  form.append("alt", "La costa");
  form.append("alt", "El sol");
  return form;
}

it("genera la ruta en el servidor y conserva el orden de portada y descripciones", () => {
  const form = submission();
  form.set("slug", "../ajeno");
  form.set("date", "2026-02-28");
  const input = readStory(form)!;
  expect(input.story).toMatchObject({
    slug: expect.stringMatching(/^dia-de-playa-[0-9a-f]{8}$/),
    coordinates: null,
    publishedAt: "2026-02-28T00:00:00.000Z",
  });
  expect(input.photos.map(({ file, alt }) => [file.name, alt])).toEqual([
    ["costa.jpg", "La costa"], ["sol.png", "El sol"],
  ]);
});

it("deriva la ruta de la clave del cliente para que un reintento no duplique la historia", () => {
  const key = "123e4567-e89b-12d3-a456-426614174000";
  const first = submission();
  first.set("clientKey", key);
  const retry = submission();
  retry.set("clientKey", key);
  const other = submission();
  other.set("clientKey", "123e4567-e89b-12d3-a456-426614174001");
  expect(readStory(first)?.story.slug).toMatch(/^dia-de-playa-[0-9a-f]{12}$/);
  expect(readStory(retry)?.story.slug).toBe(readStory(first)?.story.slug);
  expect(readStory(other)?.story.slug).not.toBe(readStory(first)?.story.slug);
  expect(readStory(first)?.idempotent).toBe(true);
  const invalid = submission();
  invalid.set("clientKey", "no-es-una-clave");
  expect(readStory(invalid)).toBeNull();
});

it.each(["2024-02-29", "2024-03-02"])("guarda el inicio y el fin del viaje hasta %s", endDate => {
  const form = submission();
  form.set("startDate", "2024-02-29");
  form.set("endDate", endDate);
  expect(readStory(form)?.story).toMatchObject({
    startDate: "2024-02-29", endDate, publishedAt: "2024-02-29T00:00:00.000Z",
  });
});

it.each([
  ["2026-01-02", "2026-01-01"], ["2026-02-29", "2026-03-01"], ["2026-01-01", "2026-02-29"],
  ["", "2026-01-01"], ["2026-01-01", ""],
])("rechaza el intervalo inválido o incompleto %s a %s", (startDate, endDate) => {
  const form = submission();
  form.set("startDate", startDate);
  form.set("endDate", endDate);
  expect(readStory(form)).toBeNull();
});

it("acepta coordenadas completas con coma o punto y conserva el cero", () => {
  const form = submission();
  form.set("latitude", "0");
  form.set("longitude", "-6,25");
  expect(readStory(form)?.story.coordinates).toEqual({ latitude: 0, longitude: -6.25, source: "" });
  form.set("longitude", "180.01");
  expect(readStory(form)).toBeNull();
  form.set("longitude", "10");
  form.set("latitude", "-91");
  expect(readStory(form)).toBeNull();
});

it("redondea las coordenadas a unos 100 metros salvo confirmación explícita de exactas", () => {
  const form = submission();
  form.set("latitude", "36.529741");
  form.set("longitude", "-6.292483");
  form.append("photoLatitude", "36.529741");
  form.append("photoLongitude", "-6.292483");
  form.append("photoLatitude", "");
  form.append("photoLongitude", "");
  const rounded = readStory(form)!;
  expect(rounded.story.coordinates).toEqual({ latitude: 36.53, longitude: -6.292, source: "" });
  expect(rounded.photos[0].point).toEqual({ latitude: 36.53, longitude: -6.292 });

  form.set("gpsExact", "on");
  const exact = readStory(form)!;
  expect(exact.story.coordinates).toEqual({ latitude: 36.529741, longitude: -6.292483, source: "" });
  expect(exact.photos[0].point).toEqual({ latitude: 36.529741, longitude: -6.292483 });
});

it.each([
  ["title", " "], ["summary", "x".repeat(5001)], ["date", "2025-02-29"],
  ["latitude", "10"], ["longitude", "15"], ["photos", "x"], ["alt", "sin pareja"],
])("rechaza campos inválidos o incompletos (%s)", (key, value) => {
  const form = submission();
  form.set(key, value);
  expect(readStory(form)).toBeNull();
});

it("rechaza formatos no admitidos y fotos vacías, y acepta HEIC/HEIF para convertir en servidor", () => {
  for (const file of [new File(["x"], "foto.svg", { type: "image/svg+xml" }), new File([], "a.png", { type: "image/png" })]) {
    const form = submission();
    form.append("photos", file);
    form.append("alt", "Una foto");
    expect(readStory(form)).toBeNull();
  }
  const heic = submission();
  heic.append("photos", new File(["x"], "IMG_1.heic", { type: "image/heic" }));
  heic.append("alt", "Foto del móvil");
  expect(readStory(heic)?.photos).toHaveLength(3);
});

it("acepta más de 10 fotos hasta el máximo de 20 y protege el máximo de 4 MB por envío", () => {
  const form = submission();
  for (let i = 0; i < 18; i++) {
    form.append("photos", new File(["x"], "sol.png", { type: "image/png" }));
    form.append("alt", "El sol");
  }
  expect(readStory(form)?.photos).toHaveLength(20);
  form.append("photos", new File(["x"], "sol.png", { type: "image/png" }));
  form.append("alt", "El sol");
  expect(readStory(form)).toBeNull();

  const heavy = submission();
  heavy.append("photos", new File([new Uint8Array(4_000_000)], "costa.png", { type: "image/png" }));
  heavy.append("alt", "La costa");
  expect(readStory(heavy)).toBeNull();
});

it("vincula puntos opcionales a cada foto y rechaza pares inválidos o desalineados", () => {
  const form = submission();
  form.append("photoLatitude", "-12,5");
  form.append("photoLongitude", "0");
  expect(readStory(form)).toBeNull();
  form.append("photoLatitude", "");
  form.append("photoLongitude", "");
  const photos = readStory(form)!.photos;
  expect(photos[0].point).toEqual({ latitude: -12.5, longitude: 0 });
  // Explicitly empty means removed: the file GPS must not resurrect it.
  expect(photos[1].point).toBeNull();
  form.set("photoLongitude", "20");
  expect(readStory(form)).toBeNull();
  form.append("photoLongitude", "0");
  expect(readStory(form)).toBeNull();
  form.set("photoLatitude", "91");
  form.append("photoLatitude", "45");
  expect(readStory(form)).toBeNull();
});

it("aplica el mismo límite y redondeo al editar", () => {
  const form = submission();
  form.set("slug", "dia-de-playa");
  form.set("version", "a".repeat(64));
  form.set("latitude", "36.529741");
  form.set("longitude", "-6.292483");
  form.append("photoId", "0");
  form.append("photoId", "1");
  // Edit submissions carry only new files; drop the create photos.
  form.delete("photos");
  const edit = readEdit(form)!;
  expect(edit.coordinates).toEqual({ latitude: 36.53, longitude: -6.292 });
  for (let i = 0; i < 19; i++) {
    form.append("photoId", String(i + 2));
    form.append("alt", "Foto");
  }
  expect(readEdit(form)).toBeNull();
});

it("lugar vacío se completa después desde metadatos y 0,0 no es una coordenada", () => {
  const form = submission();
  form.set("location", "");
  form.set("region", "");
  form.set("latitude", "0");
  form.set("longitude", "0");
  const input = readStory(form)!;
  expect(input.story).toMatchObject({ location: "", region: "", coordinates: null });
});
