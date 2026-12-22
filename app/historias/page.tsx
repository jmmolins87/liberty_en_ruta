import StoryGallery from "@/components/StoryGallery";
import { getStories } from "@/lib/stories";

export const metadata = { title: "Historias en el camino — Liberty en ruta" };

export default async function Stories() {
  const stories = await getStories();
  return stories.length ? (
    <StoryGallery stories={stories} />
  ) : (
    <h1 className="font-headline text-headline-lg">Aún no hay historias publicadas</h1>
  );
}
