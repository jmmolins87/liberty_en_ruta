import type { GeoPoint, Story } from "@/lib/stories";
import type { LandingStory } from "@/lib/landing-stories";


const publicationDate = new Intl.DateTimeFormat("es-ES", {
  day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid",
});

export function formatDate(date: string) {
  return publicationDate.format(new Date(date));
}

export function storyDate({ startDate, endDate, publishedAt }: Pick<Story, "startDate" | "endDate" | "publishedAt">) {
  if (startDate && endDate && startDate !== endDate) {
    return publicationDate.formatRange(new Date(startDate), new Date(endDate));
  }
  return formatDate(startDate || publishedAt);
}

export function formatCoordinates(point: GeoPoint | null) {
  if (!point) return undefined;
  const { latitude, longitude } = point;
  return `${Math.abs(latitude).toFixed(4)}° ${latitude < 0 ? "S" : "N"} · ${Math.abs(longitude).toFixed(4)}° ${longitude < 0 ? "O" : "E"}`;
}

export function storyCovers(publications: Story[]): LandingStory[] {
  return publications.filter((post) => post.photos.length > 0).map((post) => ({
    slug: post.slug,
    title: post.title,
    description: post.summary.length > 240 ? post.summary.slice(0, 237).trimEnd() + "…" : post.summary,
    region: post.location ?? post.region ?? "",
    publishedAt: post.publishedAt,
    startDate: post.startDate, endDate: post.endDate,
    dateLabel: storyDate(post),
    coordinates: formatCoordinates(post.coordinates),
    image: post.photos[0].url,
    alt: post.photos[0].alt,
    imageWidth: post.photos[0].width,
    imageHeight: post.photos[0].height,
    photoCount: post.photos.length,
  }));
}
