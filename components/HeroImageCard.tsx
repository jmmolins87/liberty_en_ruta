import Photo from "@/components/Photo";
import { isOptimizablePhotoUrl } from "@/lib/photo-image";
import type { HeroImage } from "@/lib/hero";

export default function HeroImageCard({ hero }: { hero: HeroImage }) {
  return (
    <figure data-parallax className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col items-center gap-gutter-md">
      <Photo
        src={hero.url}
        alt={hero.alt}
        width={hero.width}
        height={hero.height}
        sizes="(max-width: 1024px) 100vw, 40vw"
        preload
        fetchPriority="high"
        unoptimized={!isOptimizablePhotoUrl(hero.url)}
        className="mx-auto w-auto max-w-full h-auto max-h-[55svh] lg:max-h-[calc(100svh-17rem)] object-contain rounded-lg" style={{ aspectRatio: `${hero.width} / ${hero.height}` }}
      />
      {(hero.caption || hero.metadata) && (
        <figcaption className="px-gutter-xs flex flex-wrap items-center justify-between gap-gutter-md">
          <span className="font-body text-label-lg text-on-surface">{hero.caption || hero.alt}</span>
          {hero.metadata && (
            <span className="font-mono text-mono-sm text-on-surface-variant">
              {hero.width} × {hero.height} px · {hero.metadata.format.toUpperCase()}
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}
