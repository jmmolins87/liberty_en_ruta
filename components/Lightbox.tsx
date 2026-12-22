import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { formatCoordinates } from "@/content/instagram";
import type { Story } from "@/lib/stories";
import styles from "@/components/StoryGallery.module.css";

type Props = {
  story: Story;
  initialIndex: number;
  onDismiss: () => void;
};

export default function Lightbox({ story, initialIndex, onDismiss }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [{ index, direction }, setSlide] = useState({ index: initialIndex, direction: 0 });
  const photo = story.photos[index];
  const count = story.photos.length;

  useEffect(() => {
    const modal = dialog.current!;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    modal.showModal();
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finish = () => {
      if (modal.dataset.closing) modal.close();
    };
    preference.addEventListener("change", finish);
    return () => {
      preference.removeEventListener("change", finish);
      modal.close();
      document.documentElement.style.overflow = previous;
    };
  }, []);

  function close() {
    const modal = dialog.current;
    if (!modal?.open) return;
    if (window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      modal.dataset.closing = "true";
    } else {
      modal.close();
      onDismiss();
    }
  }

  function move(delta: number) {
    if (count < 2 || !delta) return;
    setSlide((current) => ({ index: (current.index + delta + count) % count, direction: Math.sign(delta) }));
  }

  return (
    <dialog
      ref={dialog}
      className={`${styles.dialog} m-auto w-[calc(100%-1rem)] max-w-4xl max-h-[96dvh] rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface`}
      aria-label="Vista ampliada de fotografía"
      onClose={event => {
        if (!event.currentTarget.open && event.currentTarget.dataset.closing) onDismiss();
      }}
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget || !event.currentTarget.dataset.closing) return;
        event.currentTarget.close();
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          event.preventDefault();
          move(event.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      <div>
        <div className="flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm">
          <p className="font-mono text-mono-sm text-primary">
            Parada {String(index + 1).padStart(2, "0")}
            {story.coordinates && <span className="block sm:inline"> · {formatCoordinates(story.coordinates)}</span>}
          </p>
          <button type="button" className={styles.arrow} aria-label="Cerrar vista ampliada" onClick={close}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M6 6 18 18M6 18 18 6" />
            </svg>
          </button>
        </div>
        <div
          className="relative h-[min(65dvh,calc(100dvh-14rem))] min-h-32 overflow-hidden bg-surface-container touch-pan-y touch-pinch-zoom"
          onTouchStart={({ touches }) => {
            start.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null;
          }}
          onTouchCancel={() => { start.current = null; }}
          onTouchEnd={({ changedTouches }) => {
            if (!start.current) return;
            const dx = changedTouches[0].clientX - start.current.x;
            const dy = changedTouches[0].clientY - start.current.y;
            start.current = null;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
          }}
        >
          <OriginalPhoto key={index} photo={photo} direction={direction} />
        </div>
        <div className="p-gutter-md sm:px-gutter-lg">
          {count > 1 && (
            <div className="mb-gutter-sm flex items-center gap-gutter-md">
              <button type="button" className={styles.arrow} aria-label="Foto anterior" onClick={() => move(-1)}>
                <span aria-hidden="true" className="material-symbols-outlined">&#xe5c4;</span>
              </button>
              <div className={styles.scrubber}>
                <span aria-hidden="true" style={{ transform: `scaleX(${index / (count - 1)})` }} />
                <input
                  type="range"
                  className="w-full h-10 cursor-pointer"
                  aria-label="Seleccionar foto"
                  min={1} max={count} value={index + 1}
                  aria-valuetext={`Foto ${index + 1} de ${count}`}
                  onChange={(event) => move(event.currentTarget.valueAsNumber - index - 1)}
                />
              </div>
              <span className="font-mono text-mono-sm tabular-nums text-primary">{index + 1} / {count}</span>
              <button type="button" className={styles.arrow} aria-label="Foto siguiente" onClick={() => move(1)}>
                <span aria-hidden="true" className="material-symbols-outlined">&#xe5c8;</span>
              </button>
            </div>
          )}
          <p aria-live="polite" aria-atomic="true" className="font-headline text-title-lg sm:text-headline-md text-pretty [overflow-wrap:anywhere]">
            <span className="sr-only">Foto {index + 1} de {count}. </span>
            {photo.alt}
          </p>
          <p className="text-body-md text-on-surface-variant text-pretty [overflow-wrap:anywhere]">{story.title}</p>
        </div>
      </div>
    </dialog>
  );
}

function OriginalPhoto({ photo, direction }: { photo: Story["photos"][number]; direction: number }) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <div className="relative grid place-content-center h-full text-center text-body-md text-on-surface-variant">
      {status === "loading" && <span role="status">Cargando foto…</span>}
      {status === "failed" ? (
        <div>
          <p role="alert">No se ha podido cargar esta foto.</p>
          <button type="button" className="p-gutter-sm text-primary text-label-lg underline cursor-pointer" onClick={() => setStatus("loading")}>
            Reintentar
          </button>
        </div>
      ) : (
        <Image
          src={photo.url}
          alt={photo.alt}
          fill
          unoptimized
          loading="eager"
          draggable={false}
          onLoad={() => setStatus("ready")}
          onError={() => setStatus("failed")}
          data-direction={status === "ready" ? direction : undefined}
          className={`object-contain ${styles.photo}`}
        />
      )}
    </div>
  );
}
