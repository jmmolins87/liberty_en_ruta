import stories from "@/content/instagram-stories.json";
import type { LandingStory } from "@/lib/landing-stories";

type Story = (typeof stories)[number];

const publicationDate = new Intl.DateTimeFormat("es-ES", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});

export function formatDate(date: string) {
  return publicationDate.format(new Date(date));
}

export function formatCoordinates(point: Story["coordinates"]) {
  if (!point) return undefined;
  const { latitude, longitude } = point;
  return `${Math.abs(latitude).toFixed(4)}° ${latitude < 0 ? "S" : "N"} · ${Math.abs(longitude).toFixed(4)}° ${longitude < 0 ? "O" : "E"}`;
}

export const publications = [...stories].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

export function latestPublications(): LandingStory[] {
  return publications.slice(0, 4).map((post) => ({
    slug: post.slug,
    title: post.title,
    description: post.summary,
    region: post.location ?? post.region ?? "",
    publishedAt: post.publishedAt,
    dateLabel: formatDate(post.publishedAt),
    coordinates: formatCoordinates(post.coordinates),
    image: post.photos[0].url,
    alt: post.photos[0].alt,
    photoCount: post.photos.length,
  }));
}
