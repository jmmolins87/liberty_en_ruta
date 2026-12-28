import Image from "next/image";
import { defaultHeroContent, getHeroImage } from "@/lib/hero";
import { getStories } from "@/lib/stories";
import { requirePanelRole } from "../session";
import { ToastOnMount } from "@/components/Toast";
import { isOptimizablePhotoUrl } from "@/lib/photo-image";

// Panel pages read the session/stories at request time: never prerender.
export const instant = false;

export const metadata = { title: "Contenido portada — Liberty en ruta" };

const input = "rounded-md border border-outline bg-surface px-3 py-3 text-base font-normal";
const button = "min-h-11 rounded-full bg-primary px-6 text-label-lg text-on-primary justify-self-start disabled:opacity-50";
const formClass = "grid gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md mb-gutter-xl";

export default async function PortadaPage({ searchParams }: { searchParams: Promise<{ guardado?: string; error?: string }> }) {
  const [hero, stories, params, role] = await Promise.all([
    getHeroImage(), getStories().catch(() => []), searchParams, requirePanelRole(),
  ]);
  const demo = role === "demo";
  const content = hero.content ?? defaultHeroContent;
  const photos = [...new Map(
    stories.flatMap(story => story.photos.map(photo => ({ ...photo, story: story.title })))
      .map(photo => [photo.url, photo]),
  ).values()];
  const place = [hero.metadata?.location, hero.metadata?.region].filter(Boolean).join(", ");
  return (
    <>
      <h1 className="font-headline text-headline-lg mb-gutter-md">Contenido portada</h1>
      <p className="text-body-md text-on-surface-variant mb-gutter-lg max-w-prose">
        Cambia la foto y el texto principal del inicio, independientes de la primera historia.
        La foto se muestra siempre completa, sin recorte, con sus metadatos automáticos
        (fecha, cámara y, si el archivo los trae, localización y coordenadas).
      </p>
      {demo && <p role="status" className="mb-gutter-md rounded-lg bg-secondary-container px-4 py-3 text-on-secondary-container">
        Modo demo: puedes ver el contenido de portada, pero los cambios no se guardan.
      </p>}
      {params.guardado && <ToastOnMount tone="success" message="Contenido de portada guardado." />}
      {params.error && <ToastOnMount tone="danger" message={params.error} />}
      {params.error && <p role="alert" className="mb-gutter-md rounded-lg bg-error-container px-4 py-3 text-on-error-container">{params.error}</p>}
      {params.guardado && <p role="status" className="mb-gutter-md rounded-lg bg-secondary-container px-4 py-3 text-on-secondary-container">Contenido de portada guardado.</p>}
      <figure className="mb-gutter-xl rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md">
        <Image src={hero.url} alt={hero.alt} width={hero.width} height={hero.height} unoptimized={!isOptimizablePhotoUrl(hero.url)} sizes="(max-width: 1024px) 100vw, 60vw"
          className="mx-auto w-auto max-w-full h-auto max-h-[60svh] object-contain rounded-lg" />
        <figcaption className="mt-gutter-sm text-label-lg">
          {hero.caption || hero.alt}
          <span className="block font-mono text-mono-sm text-on-surface-variant">
            {hero.width} × {hero.height} px{hero.metadata ? ` · ${hero.metadata.format.toUpperCase()} · ${Math.round(hero.metadata.sizeBytes / 1024)} KB` : ""}
            {place ? ` · ${place}` : ""}
            {hero.coordinates && !(hero.coordinates.latitude === 0 && hero.coordinates.longitude === 0)
              ? ` · ${hero.coordinates.latitude}, ${hero.coordinates.longitude}` : ""}
          </span>
        </figcaption>
      </figure>

      <form method="post" encType="multipart/form-data" action="/api/admin/hero" className={formClass}>
        <input type="hidden" name="action" value="text" />
        <h2 className="font-headline text-headline-md">Texto de portada</h2>
        <label className="grid gap-2 text-label-lg">Título
          <input name="title" required maxLength={160} defaultValue={content.title} className={input} />
        </label>
        <label className="grid gap-2 text-label-lg">Texto principal
          <textarea name="intro" required maxLength={1000} rows={4} defaultValue={content.intro} className={input} />
        </label>
        <label className="grid gap-2 text-label-lg">Texto secundario (opcional)
          <textarea name="secondary" maxLength={1000} rows={3} defaultValue={content.secondary} className={input} />
        </label>
        <label className="grid gap-2 text-label-lg">Pie de foto (opcional)
          <input name="caption" maxLength={300} defaultValue={hero.caption ?? ""} className={input} />
        </label>
        <label className="grid gap-2 text-label-lg">Descripción de la foto (texto alternativo)
          <input name="alt" maxLength={300} defaultValue={hero.alt} className={input} />
        </label>
        <button type="submit" disabled={demo} className={button}>Guardar texto de portada</button>
      </form>

      <form method="post" encType="multipart/form-data" action="/api/admin/hero" className={formClass}>
        <h2 className="font-headline text-headline-md">Subir una foto nueva</h2>
        <p className="text-body-md text-on-surface-variant">
          Al entrar en la parte privada se te preguntará si quieres sincronizarla con Instagram;
          no se publica nada sin tu confirmación.
        </p>
        <label className="grid gap-2 text-label-lg">Foto
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="text-body-md" />
        </label>
        <label className="grid gap-2 text-label-lg">Descripción (texto alternativo)
          <input name="alt" maxLength={300} className={input} placeholder="Describe la foto" />
        </label>
        <label className="grid gap-2 text-label-lg">Pie de foto (opcional)
          <input name="caption" maxLength={300} className={input} />
        </label>
        <button type="submit" disabled={demo} className={button}>Guardar como portada</button>
      </form>

      <form method="post" encType="multipart/form-data" action="/api/admin/hero" className={formClass}>
        <h2 className="font-headline text-headline-md">Elegir una foto ya publicada</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-md">
          {photos.map(photo => (
            <label key={photo.url} className="grid gap-2 cursor-pointer">
              <Image src={photo.url} alt={photo.alt} width={photo.width} height={photo.height} unoptimized={!isOptimizablePhotoUrl(photo.url)} sizes="(max-width: 640px) 50vw, 256px"
                className="mx-auto w-auto max-w-full h-auto max-h-32 object-contain rounded-lg" />
              <span className="flex items-start gap-2 text-label-sm">
                <input type="radio" name="selected" value={photo.url} className="mt-1" />
                <span>{photo.story} · {photo.width} × {photo.height}</span>
              </span>
            </label>
          ))}
        </div>
        <label className="grid gap-2 text-label-lg">Descripción (opcional; si la dejas vacía se usa la de la historia)
          <input name="alt" maxLength={300} className={input} />
        </label>
        <label className="grid gap-2 text-label-lg">Pie de foto (opcional)
          <input name="caption" maxLength={300} className={input} />
        </label>
        <button type="submit" disabled={demo} className={button}>Usar la foto elegida</button>
      </form>
    </>
  );
}
