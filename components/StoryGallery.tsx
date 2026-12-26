"use client";

import Photo from "@/components/Photo";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import StoryMap, { mapPoints } from "@/components/StoryMap";
import Lightbox from "@/components/Lightbox";
import { formatCoordinates, storyDate } from "@/content/instagram";
import type { Story } from "@/lib/stories";
import styles from "@/components/StoryGallery.module.css";

export default function StoryGallery({ stories }: { stories: Story[] }) {
  const pathname = usePathname();
  const index = Math.max(0, stories.findIndex((story) => pathname === `/historias/${story.slug}`));
  const story = stories[index];
  const tabs = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!story) return;
    const list = tabs.current;
    const active = list?.children[index] as HTMLElement | undefined;
    if (!active || !list) return;
    list.scrollTo({ left: active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2 });
    document.title = `${story.title} — Liberty en ruta`;
  }, [index, story]);

  if (!story) {
    return (
      <div className="py-section text-center">
        <h1 className="font-headline text-headline-lg">Aún no hay historias publicadas</h1>
        <p className="mx-auto mt-3 max-w-prose text-body-lg text-on-surface-variant">
          Estamos preparando la primera parada. Vuelve pronto para leerla.
        </p>
        <Link tabIndex={0} href="/" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-primary px-gutter-lg text-label-lg text-on-primary">
          Volver al inicio
        </Link>
      </div>
    );
  }

  function select(next: number, focus = false) {
    const target = (next + stories.length) % stories.length;
    const href = `/historias/${stories[target].slug}`;
    if (href !== window.location.pathname) window.history.pushState(null, "", href);
    if (focus) (tabs.current?.children[target] as HTMLButtonElement)?.focus({ preventScroll: true });
  }

  return (
    <>
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        Historia {index + 1} de {stories.length}: {story.title}
      </p>
      <div data-reveal="fade" className="flex flex-wrap items-center justify-between gap-gutter-sm lg:gap-gutter-xl mb-gutter-md md:mb-gutter-xl">
        <Link tabIndex={0} href="/" className="inline-flex items-center gap-gutter-sm px-gutter-lg min-h-11 rounded-full border border-outline-variant bg-surface-container-lowest text-label-lg text-primary hover:border-primary transition-colors duration-state-change">
          <span aria-hidden="true" className="material-symbols-outlined text-title-md">&#xe5c4;</span>
          Volver al inicio
        </Link>
        <span className="lg:hidden font-mono text-mono-sm text-primary">Historia {index + 1} de {stories.length}</span>
        <div className="flex w-full lg:flex-1 items-center gap-gutter-sm min-w-0">
          {stories.length > 1 && <button tabIndex={0} type="button" aria-label="Historia anterior" className={styles.arrow} onClick={() => select(index - 1)}>
            <span aria-hidden="true" className="material-symbols-outlined">&#xe5c4;</span>
          </button>}
          <div
            role="tablist"
            aria-label="Seleccionar historia"
            className="relative flex-1 flex gap-gutter-sm overflow-x-auto p-1 [scrollbar-width:none] motion-safe:scroll-smooth"
            ref={tabs}
            onKeyDown={(event) => {
              const targets: Record<string, number> = {
                ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: stories.length - 1,
              };
              if (Object.hasOwn(targets, event.key)) {
                event.preventDefault();
                select(targets[event.key], true);
              }
            }}
          >
            {stories.map((item, i) => (
              <button
                type="button"
                role="tab"
                key={item.slug}
                id={`tab-${item.slug}`}
                aria-selected={i === index}
                aria-controls="story-panel"
                tabIndex={i === index ? 0 : -1}
                onClick={() => select(i)}
                className="rounded-full shrink-0 min-h-11 max-w-full truncate px-gutter-md border border-outline-variant bg-surface-container-lowest text-label-sm text-on-surface-variant hover:border-primary cursor-pointer transition-colors duration-state-change aria-selected:bg-primary aria-selected:text-on-primary aria-selected:border-primary"
              >
                {item.location || item.title}
              </button>
            ))}
          </div>
          {stories.length > 1 && <button tabIndex={0} type="button" aria-label="Siguiente historia" className={styles.arrow} onClick={() => select(index + 1)}>
            <span aria-hidden="true" className="material-symbols-outlined">&#xe5c8;</span>
          </button>}
        </div>
      </div>
      <div key={story.slug} id="story-panel" role="tabpanel" aria-labelledby={`tab-${story.slug}`} tabIndex={0} className={styles.panel}>
        <StoryHeader story={story} />
        <Album story={story} />
      </div>
    </>
  );
}

