"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

const arrow = "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container-lowest text-primary enabled:hover:border-primary disabled:opacity-40 motion-safe:transition-colors";

function atEnd(row: HTMLElement) {
  return row.scrollWidth - row.clientWidth - row.scrollLeft <= 1;
}

export default function StoryCardCarousel({ children }: { children: ReactNode }) {
  const track = useRef<HTMLElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const row = track.current!;
    function sync() {
      const start = row.scrollLeft <= 1;
      const end = atEnd(row);
      setEdges(old => old.start === start && old.end === end ? old : { start, end });
    }
    const observer = new ResizeObserver(sync);
    observer.observe(row);
    if (row.firstElementChild) observer.observe(row.firstElementChild);
    row.addEventListener("scroll", sync, { passive: true });
    sync();
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", sync);
    };
  }, [children]);

  function move(direction: -1 | 1) {
    const row = track.current!;
    if (direction === 1 && atEnd(row)) {
      row.scrollTo({ left: 0 });
      return;
    }
    const gap = parseFloat(getComputedStyle(row).columnGap);
    row.scrollBy({ left: direction * (row.clientWidth + gap) });
  }

  function navigate(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!(event.target instanceof HTMLAnchorElement)) return;
    const cards = event.currentTarget.children;
    const index = Number(event.target.dataset.storyLink);
    const targets: Record<string, number> = {
      ArrowLeft: index - 1, ArrowRight: (index + 1) % cards.length, Home: 0, End: cards.length - 1,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    const card = cards.item(targets[event.key]);
    if (card instanceof HTMLAnchorElement) {
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  return (
    <section aria-labelledby="story-cards-title" aria-roledescription="carrusel" className="min-w-0">
      <div className="flex items-center justify-between gap-gutter-md mb-gutter-md min-h-11">
        <h2 id="story-cards-title" className="font-headline text-headline-lg-mobile md:text-headline-lg">
          Historias en el camino
        </h2>
        {!(edges.start && edges.end) && (
          <div className="flex gap-gutter-sm">
            <button tabIndex={0} type="button" className={arrow} aria-label="Historias anteriores" aria-controls="story-cards" disabled={edges.start} onClick={() => move(-1)}>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">&#xe5c4;</span>
            </button>
            <button tabIndex={0} type="button" className={arrow} aria-label="Historias siguientes" aria-controls="story-cards" onClick={() => move(1)}>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">&#xe5c8;</span>
            </button>
          </div>
        )}
      </div>
      <nav
        id="story-cards"
        aria-label="Todas las historias"
        ref={track}
        onKeyDown={navigate}
        className="grid grid-flow-col overflow-x-auto overscroll-x-contain snap-x snap-mandatory [scrollbar-width:none] motion-safe:scroll-smooth py-1 [--cards:1] sm:[--cards:2] lg:[--cards:4]"
      >
        {children}
      </nav>
    </section>
  );
}
