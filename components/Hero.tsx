import { typography } from "@/components/typography";
import type { CSSProperties, ReactNode } from "react";

export default function Hero({ stats, snapshot }: { stats: ReactNode; snapshot: ReactNode }) {
  return (
    <section className="max-w-[1200px] mx-auto px-gutter-md md:px-page-margin pt-section pb-section lg:min-h-[calc(100svh-4.5rem)] lg:py-8 lg:flex lg:items-center">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center w-full">

        {/* Descriptive Copy */}
        <div data-reveal="fade" className="lg:col-span-7 flex flex-col gap-gutter-lg">
          <div className="inline-flex items-center self-start gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-secondary-container text-on-secondary-container">
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true" data-icon="explore">&#xe87a;</span>
            <span className="font-mono text-mono-sm" {...typography("mono-sm")}>
              DIARIO DE AUTOCARAVANA
            </span>
          </div>

          <h1
            className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance"
            {...typography("display-lg")}
          >
            Viajar sin prisas, despertar frente al horizonte
          </h1>

          <div className="flex flex-col gap-gutter-md max-w-prose">
            <p
              className="font-body text-body-lg text-on-surface-variant text-pretty"
              {...typography("body-lg")}
            >
              En <strong className="text-on-surface font-semibold">Liberty en ruta</strong> recorremos carreteras secundarias, acantilados atlánticos y valles de montaña a bordo de nuestra autocaravana. No buscamos coleccionar destinos, sino vivir cada parada con calma y guardar su luz en fotografías.
            </p>
            <p
              className="font-body text-body-md text-on-surface-variant text-pretty"
              {...typography("body-md")}
            >
              Descubre nuestra última salida en fotos y pulsa en una de ellas para leer la historia completa. Más abajo encontrarás todas las paradas del viaje.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
            <a
              tabIndex={0}
              href="#carrusel-historias"
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-full bg-primary text-on-primary hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change ease-state-change"
              data-component-id="button-primary"
              data-component-type="button"
              data-component-variant="primary"
            >
              <span className="font-body text-label-lg" {...typography("label-lg")}>
                Explorar el carrusel
              </span>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true" data-icon="arrow_downward">&#xe5db;</span>
            </a>

            {stats}
          </div>
        </div>

        {/* Featured Snapshot */}
        <div data-reveal="zoom" style={{ "--reveal-delay": "120ms" } as CSSProperties} className="lg:col-span-5">
          {snapshot}
        </div>

      </div>
    </section>
  );
}

export function HeroStats({ total, photos }: { total: number; photos: number }) {
  return (
    <div role="group" aria-label="Totales del diario" className="flex flex-wrap items-center gap-x-gutter-md gap-y-gutter-xs px-gutter-md py-gutter-sm rounded-xl md:rounded-full bg-surface-container-low border border-outline-variant min-w-0">
      <div className="flex items-center gap-gutter-xs">
        <span className="font-mono text-mono-sm text-primary tabular-nums" {...typography("mono-sm")}>
          {total}
        </span>
        <span className="font-body text-label-sm text-on-surface-variant" {...typography("label-sm")}>
          historias
        </span>
      </div>
      <span className="text-outline-variant" aria-hidden="true">
        ·
      </span>
      <div className="flex items-center gap-gutter-xs">
        <span className="font-mono text-mono-sm text-primary tabular-nums" {...typography("mono-sm")}>
          {photos}
        </span>
        <span className="font-body text-label-sm text-on-surface-variant" {...typography("label-sm")}>
          fotografías
        </span>
      </div>
    </div>
  );
}
