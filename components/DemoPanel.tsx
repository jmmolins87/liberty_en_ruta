"use client";

import { useRef, type ReactNode } from "react";

// The demo renders the same forms. The server independently checks every write.
export default function DemoPanel({ children }: { children: ReactNode }) {
  const notice = useRef<HTMLDialogElement>(null);
  return (
    <div onSubmitCapture={event => {
      event.preventDefault();
      event.stopPropagation();
      notice.current?.showModal();
    }}>
      <p className="mb-5 rounded-lg bg-surface-container-low px-4 py-3 text-body-md text-on-surface-variant">
        <strong>Modo demo.</strong> Puedes probar el panel. Los mensajes y las novedades de Instagram son ejemplos. Los cambios no se guardan.
      </p>
      {children}
      <dialog ref={notice} aria-labelledby="demo-notice" className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl bg-surface-container-lowest p-6 text-on-surface backdrop:bg-black/45 backdrop:backdrop-blur-md">
        <h2 id="demo-notice" className="font-headline text-headline-lg-mobile">Modo demo</h2>
        <p className="my-4">Puedes revisar el resultado en el formulario. La demo no guarda cambios ni envía archivos o correos.</p>
        <button tabIndex={0} type="button" className="min-h-11 rounded-full bg-primary px-6 text-label-lg text-on-primary" onClick={() => notice.current?.close()}>
          Volver al formulario
        </button>
      </dialog>
    </div>
  );
}
