"use client";

import Link from "next/link";
import { addRecaptcha, RecaptchaNotice } from "@/components/Recaptcha";
import ActivationForm from "@/components/ActivationForm";
import PasswordInput from "@/components/PasswordInput";
import RecoveryForm from "@/components/RecoveryForm";
import { useUploadApproval } from "@/components/UploadApproval";
import InstagramReview from "@/components/InstagramReview";
import MemberTutorial from "@/components/MemberTutorial";
import StoryFields, { parseStoryDraft, storyDraftKey, type StoryDraft } from "@/components/StoryFields";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import type { InstagramPreview } from "@/lib/instagram-import";
import type { InstagramResult } from "@/lib/instagram-publish";
import { preparePhotos } from "@/app/admin/prepare-photos";

const panel = "rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg md:p-gutter-xl";
const heading = "font-headline text-headline-lg-mobile md:text-headline-lg";
const field = "block min-w-0 text-label-lg";
const input = "mt-2 block w-full min-w-0 rounded-md border border-outline bg-surface px-3 py-3 text-base font-normal text-on-surface";
const action = "rounded-full bg-primary text-on-primary px-6 py-3 text-label-lg hover:bg-primary-container disabled:opacity-80 cursor-pointer disabled:cursor-wait motion-safe:transition motion-safe:active:scale-95";

type Publication = { slug: string; instagram: InstagramResult; duplicate?: boolean };
const confirmation: Record<InstagramResult, string> = {
  stories: "Historia publicada en la web y en las Stories de @liberty_en_ruta.",
  published: "Historia publicada en la web y en el feed de @liberty_en_ruta.",
  disabled: "Historia publicada solo en la web.",
  "wrong-account": "Historia publicada en la web. La cuenta conectada no corresponde a @liberty_en_ruta.",
  failed: "Historia publicada en la web. No se pudo preparar la publicación en Instagram.",
  unconfirmed: "Historia publicada en la web. Comprueba Instagram antes de volver a publicar para evitar duplicados.",
};

