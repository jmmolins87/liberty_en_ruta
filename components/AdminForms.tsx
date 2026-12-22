"use client";

import Link from "next/link";
import RecoveryForm from "@/components/RecoveryForm";
import StoryFields from "@/components/StoryFields";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import type { InstagramResult } from "@/lib/instagram-publish";
import { preparePhotos } from "@/app/admin/prepare-photos";

const panel = "rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg md:p-gutter-xl";
const heading = "font-headline text-headline-lg-mobile md:text-headline-lg";
const field = "block min-w-0 text-label-lg";
const input = "mt-2 block w-full min-w-0 rounded-md border border-outline bg-surface px-3 py-3 text-base font-normal text-on-surface";
const action = "rounded-full bg-primary text-on-primary px-6 py-3 text-label-lg hover:bg-primary-container disabled:opacity-60 cursor-pointer disabled:cursor-wait motion-safe:transition motion-safe:active:scale-95";

type Publication = { slug: string; instagram: InstagramResult };
const confirmation: Record<InstagramResult, string> = {
  published: "Historia publicada en la web y en @liberty_en_ruta.",
  disabled: "Historia publicada solo en la web.",
  "wrong-account": "Historia publicada en la web. La cuenta conectada no corresponde a @liberty_en_ruta.",
  failed: "Historia publicada en la web. No se pudo preparar la publicación en Instagram.",
  unconfirmed: "Historia publicada en la web. Comprueba Instagram antes de volver a publicar para evitar duplicados.",
};

function useAdminForm(endpoint: "login" | "logout" | "stories", onPublished?: (result: Publication) => void) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [expired, setExpired] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const body = new FormData(form);
    setBusy(true);
    setMessage("");
    setExpired(false);
    try {
      if (endpoint === "stories") {
        const problem = await preparePhotos(body);
        if (problem) return setMessage(problem);
      }
      const response = await fetch(`/api/admin/${endpoint}`, { method: "POST", body });
      if (endpoint === "stories" && response.status === 401) return setExpired(true);
      const result = await response.json();
      if (!response.ok) return setMessage(result.error || "Se ha producido un error. Inténtalo otra vez.");
      if (onPublished) {
        form.reset();
        onPublished(result);
      } else {
        window.location.reload();
      }
    } catch {
      setMessage(endpoint === "stories"
        ? "Se perdió la conexión. Comprueba la web e Instagram antes de repetir el envío."
        : "No se pudo contactar con el servidor. Comprueba tu conexión.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, submit, message, expired };
}

export function AdminLogin({ enabled, recovery }: { enabled: boolean; recovery: boolean }) {
  const { busy, submit, message } = useAdminForm("login");
  const [recovering, setRecovering] = useState(false);
  return (
    <section className={`${panel} mx-auto max-w-md`}>
      <svg className="mb-4 text-primary" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <rect x="4" y="10" width="16" height="12" rx="3" />
        <path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v4" />
      </svg>
      <h1 className={heading}>Área de miembros</h1>
      {enabled ? (
        <form method="post" encType="multipart/form-data" action="/api/admin/login" onSubmit={submit} className="mt-6 grid gap-5">
          <label className={field}>Usuario<input className={input} name="username" required autoComplete="username" /></label>
          <label className={field}>Contraseña<input className={input} type="password" name="password" required autoComplete="current-password" /></label>
          {message && <p role="alert" className="text-error">{message}</p>}
          <button className={action} disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
        </form>
      ) : <p className="mt-4 text-on-surface-variant">El acceso de miembros está desactivado.</p>}
      {enabled && (
        <div className="mt-4 border-t border-outline-variant pt-2">
          <button type="button" className="py-3 text-left text-label-lg text-primary hover:underline"
            aria-expanded={recovering} aria-controls="recovery" onClick={() => setRecovering(!recovering)}>
            ¿Has olvidado tu contraseña?
          </button>
          <div id="recovery" hidden={!recovering}>
            {recovery ? <RecoveryForm action="request" /> : (
              <p className="text-body-md text-on-surface-variant">
                La recuperación por correo aún no está configurada. Contacta con quien administra la web.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

const subscribeOnce = () => () => {};

export function AdminEditor({ instagram }: { instagram: boolean }) {
  // File selections made before hydration would miss the metadata reader.
  const ready = useSyncExternalStore(subscribeOnce, () => true, () => false);
  const [publication, setPublication] = useState<Publication | null>(null);
  const [reading, setReading] = useState(false);
  const logout = useAdminForm("logout");
  const editor = useAdminForm("stories", setPublication);
  return (
    <>
      <div className="mb-6 flex items-center justify-between flex-wrap gap-3">
        <h1 className={heading}>Nueva historia</h1>
        <nav aria-label="Área de miembros" className="flex flex-wrap items-center gap-x-5 text-label-lg text-primary">
          <Link className="py-3 hover:underline" prefetch={false} href="/admin/historias">Editar historias</Link>
          <Link className="py-3 hover:underline" prefetch={false} href="/admin/mensajes">Mensajes</Link>
          <Link className="py-3 hover:underline" prefetch={false} href="/admin/ubicaciones">Ubicaciones</Link>
          <form method="post" onSubmit={logout.submit} action="/api/admin/logout">
            <button disabled={logout.busy || editor.busy} className="py-3 hover:underline">Cerrar sesión</button>
            {logout.message && <p role="alert" className="text-error">{logout.message}</p>}
          </form>
        </nav>
      </div>
      <form className={panel} method="post" encType="multipart/form-data" action="/api/admin/stories" onSubmit={event => reading ? event.preventDefault() : editor.submit(event)}>
        <fieldset className="grid gap-5 min-w-0" disabled={!ready || editor.busy || logout.busy}>
          <StoryFields key={publication?.slug} reading={reading} onReading={setReading} />
          {instagram && <input type="hidden" name="publishToInstagram" value="liberty_en_ruta" />}
          {editor.expired && (
            <p role="alert" className="text-error">
              Tu sesión ha caducado. <Link className="underline" href="/admin" prefetch={false} target="_blank" rel="noopener">
                Entra en otra pestaña
              </Link> y vuelve aquí para publicar sin perder el borrador.
            </p>
          )}
          {editor.message && <p role="alert" className="text-error">{editor.message}</p>}
          <p className="text-body-md text-on-surface-variant">
            {instagram
              ? "También se publicará en @liberty_en_ruta. Si eliges varias fotos, se mostrarán en un carrusel. El texto se limita a 2200 caracteres en Instagram."
              : "Solo se publicará en la web. La publicación automática en Instagram está desactivada."}
          </p>
          <button disabled={reading} className={`${action} sm:justify-self-start`}>
            {reading ? "Leyendo fotos…" : editor.busy ? "Publicando…" : "Publicar historia"}
          </button>
          <div role="status" className="empty:hidden text-secondary">
            {publication && !editor.busy && !editor.message && !editor.expired && (
              <>{confirmation[publication.instagram]} <a className="text-primary underline" href={`/historias/${publication.slug}`}>Ver historia</a></>
            )}
          </div>
        </fieldset>
      </form>
    </>
  );
}