function StoryHeader({ story }: { story: Story }) {
  const { coordinates, location, region, publishedAt } = story;
  const points = mapPoints(story);
  const point = formatCoordinates(coordinates)?.split(" · ");
  const place = [location, region].filter(Boolean).join(" · ");

  const dateClass = place ? "w-full sm:w-auto" : "";
  return (
    <header className="grid gap-gutter-md md:gap-gutter-lg lg:grid-cols-12 items-end mb-gutter-lg md:mb-gutter-xl">
      <div data-reveal="left" className="flex flex-col gap-gutter-sm md:gap-gutter-md lg:col-span-8 [overflow-wrap:anywhere]">
        <p className="flex flex-wrap gap-gutter-sm items-center uppercase font-mono text-mono-sm text-primary">
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">&#xe87a;</span>
          {place && <span>{place}<span className="hidden sm:inline"> ·</span></span>}
          {story.startDate !== story.endDate
            ? <span className={dateClass}>{storyDate(story)}</span>
            : <time className={dateClass} dateTime={story.startDate || publishedAt}>{storyDate(story)}</time>}
        </p>
        <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-balance">{story.title}</h1>
        {story.summary && <p className="text-body-lg text-on-surface-variant max-w-prose text-pretty whitespace-pre-line">{story.summary}</p>}
      </div>
      <div data-reveal="right" style={{ "--reveal-delay": "100ms" } as CSSProperties} className="lg:col-span-4 bg-surface-container-low rounded-lg p-gutter-md border border-outline-variant">
        <dl className="flex flex-wrap gap-gutter-sm justify-between text-label-sm text-on-surface-variant">
          {point?.map((value, i) => (
            <div key={i}>
              <dt>{i ? "Longitud" : "Latitud"}</dt>
              <dd className="mt-gutter-xs font-mono text-label-lg sm:text-title-md tabular-nums text-primary">{value}</dd>
            </div>
          ))}
          <div>
            <dt>Fecha</dt>
            <dd className="mt-gutter-xs font-mono text-label-lg tabular-nums text-primary">{storyDate(story)}</dd>
          </div>
          <div>
            <dt>Origen</dt>
            <dd className="mt-gutter-xs text-label-lg text-primary">{story.source ? "Instagram" : "Liberty en ruta"}</dd>
          </div>
          {!place && (
            <div>
              <dt>Localización</dt>
              <dd className="mt-gutter-xs text-label-lg text-on-surface-variant">Sin localización en la publicación</dd>
            </div>
          )}
          {!point && (
            <div>
              <dt>Coordenadas</dt>
              <dd className="mt-gutter-xs text-label-lg text-on-surface-variant">Sin coordenadas en la publicación</dd>
            </div>
          )}
          <div>
            <dt>Imágenes</dt>
            <dd className="mt-gutter-xs font-mono text-label-lg sm:text-title-md tabular-nums text-primary">
              {story.photos.length} {story.photos.length === 1 ? "foto" : "fotos"}
            </dd>
          </div>
        </dl>
        {(points.length > 0 || story.source) && (
          <div className="flex flex-wrap justify-between gap-gutter-sm mt-gutter-md pt-gutter-sm border-t border-outline-variant text-label-sm text-primary">
            {points.length > 0 && <StoryMap points={points} place={place || story.title} />}
            {story.source && (
              <a tabIndex={0} className="inline-flex min-h-11 items-center hover:underline" href={story.source} target="_blank" rel="noopener noreferrer">
                Ver publicación en Instagram <span aria-hidden="true">↗</span><span className="sr-only"> (abre en otra pestaña)</span>
              </a>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

function Album({ story }: { story: Story }) {
  const [selected, setSelected] = useState<number | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <section aria-label="Todas las imágenes de la historia">
      <div data-reveal className="flex flex-wrap items-center justify-between gap-x-gutter-md gap-y-gutter-xs mb-gutter-lg">
        <h2 className="font-headline text-headline-md">Álbum completo de la ruta</h2>
        <p className="hidden sm:block text-body-md text-on-surface-variant">Pulsa cualquier imagen para ampliarla</p>
      </div>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
        {story.photos.map((photo, index) => (
          <button
            tabIndex={0}
            key={`${photo.sha256}-${index}`}
            type="button"
            aria-haspopup="dialog"
            aria-labelledby={`caption-${index}`}
            data-reveal
            style={{ "--reveal-delay": `${(index % 3) * 80}ms` } as CSSProperties}
            onClick={(event) => {
              trigger.current = event.currentTarget;
              setSelected(index);
            }}
            className="group flex flex-col text-left bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden hover:border-primary transition-colors duration-state-change"
          >
            <span className="relative block w-full overflow-hidden bg-surface-container">
              <Photo
                src={photo.url} alt={photo.alt} width={photo.width} height={photo.height}
                sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 380px"
                loading={index === 0 ? "eager" : "lazy"}
                className="mx-auto w-auto max-w-full h-auto max-h-72 object-contain"
              />
            </span>
            <span id={`caption-${index}`} className="w-full flex flex-col p-gutter-lg gap-gutter-sm">
              <span className="sr-only">Ampliar foto {index + 1} de {story.photos.length}. </span>
              <span className="flex flex-wrap justify-between gap-gutter-sm font-mono text-mono-sm text-primary">
                <span>Parada {String(index + 1).padStart(2, "0")}</span>
                {(photo.point || story.coordinates) && <span className="text-on-surface-variant">{formatCoordinates(photo.point ?? story.coordinates)}</span>}
              </span>
              <span className="font-headline text-headline-md text-pretty [overflow-wrap:anywhere]">{photo.alt}</span>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                {[`${photo.width} × ${photo.height} px`,
                  photo.metadata?.format?.toUpperCase(),
                  photo.metadata?.sizeBytes ? `${Math.round(photo.metadata.sizeBytes / 1024)} KB` : null,
                  [photo.metadata?.cameraMake, photo.metadata?.cameraModel].filter(Boolean).join(" ") || null,
                  photo.metadata?.capturedAt ? `Capturada el ${photo.metadata.capturedAt.slice(0, 10)}` : null,
                  photo.metadata && !photo.metadata.exifAvailable ? "Sin EXIF en el origen" : null,
                ].filter(Boolean).join(" · ")}
              </span>
            </span>
          </button>
        ))}
      </div>
      {selected !== null && (
        <Lightbox story={story} initialIndex={selected} onDismiss={() => {
          setSelected(null);
          trigger.current?.focus({ preventScroll: true });
        }} />
      )}
    </section>
  );
}
