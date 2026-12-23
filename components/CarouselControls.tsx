"use client";

export default function CarouselControls({ total }: { total: number }) {
  return (
    <div
      role="group"
      aria-label="Indicadores de foto"
      className="flex flex-wrap justify-center items-center gap-1 pt-gutter-sm border-t border-outline-variant"
    >
      {Array.from({ length: total }, (_, i) => (
        <button
          tabIndex={0}
          type="button"
          key={i}
          data-dot={i}
          aria-label={`Foto ${i + 1}`}
          aria-current={i === 0 ? "true" : "false"}
          className="group relative grid size-8 shrink-0 cursor-pointer place-items-center rounded-full"
        >
          <span className="size-2 rounded-full bg-outline-variant group-hover:bg-primary group-aria-current:bg-primary" />
          <span className="absolute w-8 h-2 rounded-full bg-primary scale-x-25 opacity-0 group-aria-current:scale-x-100 group-aria-current:opacity-100 motion-safe:transition-[scale,opacity] duration-state-change ease-carousel-slide" />
        </button>
      ))}
    </div>
  );
}
