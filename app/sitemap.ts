import type { MetadataRoute } from "next";
import { getStories } from "@/lib/stories";

const base = "https://www.libertyenruta.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/historias`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/contacto`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${base}/aviso-legal`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/privacidad`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/cookies`, changeFrequency: "yearly", priority: 0.3 },
  ];
  try {
    const stories = await getStories();
    for (const story of stories) {
      routes.push({
        url: `${base}/historias/${story.slug}`,
        lastModified: story.publishedAt,
        changeFrequency: "monthly",
        priority: 0.8,
      });
    }
  } catch {
    // A catalogue read failure must not take the whole sitemap down.
    console.error("No se pudieron leer las historias para el sitemap.");
  }
  return routes;
}
