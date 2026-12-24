"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

export function PhotoSpinner({ announce = false }: { announce?: boolean }) {
  return (
    <span className="photo-spinner pointer-events-none absolute top-1/2 left-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center"
      role={announce ? "status" : undefined} aria-label={announce ? "Cargando foto" : undefined}
      aria-hidden={!announce}>
      <span className="size-6 rounded-full border-[3px] border-primary/20 border-t-primary motion-safe:animate-spin" />
    </span>
  );
}

// The parent defines the photo's bounds, including for Next images with fill.
export default function Photo({ src, alt, ...props }: Omit<ImageProps, "onLoad" | "onError">) {
  const [finished, setFinished] = useState<ImageProps["src"]>();
  const [failed, setFailed] = useState<ImageProps["src"]>();
  const pending = finished !== src;
  const error = failed === src;
  return (
    <>
      <Image {...props} src={src} alt={alt} aria-busy={alt ? pending : undefined}
        onLoad={() => setFinished(src)}
        onError={() => { setFinished(src); setFailed(src); }} />
      {pending && <PhotoSpinner />}
      {error && (
        <span role="status" className="absolute inset-0 grid place-items-center bg-surface-container p-gutter-md text-center text-body-md text-on-surface-variant">
          <span>
            No se pudo cargar la foto.{alt ? <span className="mt-1 block">{alt}</span> : null}
          </span>
        </span>
      )}
    </>
  );
}
