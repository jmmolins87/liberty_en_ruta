"use client";

import Image from "next/image";
import { isOptimizablePhotoUrl } from "@/lib/photo-image";
import { showToast, type ToastTone } from "@/components/Toast";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useUploadApproval } from "@/components/UploadApproval";
import type { InstagramPreview } from "@/lib/instagram-import";
import type { OutgoingStory } from "@/lib/instagram-sync";

type Review = { items: InstagramPreview[]; skipped: number; truncated: boolean };
const endpoint = "/api/admin/instagram";
const control = "min-h-11 px-2 py-2 text-label-lg text-primary underline disabled:opacity-50";
const checkingNotice = "Revisando la sincronización con Instagram…";

const publishFailure: Record<string, string> = {
  failed: "no se pudo preparar la publicación en Instagram; sigue solo en la web",
  unconfirmed: "Instagram no confirmó el resultado; comprueba @liberty_en_ruta antes de volver a publicarla para evitar duplicados",
  "wrong-account": "la cuenta conectada no corresponde a @liberty_en_ruta; no se ha publicado nada",
  disabled: "la publicación en Instagram está desactivada; no se ha publicado nada",
};

export default function InstagramReview({ example }: { example?: InstagramPreview }) {
  const pathname = usePathname();
  const [review, setReview] = useState<Review | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [outgoing, setOutgoing] = useState<OutgoingStory[]>([]);
  const [outgoingSelected, setOutgoingSelected] = useState<string[]>([]);
  const [connected, setConnected] = useState(false);
  const [destination, setDestination] = useState<"disabled" | "feed" | "stories">("disabled");
  const [outgoingError, setOutgoingError] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(checkingNotice);
  // Inline text stays for context; the toast carries the tone:
  // success = done, warning = caution/partial/demo, danger = failed.
  function notify(tone: ToastTone, message: string) {
    setNotice(message);
    showToast(tone, message);
  }
  function fail(message: string) {
    setError(message);
    showToast("danger", message);
  }
  const [connectAvailable, setConnectAvailable] = useState(false);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [publicCheckFailed, setPublicCheckFailed] = useState(false);
  const [profileUrl, setProfileUrl] = useState("https://www.instagram.com/liberty_en_ruta/");
  const [source, setSource] = useState<"oauth" | "public" | null>(null);
  const [oauthOpen, setOauthOpen] = useState(false);
  const oauthDialog = useRef<HTMLDialogElement>(null);
  const [link, setLink] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [autoConnect, setAutoConnect] = useState(false);
  const connectLink = useRef<HTMLAnchorElement>(null);
  const busyRef = useRef(false);
  const recheckAfterBusy = useRef(false);
  const { approve, dialog } = useUploadApproval();

  // Accepted right after activating: follow the real connect link once it
  // is rendered, so the browser does a full navigation to the OAuth route
  // instead of a client-side transition to an API endpoint.
  useEffect(() => {
    if (autoConnect) connectLink.current?.click();
  }, [autoConnect, connectAvailable]);

  // Publishing a web story in this same private page asks again right away.
  useEffect(() => {
    const recheck = () => setRefresh(value => value + 1);
    window.addEventListener("liberty-instagram-recheck", recheck);
    return () => window.removeEventListener("liberty-instagram-recheck", recheck);
  }, []);

  // Every entry to a private page reviews synchronization in both
  // directions: this component mounts on /admin and in the private layout,
  // and the pathname dependency re-runs the check on each private route
  // change instead of only the first time the panel is opened. Nothing is
  // imported or published here; both directions ask first.
  useEffect(() => {
    if (busyRef.current) {
      // Do not reset a selection mid-import/publish; review again as soon
      // as the operation finishes.
      recheckAfterBusy.current = true;
      return;
    }
    const controller = new AbortController();
    async function check() {
      setChecking(true);
      setReview(null);
      setSelected([]);
      setOutgoing([]);
      setOutgoingSelected([]);
      setOutgoingError(false);
      setPublicCheckFailed(false);
      setSource(null);
      setError("");
      setNotice(checkingNotice);
      // The example is only the demo fallback when the check cannot be
      // completed; the demo check itself is read-only.
      const fallbackToExample = () => {
        if (!example) return false;
        setReview({ items: [example], skipped: 0, truncated: false });
        setSelected([example.key]);
        return true;
      };
      const applyOutgoing = (data: Record<string, unknown>) => {
        const pending = Array.isArray(data.outgoing) ? data.outgoing as OutgoingStory[] : [];
        setOutgoing(pending);
        setOutgoingSelected(pending.slice(0, 3).map(story => story.slug));
        setConnected(Boolean(data.connected));
        setDestination(data.destination === "feed" || data.destination === "stories"
          ? data.destination : "disabled");
        setOutgoingError(Boolean(data.outgoingError));
        return pending;
      };
      const result = new URLSearchParams(window.location.search).get("instagram");
      if (result === "connected" || result === "error") {
        try { window.localStorage.removeItem("liberty-instagram-connect"); } catch { /* Sin almacenamiento local. */ }
        window.history.replaceState(null, "", window.location.pathname);
      }
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) {
          if (fallbackToExample()) {
            return notify("warning", "Modo demo. No se pudo comprobar Instagram; se muestra un ejemplo.");
          }
          setNotice("");
          return fail(data.error || "No se pudo consultar Instagram. Puedes seguir utilizando el panel.");
        }
        const pending = applyOutgoing(data);
        if (data.disabled) {
          setConnectAvailable(Boolean(data.connectAvailable));
          setSetupNeeded(!data.connectAvailable && (!data.importDisabled || pending.length > 0));
          if (data.publicCheckFailed) {
            setPublicCheckFailed(true);
            if (typeof data.profileUrl === "string") setProfileUrl(data.profileUrl);
          }
          if (fallbackToExample()) {
            notify("warning", data.publicCheckFailed
              ? "Modo demo. Se muestra un ejemplo porque la comprobación pública no fue posible."
              : "Modo demo. Se muestra un ejemplo de novedades de Instagram.");
            return;
          }
          if (result === "error") {
            setNotice("");
            fail("No se pudo conectar Instagram. Comprueba que autorizas @liberty_en_ruta e inténtalo de nuevo.");
          } else if (data.importDisabled) {
            notify("warning", "La revisión de novedades de Instagram está desactivada.");
          } else if (data.publicCheckFailed) {
            // Automatic entry checks stay inline; only a manual recheck
            // earns the warning toast, so navigating the panel does not
            // toast the same Instagram rate limit on every page.
            const message = "No se pudo comprobar si hay publicaciones nuevas en Instagram. Puedes seguir utilizando el panel con normalidad.";
            if (refresh > 0) notify("warning", message); else setNotice(message);
          } else {
            notify("warning", data.connectAvailable
              ? "Conecta @liberty_en_ruta para sincronizar siempre la web y Instagram."
              : "Instagram todavía no está conectado. Puedes publicar en la web con normalidad y conectarlo más adelante si quieres.");
          }
          // The member already accepted right after activating the gift.
          let accepted = false;
          try { accepted = window.localStorage.getItem("liberty-instagram-connect") === "1"; } catch { /* Sin almacenamiento local. */ }
          if (accepted && data.connectAvailable && result !== "error" && !example) {
            // Consume the one-shot acceptance so returning without
            // connecting does not trap her in a redirect loop.
            try { window.localStorage.removeItem("liberty-instagram-connect"); } catch { /* Sin almacenamiento local. */ }
            setAutoConnect(true);
          }
          return;
        }
        setReview(data);
        setSelected(data.items.slice(0, 10).map((item: InstagramPreview) => item.key));
        setConnectAvailable(Boolean(data.connectAvailable));
        setSetupNeeded(!data.connectAvailable);
        setSource(data.source === "public" ? "public" : "oauth");
        if (result === "connected") {
          notify("success", "Instagram conectado. La sincronización quedará activa.");
        } else if (example && data.items.length) {
          notify("warning", "Modo demo: estas novedades son reales, pero no se importará nada.");
        } else if (refresh > 0 && !data.items.length && !pending.length) {
          notify("success", "Instagram comprobado: sin historias nuevas para importar ni historias web pendientes de Instagram.");
        } else {
          setNotice(data.items.length || pending.length
            ? "" : "Sin historias nuevas para importar ni historias web pendientes de Instagram.");
        }
      } catch {
        if (!controller.signal.aborted) {
          if (fallbackToExample()) {
            notify("warning", "Modo demo. No se pudo comprobar Instagram; se muestra un ejemplo.");
          } else {
            setNotice("");
            fail("No se pudo consultar Instagram. Puedes seguir utilizando el panel.");
          }
        }
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }
    void check();
    return () => controller.abort();
  }, [refresh, example, pathname]);

  function finishBusy() {
    busyRef.current = false;
    if (recheckAfterBusy.current) {
      recheckAfterBusy.current = false;
      setRefresh(value => value + 1);
    }
  }

  async function confirm() {
    if (busy || publishing || !selected.length || !review) return;
    if (example) return notify("warning", "Modo demo. La selección no se ha importado.");
    const body = new FormData();
    for (const key of selected) body.append("selection", key);
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await approve("import", body);
      if (!result) return;
      if ("error" in result) return fail(result.error);
      const response = await fetch(endpoint, { method: "POST", body, headers: { "x-upload-approval": result.grant } });
      const data = await response.json();
      if (!response.ok) return fail(data.error);
      const saved: string[] = data.saved;
      setReview({ ...review, items: review.items.filter(item => !saved.includes(item.key)) });
      setSelected(selected.filter(key => !saved.includes(key)));
      notify(saved.length === selected.length ? "success" : "warning",
        "Historias añadidas a la web: " + saved.length + " de " + selected.length + ".");
      if (saved.length !== selected.length) fail("Algunas historias no se guardaron. Revisa las fotos y vuelve a comprobar las novedades.");
    } catch {
      fail("Se perdió la conexión. Comprueba las novedades antes de volver a importar.");
    } finally {
      setBusy(false);
      finishBusy();
    }
  }

  async function publishOutgoing() {
    if (busy || publishing || !outgoingSelected.length) return;
    if (example) return notify("warning", "Modo demo. No se ha publicado nada en Instagram.");
    const body = new FormData();
    for (const slug of outgoingSelected) body.append("publish", slug);
    busyRef.current = true;
    setPublishing(true);
    setError("");
    try {
      const response = await fetch(endpoint, { method: "POST", body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return fail(data.error ||
          "No se pudo publicar en Instagram. No se ha dado por sincronizada ninguna historia; vuelve a comprobar la sincronización.");
      }
      const results: { slug: string; result: string }[] = Array.isArray(data.results) ? data.results : [];
      const done = results
        .filter(item => ["stories", "published", "already-synced"].includes(item.result))
        .map(item => item.slug);
      const failures = results.filter(item => !done.includes(item.slug));
      setOutgoing(outgoing.filter(story => !done.includes(story.slug)));
      setOutgoingSelected(outgoingSelected.filter(slug => !done.includes(slug)));
      if (done.length) {
        notify(failures.length ? "warning" : "success",
          "Historias sincronizadas con Instagram: " + done.length +
          " de " + outgoingSelected.length + ".");
      }
      if (failures.length) {
        const titles = new Map(outgoing.map(story => [story.slug, story.title]));
        fail(failures.map(item =>
          "«" + (titles.get(item.slug) ?? item.slug) + "»: " +
          (publishFailure[item.result] ?? "Instagram no completó la publicación") + ".",
        ).join(" "));
      }
    } catch {
      fail("Se perdió la conexión al publicar en Instagram. Comprueba @liberty_en_ruta antes de volver a intentarlo para evitar duplicados.");
    } finally {
      setPublishing(false);
      finishBusy();
    }
  }

  async function previewLink() {
    if (linkBusy || !link.trim()) return;
    if (example) return notify("warning", "Modo demo. No se ha importado nada.");
    const body = new FormData();
    body.set("action", "link-preview");
    body.set("link", link.trim());
    setLinkBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, { method: "POST", body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return fail(data.error || "No se pudo leer ese enlace de Instagram.");
      setReview(data);
      setSelected(data.items.map((item: InstagramPreview) => item.key));
      setPublicCheckFailed(false);
      setNotice("Publicación encontrada. Revísala y confirma si quieres añadirla a la web; no se ha importado todavía.");
    } catch {
      fail("Se perdió la conexión. Vuelve a pegar el enlace e inténtalo de nuevo.");
    } finally {
      setLinkBusy(false);
    }
  }

  useEffect(() => {
    const node = oauthDialog.current;
    if (!node) return;
    if (oauthOpen && !node.open) node.showModal();
    if (!oauthOpen && node.open) node.close();
  }, [oauthOpen]);

  /**
   * Official OAuth in a popup: the Instagram password is typed only on
   * instagram.com, never in Liberty (asking for it here would be unsafe and
   * against Meta's rules). Instagram returns the popup to /admin with
   * ?instagram=connected|error; the opener detects that same-origin return,
   * closes the popup and rechecks. If the popup is blocked, fall back to a
   * full-page navigation to the same official flow.
   */
  function openOfficialOAuth() {
    const popup = window.open(
      endpoint + "/connect", "liberty-instagram-oauth",
      "popup,width=520,height=720",
    );
    if (!popup) {
      window.location.assign(window.location.origin + endpoint + "/connect");
      return;
    }
    setOauthOpen(false);
    const timer = window.setInterval(() => {
      if (popup.closed) {
        window.clearInterval(timer);
        setRefresh(value => value + 1);
        return;
      }
      try {
        const url = new URL(popup.location.href);
        if (url.origin === window.location.origin &&
            url.searchParams.has("instagram")) {
          window.clearInterval(timer);
          popup.close();
          setRefresh(value => value + 1);
        }
      } catch {
        // Still on instagram.com: cross-origin, keep waiting.
      }
    }, 500);
  }

  const canPublish = connected && destination !== "disabled";

  return (
    <section aria-label="Novedades de Instagram" aria-busy={checking}
      className="mb-6 grid gap-3 rounded-xl bg-surface-container-low p-4 text-body-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-headline text-title-lg">@liberty_en_ruta</h2>
        <button tabIndex={0} type="button" className={control}
          disabled={busy || publishing || checking} onClick={() => setRefresh(value => value + 1)}>
          {checking ? "Revisando…" : "Comprobar de nuevo"}
        </button>
      </div>
      {notice && <p aria-live="polite">{notice}</p>}
      {publicCheckFailed && (
        <p>
          Instagram no ha permitido comprobar el perfil público ahora mismo
          (límite de consultas o bloqueo temporal). No se ha perdido nada:
          puedes revisar{" "}
          <a tabIndex={0} className="text-primary underline" href={profileUrl} target="_blank" rel="noreferrer">
            @liberty_en_ruta en Instagram
          </a>{" "}
          y volver a comprobarlo en unos minutos, o importar la publicación
          pegando su enlace aquí debajo, sin conectar la cuenta.
        </p>
      )}
      {!example && (
        <div className="grid gap-2">
          <label className="grid gap-1">
            <span className="text-label-lg">Importar por enlace (sin conectar Instagram)</span>
            <span>En Instagram, abre la publicación de @liberty_en_ruta, toca compartir y «Copiar enlace». Pégalo aquí y revísala antes de añadirla a la web.</span>
            <input tabIndex={0} type="url" inputMode="url" autoComplete="off"
              className="min-h-11 w-full rounded-md bg-surface-container-lowest px-3 py-2"
              placeholder="https://www.instagram.com/p/…"
              value={link} onChange={event => setLink(event.target.value)} />
          </label>
          <p>
            <button tabIndex={0} type="button" onClick={previewLink}
              disabled={!link.trim() || linkBusy || busy || publishing}
              className="rounded-full bg-primary px-5 py-3 text-label-lg text-on-primary disabled:opacity-50">
              {linkBusy ? "Leyendo publicación…" : "Ver publicación"}
            </button>
          </p>
        </div>
      )}
      {!example && (
        <p>
          <button tabIndex={0} type="button" onClick={() => setOauthOpen(true)}
            className="rounded-full bg-primary px-5 py-3 text-label-lg text-on-primary">
            Sincronizar con Instagram
          </button>
        </p>
      )}
      <dialog ref={oauthDialog} aria-labelledby="instagram-oauth-title"
        onClose={() => setOauthOpen(false)}
        className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-surface-container-lowest text-on-surface backdrop:bg-black/50">
        <div className="grid gap-4 p-gutter-lg text-body-md">
          <div className="flex items-start justify-between gap-3">
            <h2 id="instagram-oauth-title" className="font-headline text-title-lg">
              Conectar Instagram de forma segura
            </h2>
            <button tabIndex={0} type="button" className={control}
              onClick={() => setOauthOpen(false)}>Cerrar</button>
          </div>
          <ol className="grid list-decimal gap-1 pl-5">
            <li><strong>Liberty:</strong> ya has iniciado sesión en el panel con tu cuenta de Liberty.</li>
            <li><strong>Instagram:</strong> pulsa el botón y se abre la ventana oficial de Instagram para conectar @liberty_en_ruta. Son dos inicios de sesión distintos, en el mismo flujo.</li>
            <li>El permiso que devuelve Instagram se guarda <strong>cifrado en Supabase</strong> (nunca la contraseña) y se renueva solo, así no hay que conectar cada vez.</li>
          </ol>
          <p>
            La contraseña de Instagram <strong>nunca se escribe en Liberty</strong>.
            Se abre la ventana oficial de Instagram y allí, en instagram.com,
            la persona dueña de <strong>@liberty_en_ruta</strong> inicia sesión
            y acepta. Al terminar, la ventana vuelve sola a Liberty.
          </p>
          <p>
            Liberty solo recibe un permiso de Instagram para leer las
            publicaciones y, si se confirma en este panel, publicar. Conectar
            no publica nada por sorpresa: cada importación y cada publicación
            se preguntan antes aquí.
          </p>
          <div className="grid gap-2 rounded-md bg-surface-container-low p-3">
            <p><strong>Instagram → web:</strong> {review?.items.length ?? 0} publicaciones por revisar
              {publicCheckFailed ? " (la comprobación automática está limitada ahora; usa importar por enlace)" : ""}.
              Se traen fotos enteras sin recorte, texto y fecha; la ubicación
              solo si Instagram la muestra, sin coordenadas inventadas.</p>
            <p><strong>Web → Instagram:</strong> {outgoing.length} historias por revisar.
              Se envían fotos enteras con título, texto, fecha y lugar en el
              pie; solo tras confirmarlas en la lista de abajo.</p>
            <p>
              <button tabIndex={0} type="button" className={control}
                disabled={checking}
                onClick={() => { setOauthOpen(false); setRefresh(value => value + 1); }}>
                {checking ? "Comprobando…" : "Comprobar ambas direcciones"}
              </button>
            </p>
          </div>
          {connected ? (
            <div className="grid gap-2">
              <p>Instagram ya está conectado. El token está cifrado en Supabase y se renueva automáticamente; sincronizar no pide la contraseña otra vez.</p>
              <p>
                <button tabIndex={0} type="button" className={control}
                  onClick={async () => {
                    const body = new FormData();
                    body.set("action", "disconnect");
                    const response = await fetch(endpoint, { method: "POST", body });
                    if (response.ok) {
                      setConnected(false);
                      setOauthOpen(false);
                      notify("success", "Instagram desconectado. No se ha borrado ninguna historia.");
                      setRefresh(value => value + 1);
                    } else {
                      fail("No se pudo desconectar Instagram.");
                    }
                  }}>
                  Desconectar Instagram
                </button>
              </p>
            </div>
          ) : connectAvailable ? (
            <p>
              <button tabIndex={0} type="button" onClick={openOfficialOAuth}
                className="rounded-full bg-primary px-5 py-3 text-label-lg text-on-primary">
                Abrir ventana oficial de Instagram
              </button>
            </p>
          ) : (
            <p>
              Todavía falta la configuración única de la app de Meta (pasos
              opcionales de abajo) para que Instagram permita abrir esa
              ventana. Mientras tanto, puedes actualizar la web pegando el
              enlace de cada publicación, sin contraseña y sin conectar la
              cuenta.
            </p>
          )}
        </div>
      </dialog>
      {outgoingError && (
        <p role="alert" className="text-error">
          No se pudo revisar qué historias de la web faltan en Instagram, así que no se
          ofrecerá publicar ninguna en esta visita. Puedes seguir utilizando el panel y
          volver a comprobar la sincronización.
        </p>
      )}
      {connectAvailable && !example && (!review || source === "public") && (
        <div className="grid gap-2">
          {source === "public" && (
            <p>La comprobación pública no necesita conectar la cuenta. Conectarla solo añade las Stories y la publicación automática en Instagram.</p>
          )}
          <p>
            <a ref={connectLink} tabIndex={0} href={endpoint + "/connect"} className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 py-2 text-label-lg text-on-primary">
              Aceptar y conectar Instagram
            </a>
          </p>
        </div>
      )}
      {setupNeeded && !example && (!review || source === "public") && (
        <div className="grid gap-3">
          {/* Optional technical setup: deliberately a quiet secondary
              action so publishing on the web stays the main task. */}
          <p>
            <button tabIndex={0} type="button" aria-expanded={showSetup} aria-controls="instagram-setup-steps"
              onClick={() => setShowSetup(value => !value)}
              className="min-h-11 text-label-lg text-primary underline">
              {showSetup ? "Ocultar pasos" : "Ver pasos de configuración (opcional)"}
            </button>
          </p>
          {showSetup && (
            <div id="instagram-setup-steps" className="grid gap-3 rounded-md bg-surface-container-lowest p-4">
              <p><strong>Configuración única de Meta y Vercel, solo cuando quieras conectar Instagram.</strong> No es necesaria para publicar en la web ni para detectar publicaciones nuevas de Instagram. No compartas el secreto de la app por chat ni por correo: se pega solo en Vercel.</p>
              <ol className="grid list-decimal gap-2 pl-5">
                <li>
                  En <a tabIndex={0} className="text-primary underline" href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">Meta for Developers</a>,
                  crea una app de tipo <strong>Business</strong> y añade el producto <strong>Instagram API with Instagram Login</strong>.
                </li>
                <li>
                  En la configuración de Instagram Login, registra esta URI de redirección exacta:
                  <code className="mt-1 block break-all rounded bg-surface-container-low p-2">https://www.libertyenruta.com/api/admin/instagram/connect</code>
                  La autorización pedirá <code>instagram_business_basic</code> e <code>instagram_business_content_publish</code>.
                  Si la app sigue en modo desarrollo, añade <strong>@liberty_en_ruta</strong> como cuenta de prueba de Instagram y acepta la invitación desde esa cuenta.
                </li>
                <li>Copia el <strong>Instagram App ID</strong> y el <strong>Instagram App Secret</strong> de la app de Meta.</li>
                <li>
                  En <a tabIndex={0} className="text-primary underline" href="https://vercel.com/juanmas-projects-0ed060b8/liberty-en-ruta/settings/environment-variables" target="_blank" rel="noreferrer">Vercel, proyecto liberty-en-ruta, Environment Variables</a>,
                  crea en <strong>Production</strong> <code>INSTAGRAM_APP_ID</code> e <code>INSTAGRAM_APP_SECRET</code> con esos dos valores.
                </li>
                <li>Redespliega Production en Vercel: las variables nuevas no entran en vigor hasta el redespliegue.</li>
                <li>
                  Vuelve a este panel y pulsa <strong>Comprobar de nuevo</strong>. Este aviso cambiará por el botón
                  <strong> Aceptar y conectar Instagram</strong>; autoriza exactamente <strong>@liberty_en_ruta</strong>.
                  La web guardará el token cifrado y lo renovará automáticamente. Conectar no publica nada.
                </li>
              </ol>
            </div>
          )}
        </div>
      )}
      {review?.truncated && <p>Solo se han podido revisar las primeras páginas de Instagram.</p>}
      {Boolean(review?.skipped) && <p>Se han omitido {review?.skipped} entradas con vídeo, imágenes inaccesibles o álbumes incompatibles.</p>}
      {review && review.items.length > 0 && <>
        <p>Hay publicaciones en Instagram que no están en la web. ¿Quieres actualizarla? Se publicarán las que selecciones, sin modificar las anteriores. Las Stories seguirán en la web al caducar en Instagram.</p>
        <p>Puedes elegir hasta diez por envío. Podrás completar la ubicación después.</p>
        <div className="grid min-w-0 gap-3 max-h-[50dvh] overflow-y-auto p-1">
          {review.items.map(item => (
            <label key={item.key} className="flex items-start gap-3 rounded-md bg-surface-container-lowest p-3">
              <input tabIndex={0} type="checkbox" className="mt-1 size-5 shrink-0 accent-primary" checked={selected.includes(item.key)}
                disabled={busy || publishing || (selected.length >= 10 && !selected.includes(item.key))}
                onChange={event => setSelected(event.target.checked ? [...selected, item.key] : selected.filter(key => key !== item.key))} />
              <span className="grid min-w-0 flex-1 gap-2 [overflow-wrap:anywhere]">
                <span className="text-label-lg">{item.kind} · {item.publishedAt.slice(0, 10)} · {item.images.length} {item.images.length === 1 ? "foto" : "fotos"}{item.location ? " · 📍 " + item.location : ""}</span>
                <strong>{item.title}</strong>
                {item.summary !== item.title && <span className="whitespace-pre-line">{item.summary}</span>}
                <span className="flex flex-wrap gap-2">
                  {item.images.map((src, index) => <Image key={src} src={src} width={100} height={120} unoptimized
                    referrerPolicy="no-referrer" alt={"Foto " + (index + 1) + " de " + item.title} className="rounded-md object-contain bg-surface-container" />)}
                </span>
              </span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <button tabIndex={0} type="button" onClick={confirm} disabled={!selected.length || busy || publishing}
            className="rounded-full bg-primary px-5 py-3 text-label-lg text-on-primary disabled:opacity-50">
            {busy ? "Esperando confirmación…" : "Importar selección (" + selected.length + ")"}
          </button>
          <button tabIndex={0} type="button" className={control} disabled={busy || publishing} onClick={() => {
            setReview({ ...review, items: [] });
            setError("");
            setNotice("No se ha importado nada de esta selección.");
          }}>Ahora no</button>
        </div>
      </>}
      {outgoing.length > 0 && <>
        <p>
          Hay contenido en la web que no está en Instagram.{" "}
          {example
            ? "Modo demo: se muestra la pregunta, pero no se publicará nada en Instagram."
            : canPublish
            ? "¿Quieres publicarlas en @liberty_en_ruta" +
              (destination === "stories" ? " como Stories" : " en el feed") +
              "? Solo se publicarán las que selecciones y confirmes."
            : connected
              ? "La publicación en Instagram está desactivada en la configuración, así que de momento seguirán solo en la web. Puedes seguir utilizando el panel con normalidad."
              : "Para publicarlas en Instagram primero hay que conectar @liberty_en_ruta" +
                (connectAvailable ? " con el botón de arriba." : " (configuración única de Meta y Vercel, en los pasos de arriba).") +
                " Mientras tanto seguirán solo en la web y puedes seguir utilizando el panel con normalidad."}
        </p>
        <p>Puedes elegir hasta tres por envío.</p>
        <div className="grid min-w-0 gap-3 max-h-[50dvh] overflow-y-auto p-1">
          {outgoing.map(story => (
            <label key={story.slug} className="flex items-start gap-3 rounded-md bg-surface-container-lowest p-3">
              <input tabIndex={0} type="checkbox" className="mt-1 size-5 shrink-0 accent-primary"
                checked={outgoingSelected.includes(story.slug)}
                disabled={busy || publishing || (outgoingSelected.length >= 3 && !outgoingSelected.includes(story.slug))}
                onChange={event => setOutgoingSelected(event.target.checked
                  ? [...outgoingSelected, story.slug]
                  : outgoingSelected.filter(slug => slug !== story.slug))} />
              <span className="grid min-w-0 flex-1 gap-2 [overflow-wrap:anywhere]">
                <span className="text-label-lg">{story.kind === "portada" ? "Foto de portada subida en la web" : "Historia web"} · {story.publishedAt.slice(0, 10)} · {story.photoCount} {story.photoCount === 1 ? "foto" : "fotos"}{story.location ? " · 📍 " + story.location + (story.region ? ", " + story.region : "") : ""}</span>
                <strong>{story.title}</strong>
                {story.summary && story.summary !== story.title && <span className="whitespace-pre-line">{story.summary}</span>}
                {story.image && <span className="flex flex-wrap gap-2">
                  <Image src={story.image} width={100} height={120} unoptimized={!isOptimizablePhotoUrl(story.image)} sizes="100px"
                    alt={"Foto de " + story.title} className="rounded-md object-contain bg-surface-container" />
                </span>}
              </span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          {canPublish && (
            <button tabIndex={0} type="button" onClick={publishOutgoing}
              disabled={!outgoingSelected.length || busy || publishing}
              className="rounded-full bg-primary px-5 py-3 text-label-lg text-on-primary disabled:opacity-50">
              {publishing ? "Publicando en Instagram…" : "Publicar en Instagram (" + outgoingSelected.length + ")"}
            </button>
          )}
          <button tabIndex={0} type="button" className={control} disabled={busy || publishing} onClick={() => {
            setOutgoing([]);
            setOutgoingSelected([]);
            setError("");
            setNotice("No se ha publicado nada en Instagram. Se volverá a revisar al entrar en la parte privada.");
          }}>Dejarlo para luego</button>
        </div>
      </>}
      {error && <p role="alert" className="text-error">{error}</p>}
      {dialog}
    </section>
  );
}
