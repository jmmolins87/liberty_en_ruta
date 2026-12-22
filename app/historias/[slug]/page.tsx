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
  return { title: `${story.title} — Liberty en ruta`, description: story.summary };
}

export default async function StoryPage({ params }: PageProps<"/historias/[slug]">) {
  const { stories } = await findStory(params);
  return <StoryGallery stories={stories} />;
}
