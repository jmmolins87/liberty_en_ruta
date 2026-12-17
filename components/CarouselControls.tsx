"use client";

export default function CarouselControls({ total }: { total: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-outline-variant">
      <div role="group" aria-label="Indicadores de historia" className="flex items-center gap-gutter-sm">
        {Array.from({ length: total }, (_, i) => (
          <button
            type="button"
            key={i}
            data-dot={i}
            aria-label={`Historia ${i + 1}`}
            aria-current={i === 0 ? "true" : "false"}
            className={`relative h-2 rounded-full hover:bg-primary before:absolute before:-inset-y-2 before:-inset-x-1 transition-colors duration-state-change ease-state-change ${
              i === 0
                ? "w-8 bg-primary"
                : "w-2 bg-outline-variant"
            }`}
          />
        ))}
      </div>

      <div className="flex items-center gap-gutter-sm">
        <button
          type="button"
          id="prev-slide"
          aria-label="Historia anterior"
          data-component-id="button-icon"
          data-component-type="button"
          data-component-variant="icon"
          className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-container-low text-primary border border-outline-variant hover:bg-surface-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change ease-state-change"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true" data-icon="arrow_back">&#xe5c4;</span>
        </button>
        <button
          type="button"
          id="next-slide"
          aria-label="Siguiente historia"
          data-component-id="button-icon"
          data-component-type="button"
          data-component-variant="icon"
          className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-primary text-on-primary hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change ease-state-change"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true" data-icon="arrow_forward">&#xe5c8;</span>
        </button>
      </div>
    </div>
  );
}
