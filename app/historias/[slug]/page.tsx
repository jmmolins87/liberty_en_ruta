import { notFound } from "next/navigation";
import { cache } from "react";
import StoryGallery from "@/components/StoryGallery";
import { getStories } from "@/lib/stories";

const storiesForRequest = cache(getStories);

async function findStory(params: PageProps<"/historias/[slug]">["params"]) {
  const [{ slug }, stories] = await Promise.all([params, storiesForRequest()]);
  const story = stories.find((item) => item.slug === slug);
  if (!story) notFound();
  return { stories, story };
}

export async function generateMetadata({ params }: PageProps<"/historias/[slug]">) {
  const { story } = await findStory(params);
  const title = `${story.title} — Liberty en ruta`;
  const description = story.summary.length > 160
    ? story.summary.slice(0, 157).trimEnd() + "…"
    : story.summary;
  const cover = story.photos[0];
  const images = cover ? [{ url: cover.url, alt: cover.alt }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: `/historias/${story.slug}` },
    openGraph: {
      type: "article" as const,
      locale: "es_ES",
      siteName: "Liberty en ruta",
      title,
      description,
      url: `/historias/${story.slug}`,
      publishedTime: story.publishedAt,
      images,
    },
    twitter: { card: "summary_large_image" as const, title, description, images },
  };
}

export default async function StoryPage({ params }: PageProps<"/historias/[slug]">) {
  const { stories } = await findStory(params);
  return <StoryGallery stories={stories} />;
}
