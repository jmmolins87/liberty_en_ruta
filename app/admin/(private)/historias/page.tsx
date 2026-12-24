import Link from "next/link";
import Image from "next/image";
import EditStory from "@/components/EditStory";
import { storyDate } from "@/content/instagram";
import { getStories, storyVersion } from "@/lib/stories";
import { requirePanelRole } from "../session";

// Panel pages read the session/stories at request time: never prerender.
export const instant = false;

export const metadata = { title: "Editar historias — Liberty en ruta" };

// Keep in sync with maxPhotos in app/admin/prepare-photos.ts.
const maxPhotos = 20;

export default async function Stories({ searchParams }: PageProps<"/admin/historias">) {
  const demo = await requirePanelRole() === "demo";
  const params = await searchParams;
  const stories = await getStories().catch(() => null);
  if (!stories) return <p role="alert" className="mt-6">No se han podido cargar las historias. Inténtalo de nuevo.</p>;
  const selected = stories.find(story => story.slug === params.editar);
  const saved = stories.find(story => story.slug === params.guardada);
  if (selected) {
    const version = storyVersion(selected);
    return <EditStory key={version} story={selected} version={version} />;
  }
  return (
    <section className="mt-6 grid gap-4">
      <h1 className="font-headline text-headline-lg">Editar historias</h1>
      {demo && (
        <p className="text-body-md text-on-surface-variant">
          En la demo estas son las historias ya publicadas; puedes abrir el editor para probarlo, pero los cambios no se guardan.
        </p>
      )}
      {params.editar && <p role="alert" className="text-error">No se ha encontrado esa historia.</p>}
      {saved && <p role="status" className="rounded-lg bg-secondary-container p-4 text-on-secondary-container">
        Cambios guardados en «{saved.title}». <a tabIndex={0} className="underline" href={"/historias/" + saved.slug}>Ver historia</a>
      </p>}
      {!stories.length && <p>Aún no hay historias publicadas.</p>}
      {stories.map(story => (
        <Link tabIndex={0} key={story.slug} href={"/admin/historias?editar=" + story.slug} prefetch={false}
          className="flex items-center gap-4 rounded-xl bg-surface-container-lowest border border-outline-variant p-4 hover:border-primary">
          <Image unoptimized src={story.photos[0].url} width={80} height={80} alt="" className="size-16 sm:size-20 shrink-0 rounded-lg object-contain bg-surface-container" />
          <div className="flex-1 min-w-0 [overflow-wrap:anywhere]">
            <h2 className="font-headline text-title-lg text-primary">{story.title}</h2>
            <p className="mt-1 text-body-md text-on-surface-variant">
              {storyDate(story)} · {story.photos.length} {story.photos.length === 1 ? "foto" : "fotos"}
              {story.photos.length > maxPhotos && ` · supera el máximo actual de ${maxPhotos}; habrá que quitar fotos para guardar cambios`}
            </p>
          </div>
          <span className="text-label-lg text-primary underline">Editar</span>
        </Link>
      ))}
    </section>
  );
}
