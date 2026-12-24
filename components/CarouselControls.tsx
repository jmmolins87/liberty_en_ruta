"use client";

export default function CarouselControls({ total }: { total: number }) {
  return (
    <div
      role="group"
      aria-label="Indicadores de foto"
      className="flex flex-wrap justify-center items-center gap-1 pt-gutter-sm border-t border-outline-variant"
      onKeyDown={event => {
        // Symmetric keyboard support: arrows/Home/End move and activate.
        const keys: Record<string, number> = {
          ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1,
        };
        if (!Object.hasOwn(keys, event.key) && event.key !== "Home" && event.key !== "End") return;
        const dots = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-dot]"));
        const current = dots.indexOf(document.activeElement as HTMLButtonElement);
        if (current < 0) return;
        event.preventDefault();
        const next = event.key === "Home" ? 0
          : event.key === "End" ? dots.length - 1
          : (current + keys[event.key] + dots.length) % dots.length;
        dots[next].focus();
        dots[next].click();
      }}
    >
      <button tabIndex={0} type="button" aria-label="Foto anterior"
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-outline-variant bg-surface-container-lowest text-primary shadow-sm hover:bg-primary hover:text-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        onClick={event => {
          const dots = Array.from(event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>("[data-dot]"));
          const current = dots.findIndex(dot => dot.getAttribute("aria-current") === "true");
          dots[(current - 1 + dots.length) % dots.length]?.click();
        }}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m14.5 5.5-6.5 6.5 6.5 6.5" /></svg>
      </button>
      {Array.from({ length: total }, (_, i) => (
        <button
          tabIndex={0}
          type="button"
          key={i}
          data-dot={i}
          aria-label={`Foto ${i + 1} de ${total}`}
          aria-current={i === 0 ? "true" : "false"}
          className="group relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full"
        >
          <span className="size-2 rounded-full bg-outline-variant group-hover:bg-primary group-aria-current:bg-primary" />
          <span className="absolute w-8 h-2 rounded-full bg-primary scale-x-25 opacity-0 group-aria-current:scale-x-100 group-aria-current:opacity-100 motion-safe:transition-[scale,opacity] duration-state-change ease-carousel-slide" />
        </button>
      ))}
      <button tabIndex={0} type="button" aria-label="Foto siguiente"
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-outline-variant bg-surface-container-lowest text-primary shadow-sm hover:bg-primary hover:text-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        onClick={event => {
          const dots = Array.from(event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>("[data-dot]"));
          const current = dots.findIndex(dot => dot.getAttribute("aria-current") === "true");
          dots[(current + 1) % dots.length]?.click();
        }}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m9.5 5.5 6.5 6.5-6.5 6.5" /></svg>
      </button>
    </div>
  );
}
