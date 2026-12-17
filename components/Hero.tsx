import { typography } from "@/components/typography";
import type { LandingStory } from "@/lib/landing-stories";
import FeaturedSnapshot from "@/components/FeaturedSnapshot";

export default function Hero({ stories }: { stories: LandingStory[] }) {
  const featured = stories[0];
  const photoCount = stories.reduce((count, story) => count + story.photoCount, 0);
  return (
    <section className="max-w-[1200px] mx-auto px-gutter-md md:px-page-margin pt-section pb-section">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">

        {/* Descriptive Copy */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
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
              Cada imagen del carrusel abre un capítulo completo de nuestro cuaderno de viaje: al pulsar en cualquiera de ellas accederás a la galería con todas las fotografías y paradas de esa historia.
            </p>
          </div>

          {featured && (
            <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
              <a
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

              <div className="flex flex-wrap items-center gap-x-gutter-md gap-y-gutter-xs px-gutter-md py-gutter-sm rounded-xl md:rounded-full bg-surface-container-low border border-outline-variant min-w-0">
                <div className="flex items-center gap-gutter-xs">
                  <span className="font-mono text-mono-sm text-primary tabular-nums" {...typography("mono-sm")}>
                    {stories.length}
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
                    {photoCount}
                  </span>
                  <span className="font-body text-label-sm text-on-surface-variant" {...typography("label-sm")}>
                    fotografías
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Featured Snapshot */}
        <div className="lg:col-span-5">
          {featured && <FeaturedSnapshot story={featured} />}
        </div>

      </div>
    </section>
  );
}
