import Link from "next/link";
import Image from "next/image";
import DeleteStory from "@/components/DeleteStory";
import EditStory from "@/components/EditStory";
import { ToastOnMount } from "@/components/Toast";
import { storyDate } from "@/content/instagram";
import { getStories, storyVersion } from "@/lib/stories";
import { isOptimizablePhotoUrl } from "@/lib/photo-image";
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
  const instagramLink = typeof params.instagram === "string" &&
    /^https:\/\/(?:www\.)?instagram\.com\/(?:liberty_en_ruta\/?|p\/[\w-]+\/?)$/.test(params.instagram)
    ? params.instagram : null;
  return (
    <section className="mt-6 grid gap-4">
      <h1 className="font-headline text-headline-lg">Editar historias</h1>
      {demo && (
        <p className="text-body-md text-on-surface-variant">
          En la demo estas son las historias ya publicadas; puedes abrir el editor para probarlo, pero los cambios no se guardan.
        </p>
      )}
      {params.editar && <p role="alert" className="text-error">No se ha encontrado esa historia.</p>}
      {saved && <ToastOnMount tone="success" message={"Cambios guardados en «" + saved.title + "»."} />}
      {saved && <p role="status" className="rounded-lg bg-secondary-container p-4 text-on-secondary-container">
        Cambios guardados en «{saved.title}». <a tabIndex={0} className="underline" href={"/historias/" + saved.slug}>Ver historia</a>
      </p>}
      {params.borrada && <ToastOnMount tone="success" message={"Historia «" + params.borrada + "» borrada de la web."} />}
      {params.borrada && params.fotos && <ToastOnMount tone="warning"
        message={"No se pudieron retirar " + params.fotos + " foto(s) del almacenamiento; la historia ya no se muestra en la web."} />}
      {params.borrada && instagramLink && <ToastOnMount tone="warning"
        message="En Instagram no se ha borrado nada automáticamente: bórrala a mano en la app si sigues queriendo hacerlo." />}
      {params.borrada && <div role="status" className="rounded-lg bg-secondary-container p-4 text-on-secondary-container">
        <p>Historia «{params.borrada}» borrada de la web.</p>
        {params.fotos && <p>No se pudieron retirar {params.fotos} foto(s) del almacenamiento; la historia ya no se muestra en la web.</p>}
        {instagramLink && <p>
          En Instagram no se ha borrado nada automáticamente:{" "}
          <a tabIndex={0} className="underline" href={instagramLink} target="_blank" rel="noopener noreferrer">
            ábrela en Instagram
          </a>{" "}y bórrala a mano en la app si sigues queriendo hacerlo.
        </p>}
      </div>}
      {!stories.length && <p>Aún no hay historias publicadas.</p>}
      {stories.map(story => (
        <article key={story.slug}
          className="flex items-center gap-4 rounded-xl bg-surface-container-lowest border border-outline-variant p-4">
          <Image unoptimized={!isOptimizablePhotoUrl(story.photos[0].url)} src={story.photos[0].url} width={80} height={80} sizes="80px" alt="" className="size-16 sm:size-20 shrink-0 rounded-lg object-contain bg-surface-container" />
          <div className="flex-1 min-w-0 [overflow-wrap:anywhere]">
            <h2 className="font-headline text-title-lg text-primary">{story.title}</h2>
            <p className="mt-1 text-body-md text-on-surface-variant">
              {storyDate(story)} · {story.photos.length} {story.photos.length === 1 ? "foto" : "fotos"}
              {story.photos.length > maxPhotos && ` · supera el máximo actual de ${maxPhotos}; habrá que quitar fotos para guardar cambios`}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end">
            <Link tabIndex={0} href={"/admin/historias?editar=" + story.slug} prefetch={false}
              aria-label={"Editar historia " + story.title}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 px-2 text-label-lg text-primary underline">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 sm:hidden" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
              <span className="hidden sm:inline">Editar</span>
            </Link>
            <DeleteStory slug={story.slug} title={story.title} version={storyVersion(story)}
              source={story.source} demo={demo} />
          </div>
        </article>
      ))}
    </section>
  );
}
