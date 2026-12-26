import type { CSSProperties } from "react";
import StoryCardCarousel from "@/components/StoryCardCarousel";
import { typography } from "@/components/typography";
import Photo from "@/components/Photo";
import type { LandingStory } from "@/lib/landing-stories";

export default function ThumbnailStrip({ stories }: { stories: LandingStory[] }) {
  return (
    <StoryCardCarousel>
      {stories.map((story, i) => (
        <a
          tabIndex={0}
          key={story.slug}
          href={`/historias/${story.slug}`}
          data-story-link={i}
          data-reveal="fade"
          style={{ "--reveal-delay": `${Math.min(i, 5) * 70}ms` } as CSSProperties}
          className="group snap-start focus-visible:-outline-offset-4 min-w-0 [overflow-wrap:anywhere] h-full text-left rounded-lg p-gutter-sm flex items-center gap-gutter-md bg-surface-container-lowest hover:bg-surface-container transition-colors duration-state-change ease-state-change border hover:border-primary border-outline-variant"
        >
          <span className="relative w-16 h-12 rounded overflow-hidden shrink-0">
            <Photo
              src={story.image}
              alt=""
              fill
              sizes="64px"
              loading="lazy"
              className="object-contain bg-surface-container"
              unoptimized={story.image.startsWith("https://lh3.googleusercontent.com/")}
            />
          </span>
          <span className="flex flex-col min-w-0">
            <span className="font-mono text-mono-sm text-on-surface-variant" {...typography("mono-sm")}>
              {String(i + 1).padStart(2, "0")} · {story.region || story.dateLabel}
            </span>
            <span className="font-body text-label-lg text-on-surface" {...typography("label-lg")}>
              {story.title}
            </span>
          </span>
        </a>
      ))}
    </StoryCardCarousel>
  );
}