function useAdminForm(
  endpoint: "login" | "stories",
  onPublished?: (result: Publication) => void,
  siteKey?: string,
  clientKey?: () => string,
) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const { approve, dialog } = useUploadApproval();
  const [expired, setExpired] = useState(false);
  // Synchronous guard: Enter on a button can fire keydown (requestSubmit)
  // and click activation in the same tick, before React re-renders with
  // busy=true, so state alone would let a duplicate submission through.
  const busyRef = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    const form = event.currentTarget;
    const body = new FormData(form);
    const headers = new Headers();
    setBusy(true);
    setMessage("");
    setExpired(false);
    try {
      if (endpoint === "login" && !await addRecaptcha(body, siteKey, "LOGIN")) {
        return setMessage("No se pudo cargar reCAPTCHA. Comprueba tu conexión e inténtalo de nuevo.");
      }
      if (endpoint === "stories") {
        // Stable per draft: a retry after a lost response reuses the key, so
        // the server returns the story already created instead of duplicating it.
        if (clientKey) body.set("clientKey", clientKey());
        const problem = await preparePhotos(body);
        if (problem) return setMessage(problem);
        const result = await approve("create", body);
        if (!result) return;
        if ("error" in result) return result.expired ? setExpired(true) : setMessage(result.error);
        headers.set("x-upload-approval", result.grant);
      }
      const response = await fetch(`/api/admin/${endpoint}`, { method: "POST", body, headers });
      if (endpoint === "stories" && response.status === 401) return setExpired(true);
      const result = await response.json();
      if (!response.ok) return setMessage(result.error || "Se ha producido un error. Inténtalo otra vez.");
      if (onPublished) {
        form.reset();
        onPublished(result);
      } else {
        window.location.replace("/admin");
      }
    } catch {
      setMessage(endpoint === "stories"
        ? "Se perdió la conexión. Tu borrador queda guardado en este navegador; al reintentar con las mismas fotos no se duplicará la historia. Comprueba también Instagram."
        : "No se pudo contactar con el servidor. Comprueba tu conexión.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  return { busy, submit, message, expired, dialog };
}

export function AdminLogin({ enabled, recovery, canActivate, siteKey }: { siteKey?: string; enabled: boolean; recovery: boolean; canActivate: boolean }) {
  const ready = useSyncExternalStore(subscribeOnce, () => true, () => false);
  const username = useRef<HTMLInputElement>(null);
  const { busy, submit, message } = useAdminForm("login", undefined, siteKey);
  const [recovering, setRecovering] = useState(false);
  useEffect(() => {
    if (ready && !canActivate && document.activeElement === document.body) {
      username.current?.focus({ preventScroll: true });
    }
  }, [ready, canActivate]);
  return (
    <section className={`${panel} mx-auto max-w-md`}>
      <svg className="mb-4 text-primary" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <rect x="4" y="10" width="16" height="12" rx="3" />
        <path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v4" />
      </svg>
      <h1 className={heading}>Área de miembros</h1>
      {canActivate && <ActivationForm siteKey={siteKey} onReturn={() => username.current?.focus()} />}
      {enabled ? (
        <form method="post" encType="multipart/form-data" action="/api/admin/login" onSubmit={submit} className="mt-6 grid gap-5"
          onKeyDown={event => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing || event.defaultPrevented ||
                !(event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement)) return;
            event.preventDefault();
            if (ready && !busy && !event.repeat) event.currentTarget.requestSubmit();
          }}>
          <label className={field}>Usuario<input ref={username} tabIndex={0} disabled={!ready} className={input} name="username" required autoComplete="username" autoCapitalize="none" spellCheck={false} enterKeyHint="next" placeholder="admin@libertyenruta.com" /></label>
          <label className={field}>Contraseña<PasswordInput tabIndex={0} disabled={!ready} className={input} name="password" required autoComplete="current-password" enterKeyHint="go" /></label>
          {message && <p role="alert" className="text-error">{message}</p>}
          <button tabIndex={0} type="submit" className={action} disabled={!ready || busy}>{busy ? "Entrando…" : "Entrar"}</button>
          {siteKey && <RecaptchaNotice />}
        </form>
      ) : <p className="mt-4 text-on-surface-variant">El acceso de miembros está desactivado.</p>}
      {enabled && !canActivate && (
        <div className="mt-4 border-t border-outline-variant pt-2">
          <button tabIndex={0} type="button" className="py-3 text-left text-label-lg text-primary hover:underline"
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
const draftFields = ["title", "summary", "location", "region", "startDate", "endDate"] as const;

export function AdminEditor({ instagram, example }: { example?: InstagramPreview; instagram: "disabled" | "feed" | "stories" }) {
  // File selections made before hydration would miss the metadata reader.
  const ready = useSyncExternalStore(subscribeOnce, () => true, () => false);
  const [publication, setPublication] = useState<Publication | null>(null);
  const [reading, setReading] = useState(false);
  const [draft, setDraft] = useState<StoryDraft | null>(null);
  const [restored, setRestored] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const clientKey = useRef("");
  const editor = useAdminForm("stories", result => {
    // Published (or already published under this key): the draft has served
    // its purpose, so clear it and start the next story with a fresh key.
    try { localStorage.removeItem(storyDraftKey); } catch { /* storage unavailable */ }
    clientKey.current = crypto.randomUUID();
    setDraft(null);
    setRestored(false);
    setPublication(result);
    // A web upload that was not sent to Instagram is asked about right
    // away by the sync review above, without leaving the private area.
    window.dispatchEvent(new Event("liberty-instagram-recheck"));
  }, undefined, () => clientKey.current || (clientKey.current = crypto.randomUUID()));

  useEffect(() => {
    let saved: StoryDraft | null = null;
    try {
      saved = parseStoryDraft(localStorage.getItem(storyDraftKey));
      if (!saved) localStorage.removeItem(storyDraftKey);
    } catch { /* storage unavailable */ }
    if (saved) {
      clientKey.current = saved.clientKey;
      queueMicrotask(() => {
        setDraft(saved);
        setRestored(true);
      });
    } else if (!clientKey.current) {
      clientKey.current = crypto.randomUUID();
    }
  }, []);

  function saveDraft(form: HTMLFormElement) {
    const values = Object.fromEntries(draftFields.map(name => {
      const element = form.elements.namedItem(name);
      return [name, element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
        ? element.value : ""];
    })) as Record<(typeof draftFields)[number], string>;
    if (!Object.values(values).some(value => value.trim())) return;
    if (!clientKey.current) clientKey.current = crypto.randomUUID();
    try {
      localStorage.setItem(storyDraftKey, JSON.stringify({
        ...values, clientKey: clientKey.current, savedAt: Date.now(),
      }));
    } catch { /* storage unavailable: the form still works without a draft */ }
  }

  function discardDraft() {
    try { localStorage.removeItem(storyDraftKey); } catch { /* storage unavailable */ }
    clientKey.current = crypto.randomUUID();
    setDraft(null);
    setRestored(false);
    setPublication(null);
    setResetCount(count => count + 1);
  }

  return (
    <>
      <div className="mb-6 flex items-center justify-between flex-wrap gap-3">
        <h1 className={heading}>Nueva historia</h1>
        <nav aria-label="Área de miembros" className="flex flex-wrap items-center gap-x-5 text-label-lg text-primary">
          <Link tabIndex={0} className="py-3 hover:underline" prefetch={false} href="/admin/historias">Editar historias</Link>
          <Link tabIndex={0} className="py-3 hover:underline" prefetch={false} href="/admin/mensajes">Mensajes</Link>
          <Link tabIndex={0} className="py-3 hover:underline" prefetch={false} href="/admin/ubicaciones">Ubicaciones</Link>
          <Link tabIndex={0} className="py-3 hover:underline" prefetch={false} href="/admin/portada">Contenido portada</Link>
          <Link tabIndex={0} className="py-3 hover:underline" prefetch={false} href="/admin/estadisticas">Estadísticas</Link>
        </nav>
      </div>
      {!example && <MemberTutorial />}
      <InstagramReview example={example} />
      <form className={panel} method="post" encType="multipart/form-data" action="/api/admin/stories"
        onInput={event => saveDraft(event.currentTarget)}
        onSubmit={event => reading ? event.preventDefault() : editor.submit(event)}>
        <fieldset className="grid gap-5 min-w-0" disabled={!ready || editor.busy}>
          {restored && (
            <div role="status" className="rounded-lg bg-surface-container-low p-gutter-md text-body-md">
              <p>Hemos recuperado el borrador de texto guardado en este navegador. Las fotos no se guardan: vuelve a seleccionarlas antes de publicar.</p>
              <button tabIndex={0} type="button" className="mt-2 py-2 text-label-lg text-primary underline" onClick={discardDraft}>
                Descartar borrador y empezar de nuevo
              </button>
            </div>
          )}
          <StoryFields key={`${publication?.slug ?? "nueva"}-${resetCount}`} reading={reading} onReading={setReading} draft={draft} />
          {instagram !== "disabled" && (
            <label className="flex items-start gap-2 py-2 text-label-lg">
              <input tabIndex={0} type="checkbox" name="publishToInstagram" value={instagram}
                className="mt-1 size-5 shrink-0 accent-primary" />
              <span>Publicar también en Instagram
                <span className="block text-body-md font-normal text-on-surface-variant">
                  Solo si marcas esta casilla. Si no, la historia quedará en la web y la
                  revisión de sincronización te preguntará al entrar en la parte privada.
                </span>
              </span>
            </label>
          )}
          {editor.expired && (
            <p role="alert" className="text-error">
              Tu sesión ha caducado. <Link tabIndex={0} className="underline" href="/admin" prefetch={false} target="_blank" rel="noopener">
                Entra en otra pestaña
              </Link> y vuelve aquí para publicar sin perder el borrador.
            </p>
          )}
          {editor.message && <p role="alert" className="text-error">{editor.message}</p>}
          <p className="text-body-md text-on-surface-variant">
            {instagram === "stories"
              ? "Si marcas la casilla, también se enviará a las Stories de @liberty_en_ruta. Las fotos y el relato se repartirán en diapositivas. Las coordenadas no se imprimen en las Stories; en la web el mapa mostrará el punto redondeado, salvo que confirmes las exactas."
              : instagram === "feed"
              ? "Si marcas la casilla, también se publicará en el feed de @liberty_en_ruta. Si eliges varias fotos, se mostrarán en un carrusel. El texto se limita a 2200 caracteres en Instagram y no incluye coordenadas."
              : "Solo se publicará en la web: Instagram no está conectado o la publicación está desactivada. Al entrar en la parte privada se te preguntará si quieres sincronizarla cuando esté conectado."}
          </p>
          <p className="text-body-md text-on-surface-variant">
            El texto se guarda como borrador en este navegador mientras escribes. Antes de subir las fotos te enviaremos un código a hola@libertyenruta.com.
          </p>
          <button tabIndex={0} disabled={reading} className={`${action} sm:justify-self-start`}>
            {reading ? "Leyendo fotos…" : editor.busy ? "Publicando…" : "Publicar historia"}
          </button>
          <div role="status" className="empty:hidden text-secondary">
            {publication && !editor.busy && !editor.message && !editor.expired && (
              <>{publication.duplicate
                ? "Esta historia ya se había publicado con este borrador; no se ha duplicado ni se ha reenviado a Instagram. Si hiciste cambios después, edítala desde «Editar historias»."
                : confirmation[publication.instagram]}{" "}
                <a tabIndex={0} className="text-primary underline" href={`/historias/${publication.slug}`}>Ver historia</a></>
            )}
          </div>
        </fieldset>
      </form>
      {editor.dialog}
    </>
  );
}
