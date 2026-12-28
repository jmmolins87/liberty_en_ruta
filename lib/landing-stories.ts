import { z } from "zod";

export type LandingStory = {
  slug: string;
  region: string;
  title: string;
  description: string;
  distance?: string;
  publishedAt?: string;
  startDate?: string;
  endDate?: string;
  dateLabel?: string;
  image: string;
  alt: string;
  imageWidth?: number;
  imageHeight?: number;
  photoCount: number;
  coordinates?: string;
};

const text = z.string().trim().min(1);
const cover = z.object({
  title: text,
  caption: text.optional(),
  coords: text.optional(),
  image: z.object({
    url: z.url().refine((value) => {
      const url = new URL(value);
      return url.protocol === "https:" && !url.port && !url.username && !url.password &&
        (url.hostname === "lh3.googleusercontent.com" ||
         /^[a-z0-9-]+(?:\.public\.blob)?\.vercel-storage\.com$/.test(url.hostname) ||
         (/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) &&
          url.pathname.startsWith("/storage/v1/object/public/")));
    }),
  }),
});

const story = z.object({
  status: z.literal("published"),
  slug: text.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: text,
  summary: text,
  region: text,
  km: text,
  days: text,
  photos: z.tuple([cover]).rest(z.unknown()),
});

export async function fetchLandingStories(origin: string): Promise<LandingStory[]> {
  const url = new URL("/api/stories", origin);
  url.search = new URLSearchParams({
    "where[status][equals]": "published",
    depth: "1",
    limit: "4",
    sort: "-date",
  }).toString();
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Payload HTTP ${response.status}`);

  const { docs } = z.object({ docs: z.array(story).max(4) }).parse(await response.json());
  // The cover and direct navigation follow the editorial order, independent of trip dates.
  const order = ["costa-da-morte", "pirineos-aragoneses", "algarve-atlantico", "picos-de-europa"];
  const rank = (slug: string) => order.includes(slug) ? order.indexOf(slug) : order.length;
  docs.sort((a, b) => rank(a.slug) - rank(b.slug));
  return docs.map(({ slug, title, summary, region, km, days, photos }) => {
    const photo = photos[0];
    return {
      slug, title, region,
      description: summary,
      distance: `${km} · ${days}`,
      image: photo.image.url,
      alt: [photo.title, photo.caption].filter(Boolean).join(" — "),
      photoCount: photos.length,
      coordinates: photo.coords,
    };
  });
}
