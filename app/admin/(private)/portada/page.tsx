import Image from "next/image";
import { getHeroImage } from "@/lib/hero";
import { getStories } from "@/lib/stories";

// Panel pages read the session/stories at request time: never prerender.
export const instant = false;

export const metadata = { title: "Foto de portada — Liberty en ruta" };

export default async function PortadaPage({ searchParams }: { searchParams: Promise<{ guardado?: string }> }) {
  const [hero, stories, params] = await Promise.all([
    getHeroImage(), getStories().catch(() => []), searchParams,
  ]);
  const photos = [...new Map(
    stories.flatMap(story => story.photos.map(photo => ({ ...photo, story: story.title })))
      .map(photo => [photo.url, photo]),
  ).values()];
  return (
    <>
      <h1 className="font-headline text-headline-lg mb-gutter-md">Foto de portada</h1>
      <p className="text-body-md text-on-surface-variant mb-gutter-lg max-w-prose">
        Es la imagen principal del inicio, independiente de la primera historia.
        Se muestra siempre completa, sin recorte, con sus metadatos automáticos.
      </p>
      {params.guardado && <p role="status" className="mb-gutter-md rounded-lg bg-secondary-container px-4 py-3 text-on-secondary-container">Foto de portada guardada.</p>}
      <figure className="mb-gutter-xl rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md">
        <Image src={hero.url} alt={hero.alt} width={hero.width} height={hero.height} unoptimized
          className="mx-auto w-auto max-w-full h-auto max-h-[60svh] object-contain rounded-lg" />
        <figcaption className="mt-gutter-sm text-label-lg">
          {hero.caption || hero.alt}
          <span className="block font-mono text-mono-sm text-on-surface-variant">
            {hero.width} × {hero.height} px{hero.metadata ? ` · ${hero.metadata.format.toUpperCase()} · ${Math.round(hero.metadata.sizeBytes / 1024)} KB` : ""}
          </span>
        </figcaption>
      </figure>

      <form method="post" encType="multipart/form-data" action="/api/admin/hero" className="grid gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md mb-gutter-xl">
        <h2 className="font-headline text-headline-md">Subir una foto nueva</h2>
        <label className="grid gap-2 text-label-lg">Foto
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="text-body-md" />
        </label>
        <label className="grid gap-2 text-label-lg">Descripción (texto alternativo)
          <input name="alt" maxLength={300} className="rounded-md border border-outline bg-surface px-3 py-3" placeholder="Describe la foto" />
        </label>
        <label className="grid gap-2 text-label-lg">Pie de foto (opcional)
          <input name="caption" maxLength={300} className="rounded-md border border-outline bg-surface px-3 py-3" />
        </label>
        <button type="submit" className="min-h-11 rounded-full bg-primary px-6 text-label-lg text-on-primary justify-self-start">Guardar como portada</button>
      </form>

      <form method="post" action="/api/admin/hero" className="grid gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md">
        <h2 className="font-headline text-headline-md">Elegir una foto ya publicada</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-md">
          {photos.map(photo => (
            <label key={photo.url} className="grid gap-2 cursor-pointer">
              <Image src={photo.url} alt={photo.alt} width={photo.width} height={photo.height} unoptimized
                className="mx-auto w-auto max-w-full h-auto max-h-32 object-contain rounded-lg" />
              <span className="flex items-start gap-2 text-label-sm">
                <input type="radio" name="selected" value={photo.url} className="mt-1" />
                <span>{photo.story} · {photo.width} × {photo.height}</span>
              </span>
            </label>
          ))}
        </div>
        <button type="submit" className="min-h-11 rounded-full bg-primary px-6 text-label-lg text-on-primary justify-self-start">Usar la foto elegida</button>
      </form>
    </>
  );
}
