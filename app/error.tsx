"use client";

import Link from "next/link";

export default function ErrorPage({
  reset,
  retry,
}: {
  error: Error & { digest?: string };
  reset?: () => void;
  retry?: () => void;
}) {
  const again = retry ?? reset;
  return (
    <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-gutter-md py-section text-center">
      <h1 role="alert" className="font-headline text-display-lg-mobile md:text-display-lg">
        Algo ha salido mal
      </h1>
      <p className="mx-auto mt-3 max-w-prose text-body-lg text-on-surface-variant">
        No hemos podido cargar esta página. Inténtalo de nuevo o vuelve al inicio.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {again && (
          <button tabIndex={0} type="button" onClick={again}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-primary px-gutter-lg text-label-lg text-on-primary">
            Volver a intentarlo
          </button>
        )}
        <Link tabIndex={0} href="/" className="inline-flex min-h-11 items-center rounded-full border border-primary px-gutter-lg text-label-lg text-primary">
          Volver al inicio
        </Link>
      </div>
    </main>
  );
}
