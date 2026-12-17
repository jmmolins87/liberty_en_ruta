import { afterEach, expect, it, vi } from "vitest";
import { fetchLandingStories } from "./landing-stories";

const origin = "http://localhost:3001";
const photo = {
  title: "Faro",
  caption: "Atardecer en Galicia",
  image: { url: "https://demo.public.blob.vercel-storage.com/faro.jpg" },
};
const story = {
  slug: "costa-da-morte", status: "published", title: "Costa da Morte",
  summary: "Ruta por el Atlántico", region: "Galicia", km: "680 km", days: "5 días",
  photos: [photo, photo],
};

afterEach(() => vi.unstubAllGlobals());

it("solicita solo cuatro historias publicadas y envía al carrusel solo los datos de portada", async () => {
  const request = vi.fn<(url: URL) => Promise<Response>>().mockResolvedValue(Response.json({ docs: [story] }));
  vi.stubGlobal("fetch", request);
  const results = await fetchLandingStories(origin);
  const [url] = request.mock.calls[0];
  expect(url.pathname).toBe("/api/stories");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    "where[status][equals]": "published", limit: "4", depth: "1", sort: "-date",
  });
  expect(results).toEqual([{
    slug: story.slug, title: story.title, region: story.region, description: story.summary,
    distance: "680 km · 5 días", image: photo.image.url, alt: "Faro — Atardecer en Galicia", photoCount: 2,
  }]);
});

it("distingue la colección vacía de una respuesta HTTP fallida", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ docs: [] }))
    .mockResolvedValueOnce(new Response(null, { status: 503 })));
  await expect(fetchLandingStories(origin)).resolves.toEqual([]);
  await expect(fetchLandingStories(origin)).rejects.toThrow("HTTP 503");
});

it.each([
  { status: "draft" },
  { slug: "../admin" },
  { photos: [] },
  { photos: [{ ...photo, image: { url: "https://other.invalid/demo.jpg" } }] },
])("rechaza datos no publicables (%j)", async (invalid) => {
  vi.stubGlobal("fetch", async () => Response.json({ docs: [{ ...story, ...invalid }] }));
  await expect(fetchLandingStories(origin)).rejects.toThrow();
});

it("mantiene Galicia, Pirineos, Algarve y Picos en el orden editorial", async () => {
  const slugs = ["costa-da-morte", "pirineos-aragoneses", "algarve-atlantico", "picos-de-europa"];
  const docs = slugs.map(slug => ({ ...story, slug })).reverse();
  vi.stubGlobal("fetch", async () => Response.json({ docs }));
  const slides = await fetchLandingStories(origin);
  expect(slides.map(slide => slide.slug)).toEqual(slugs);
});
