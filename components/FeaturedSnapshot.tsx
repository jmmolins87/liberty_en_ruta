import { typography } from "@/components/typography";
import logo from "@/resources/stitch_visual_storytelling_landing_page/captura_de_pantalla_2026_12_17_a_las_20_dd1d0e.png/screen.png";
import type { LandingStory } from "@/lib/landing-stories";
import Image from "next/image";
import Photo from "@/components/Photo";

export default function FeaturedSnapshot({ story }: { story: LandingStory }) {
  return (
    <a tabIndex={0} href={`/historias/${story.slug}`} className="group [overflow-wrap:anywhere] bg-surface-container-lowest hover:border-primary rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-gutter-md">
      <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-surface-container-low">
        <Photo
          src={story.image}
          alt={story.alt}
          className="w-full h-full object-contain bg-surface-container motion-safe:transition-transform duration-carousel-slide "
          fill
          sizes="(max-width: 768px) 100vw, 50vw"
          preload
          fetchPriority="high"
          unoptimized={story.image.startsWith("https://lh3.googleusercontent.com/")}
        />
        <div className="absolute bottom-gutter-md left-gutter-md max-w-[calc(100%-2rem)] flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-surface-container-lowest border border-outline-variant">
          <Image
            src={logo}
            alt=""
            width={24}
            height={24}
            className="shrink-0 w-6 h-6 rounded-full object-contain bg-surface-container"
          />
          <span className="font-mono text-mono-sm text-on-surface" {...typography("mono-sm")}>
            Última salida · {story.region}
          </span>
        </div>
      </div>
      <div className="px-gutter-xs flex flex-wrap items-center justify-between gap-gutter-md">
        <span className="font-body text-label-lg text-on-surface" {...typography("label-lg")}>
          {story.title}
        </span>
        <span className="font-mono text-mono-sm text-secondary" {...typography("mono-sm")}>
          {story.coordinates}
        </span>
      </div>
    </a>
  );
}
