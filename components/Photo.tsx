"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

export function PhotoSpinner({ announce = false }: { announce?: boolean }) {
  return (
    <span className="photo-spinner pointer-events-none absolute inset-0 grid place-items-center"
      role={announce ? "status" : undefined} aria-label={announce ? "Cargando foto" : undefined}
      aria-hidden={!announce}>
      <span className="size-6 rounded-full border-[3px] border-primary/20 border-t-primary motion-safe:animate-spin" />
    </span>
  );
}

// The parent defines the photo's bounds, including for Next images with fill.
export default function Photo({ src, alt, ...props }: Omit<ImageProps, "onLoad" | "onError">) {
  const [finished, setFinished] = useState<ImageProps["src"]>();
  const pending = finished !== src;
  return (
    <>
      <Image {...props} src={src} alt={alt} aria-busy={alt ? pending : undefined}
        onLoad={() => setFinished(src)} onError={() => setFinished(src)} />
      {pending && <PhotoSpinner />}
    </>
  );
}
