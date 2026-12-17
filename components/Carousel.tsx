"use client";

import { typography } from "@/components/typography";
import { useEffect, useRef, type ReactNode } from "react";
import Image from "next/image";
import type { LandingStory } from "@/lib/landing-stories";
import CarouselControls from "@/components/CarouselControls";
import { mountCarousel, storyCounter } from "@/components/carousel-navigation";

export default function Carousel({ stories, children }: { stories: LandingStory[]; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const total = stories.length;

  useEffect(() => {
    if (root.current && total) return mountCarousel(root.current);
  }, [stories, total]);

  return (
    <div ref={root} className="flex flex-col gap-gutter-xl">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-sm">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface" {...typography("headline-lg")}>
            Historias en el camino
          </h2>
          <p className="font-body text-body-md text-on-surface-variant max-w-prose" {...typography("body-md")}>
            Elige una ruta y pulsa en la fotografía para ver todas las paradas de esa historia.
          </p>
        </div>
        <span id="carousel-counter" aria-live="polite" aria-atomic="true" className="font-mono text-mono-sm text-primary tabular-nums shrink-0" {...typography("mono-sm")}>
          {storyCounter(0, total)}
        </span>
      </div>
      <section
        tabIndex={0}
        aria-label="Carrusel de historias de viaje"
        aria-roledescription="carousel"
        data-component-id="carousel-default"
        data-component-type="carousel"
        data-component-variant="default"
        className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-lg"
      >
        <div aria-live="polite" className="relative grid overflow-hidden rounded-lg p-1 -m-1">
          {stories.map((story, i) => (
            <div
              key={story.slug}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} de ${total}`}
              data-slide-index={i}
              hidden={i !== 0}
              className="col-start-1 row-start-1 min-w-0 transition-transform duration-carousel-slide ease-carousel-slide"
            >
              <a
                href={`/historias/${story.slug}`}
                className="group grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <div className="lg:col-span-7 relative aspect-[16/10] rounded-lg overflow-hidden bg-surface-container">
                  <Image
                    src={story.image}
                    alt={story.alt}
                    unoptimized={story.image.startsWith("https://lh3.googleusercontent.com/")}
                    className="w-full h-full object-cover motion-safe:group-hover:scale-[1.02] transition-transform duration-carousel-slide ease-carousel-slide"
                    loading="lazy"
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                  />
                  <div className="absolute top-gutter-md left-gutter-md inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-surface-container-lowest border border-outline-variant">
                    <span className="material-symbols-outlined text-label-lg text-primary" aria-hidden="true" data-icon="photo_library">&#xe413;</span>
                    <span className="font-mono text-mono-sm text-on-surface" {...typography("mono-sm")}>
                      {story.photoCount} fotos · Abrir historia
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-5 flex flex-col gap-gutter-md p-gutter-sm md:p-gutter-md">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <span className="px-gutter-sm py-gutter-xs rounded bg-secondary-container text-on-secondary-container font-mono text-mono-sm" {...typography("mono-sm")}>
                      {story.region}
                    </span>
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums" {...typography("mono-sm")}>
                      {story.publishedAt ? (
                        <time dateTime={story.publishedAt}>{story.dateLabel}</time>
                      ) : story.distance}
                    </span>
                  </div>
                  {story.coordinates && (
                    <span className="font-mono text-mono-sm text-secondary" {...typography("mono-sm")}>
                      {story.coordinates}
                    </span>
                  )}
                  <h3
                    className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface group-hover:text-primary transition-colors duration-state-change ease-state-change"
                    {...typography("headline-lg")}
                  >
                    {story.title}
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant text-pretty" {...typography("body-md")}>
                    {story.description}
                  </p>
                  <div className="pt-gutter-sm">
                    <span
                      data-component-id="button-primary"
                      data-component-type="button"
                      data-component-variant="primary"
                      className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-primary text-on-primary group-hover:bg-primary-container transition-colors duration-state-change ease-state-change"
                    >
                      <span className="font-body text-label-lg" {...typography("label-lg")}>
                        Ver historia completa
                      </span>
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true" data-icon="arrow_forward">&#xe5c8;</span>
                    </span>
                  </div>
                </div>
              </a>
            </div>
          ))}
        </div>
        <CarouselControls total={total} />
      </section>
      {children}
    </div>
  );
}
