"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { showToast } from "@/components/Toast";

type Props = {
  slug: string;
  title: string;
  version: string;
  source: string;
  demo: boolean;
};

/**
 * Delete a story from the web, asking explicitly about Instagram first.
 * The default is web-only. The Instagram Login API cannot delete media,
 * so choosing Instagram too only adds manual guidance with a link after
 * the web deletion; nothing is ever deleted on Instagram from here.
 */
export default function DeleteStory({ slug, title, version, source, demo }: Props) {
  const [open, setOpen] = useState(false);
  const [alsoInstagram, setAlsoInstagram] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, [open ]);

  function close() {
    setOpen(false);
    setError("");
    trigger.current?.focus({ preventScroll: true });
  }

  async function confirm() {
    if (busy) return;
    if (demo) {
      setError("Modo demo. No se ha borrado nada.");
      showToast("warning", "Modo demo. No se ha borrado nada.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.set("slug", slug);
      body.set("version", version);
      const response = await fetch("/api/admin/stories/delete", { method: "POST", body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = data.error || "No se ha podido borrar la historia. Inténtalo de nuevo.";
        setError(message);
        showToast("danger", message);
        return;
      }
      const params = new URLSearchParams({ borrada: title });
      if (alsoInstagram) params.set("instagram", source || "https://www.instagram.com/liberty_en_ruta/");
      if (data.photosFailed) params.set("fotos", String(data.photosFailed));
      window.location.replace("/admin/historias?" + params);
    } catch {
      setError("Se perdió la conexión. Comprueba si la historia sigue en la lista antes de volver a borrarla.");
      showToast("danger", "Se perdió la conexión. Comprueba si la historia sigue en la lista antes de volver a borrarla.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button ref={trigger} tabIndex={0} type="button" aria-haspopup="dialog"
        aria-label={"Borrar historia " + title}
        onClick={() => { setAlsoInstagram(false); setOpen(true); }}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 px-2 text-label-lg text-error underline">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 sm:hidden" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4h8v2m1 0-1 14H8L7 6m4 4v6m4-6v6"/></svg>
        <span className="hidden sm:inline">Borrar</span>
      </button>
      {open && (
        <dialog ref={dialog} aria-labelledby={"delete-title-" + slug}
          aria-describedby={"delete-detail-" + slug}
          onCancel={event => { event.preventDefault(); close(); }}
          className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-surface-container-lowest p-6 text-on-surface shadow-xl backdrop:bg-black/45 backdrop:backdrop-blur-md">
          <h2 id={"delete-title-" + slug} className="font-headline text-headline-lg-mobile">
            ¿Borrar «{title}» de la web?
          </h2>
          <div id={"delete-detail-" + slug} className="mt-3 grid gap-3 text-body-md text-on-surface-variant">
            <p>
              La historia desaparecerá de la web y sus fotos se retirarán si ninguna
              otra historia las usa. Esta acción no se puede deshacer desde el panel.
            </p>
            <fieldset className="grid gap-2">
              <legend className="text-label-lg text-on-surface">¿Borrar también en Instagram?</legend>
              <label className="flex items-start gap-2 py-1">
                <input tabIndex={0} type="radio" name={"instagram-" + slug} checked={!alsoInstagram}
                  onChange={() => setAlsoInstagram(false)} className="mt-1 size-5 shrink-0 accent-primary" />
                <span>No, solo en la web. Instagram no se tocará.</span>
              </label>
              <label className="flex items-start gap-2 py-1">
                <input tabIndex={0} type="radio" name={"instagram-" + slug} checked={alsoInstagram}
                  onChange={() => setAlsoInstagram(true)} className="mt-1 size-5 shrink-0 accent-primary" />
                <span>Sí, quiero borrarla también en Instagram.</span>
              </label>
            </fieldset>
            {alsoInstagram && (
              <p>
                La conexión actual con Instagram no permite borrar publicaciones desde la web,
                así que no se borrará automáticamente: al terminar te daremos el enlace para
                borrarla a mano en la app de Instagram.
              </p>
            )}
            {error && <p role="alert" className="text-error">{error}</p>}
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button tabIndex={0} type="button" disabled={busy} onClick={close}
              className="min-h-11 rounded-full border border-outline-variant px-4 text-label-lg text-primary">
              Cancelar
            </button>
            <button tabIndex={0} type="button" disabled={busy} onClick={confirm}
              className="min-h-11 rounded-full bg-error px-4 text-label-lg text-on-error disabled:opacity-50">
              {busy ? "Borrando…" : "Borrar de la web"}
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
