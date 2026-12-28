"use client";

import { useEffect, useRef, useState } from "react";
import { showToast } from "@/components/Toast";

const endpoint = "/api/admin/instagram/setup";
const field = "min-h-11 w-full rounded-md bg-surface-container-low px-3 py-2 text-body-md";
const primary = "inline-flex min-h-11 items-center rounded-full bg-primary px-5 py-2 text-label-lg text-on-primary disabled:opacity-50";
const quiet = "min-h-11 px-2 py-2 text-label-lg text-primary underline disabled:opacity-50";

type Status = { configured: boolean; source: "env" | "stored" | null; redirectUri: string };

/**
 * Guided setup dialog: Meta app -> paste App ID/Secret (stored encrypted
 * server-side, never shown again) -> authorize @liberty_en_ruta, either by
 * the normal redirect or by pasting the OAuth code / return URL here when
 * the redirect does not come back. Nothing is published by connecting.
 */
export default function InstagramSetupAssistant({ onConnected }: { onConnected: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [status, setStatus] = useState<Status | null>(null);
  const [appId, setAppId] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);

  async function loadStatus() {
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        setStatus(data as Status);
        if (data.configured) setStep(3);
      } else {
        setError(data.error || "No se pudo consultar la configuración.");
      }
    } catch {
      setError("No se pudo consultar la configuración.");
    }
  }

  function start() {
    setError("");
    setStep(1);
    setOpen(true);
    void loadStatus();
  }

  async function post(form: FormData) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, { method: "POST", body: form });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "No se pudo completar el paso.");
      return data as Record<string, unknown>;
    } finally {
      setBusy(false);
    }
  }

  async function saveCredentials() {
    const form = new FormData();
    form.set("action", "save-credentials");
    form.set("appId", appId.trim());
    form.set("appSecret", appSecret.trim());
    try {
      await post(form);
      setAppSecret("");
      setStatus(current => current ? { ...current, configured: true, source: "stored" } : current);
      setStep(3);
      showToast("success", "Credenciales guardadas cifradas. Falta autorizar @liberty_en_ruta.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudieron guardar.");
    }
  }

  async function exchangeCode() {
    const form = new FormData();
    form.set("action", "exchange-code");
    form.set("code", code.trim());
    try {
      await post(form);
      setCode("");
      setOpen(false);
      showToast("success", "Instagram conectado. Conectar no publica nada; la sincronización preguntará antes.");
      onConnected();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Instagram no aceptó el código.");
    }
  }

  const redirectUri = status?.redirectUri ?? "https://www.libertyenruta.com/api/admin/instagram/connect";

  return (
    <>
      <button tabIndex={0} type="button" onClick={start} className={primary}>
        Configurar Instagram con el asistente
      </button>
      <dialog ref={dialog} aria-labelledby="instagram-assistant-title"
        onClose={() => setOpen(false)}
        className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-surface-container-lowest text-on-surface backdrop:bg-black/50">
        <div className="grid gap-4 p-gutter-lg text-body-md">
          <div className="flex items-start justify-between gap-3">
            <h2 id="instagram-assistant-title" className="font-headline text-title-lg">
              Asistente de Instagram · paso {step} de 3
            </h2>
            <button tabIndex={0} type="button" className={quiet} onClick={() => setOpen(false)}>Cerrar</button>
          </div>

          {step === 1 && (
            <div className="grid gap-3">
              <p>En <a tabIndex={0} className="text-primary underline" href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">Meta for Developers</a> crea una app <strong>Business</strong> y añade <strong>Instagram API with Instagram Login</strong>. Si la app está en modo desarrollo, añade <strong>@liberty_en_ruta</strong> como cuenta de prueba y acepta la invitación desde esa cuenta.</p>
              <p>Registra esta URI de redirección exacta:</p>
              <code className="block break-all rounded bg-surface-container-low p-2">{redirectUri}</code>
              <div className="flex flex-wrap gap-3">
                <button tabIndex={0} type="button" className={quiet}
                  onClick={() => { void navigator.clipboard?.writeText(redirectUri); showToast("success", "URI copiada."); }}>
                  Copiar URI
                </button>
                <button tabIndex={0} type="button" className={primary} onClick={() => setStep(2)}>
                  Ya está, seguir
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-3">
              <p>Pega el <strong>Instagram App ID</strong> y el <strong>App Secret</strong> de la app de Meta. Se guardan cifrados en el servidor, no se vuelven a mostrar y no hay que pegarlos en Vercel ni enviarlos por chat o correo.</p>
              {status?.source === "env" && <p>Ya hay credenciales en Vercel; puedes saltar este paso.</p>}
              <label className="grid gap-1">
                <span className="text-label-lg">Instagram App ID</span>
                <input tabIndex={0} className={field} inputMode="numeric" autoComplete="off"
                  value={appId} onChange={event => setAppId(event.target.value)} placeholder="Solo números" />
              </label>
              <label className="grid gap-1">
                <span className="text-label-lg">Instagram App Secret</span>
                <input tabIndex={0} className={field} type="password" autoComplete="off"
                  value={appSecret} onChange={event => setAppSecret(event.target.value)} placeholder="Se guarda cifrado" />
              </label>
              <div className="flex flex-wrap gap-3">
                <button tabIndex={0} type="button" className={primary} disabled={busy || !appId.trim() || !appSecret.trim()}
                  onClick={() => void saveCredentials()}>
                  {busy ? "Guardando…" : "Guardar cifrado y seguir"}
                </button>
                {status?.configured && (
                  <button tabIndex={0} type="button" className={quiet} onClick={() => setStep(3)}>Ya estaba configurado</button>
                )}
                <button tabIndex={0} type="button" className={quiet} onClick={() => setStep(1)}>Atrás</button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-3">
              <p>Autoriza exactamente <strong>@liberty_en_ruta</strong>. Conectar no publica nada: la sincronización seguirá preguntando antes de importar o publicar.</p>
              <p>
                <a tabIndex={0} href="/api/admin/instagram/connect" className={primary}>
                  Aceptar y conectar Instagram
                </a>
              </p>
              <p>¿La autorización no volvió sola a la web? Pega aquí el <strong>código OAuth</strong> o la URL completa de vuelta y lo canjeamos en este diálogo. El código caduca en minutos y es de un solo uso.</p>
              <label className="grid gap-1">
                <span className="text-label-lg">Código OAuth o URL de vuelta</span>
                <input tabIndex={0} className={field} autoComplete="off"
                  value={code} onChange={event => setCode(event.target.value)} placeholder="Pega el código o la URL" />
              </label>
              <div className="flex flex-wrap gap-3">
                <button tabIndex={0} type="button" className={primary} disabled={busy || !code.trim()}
                  onClick={() => void exchangeCode()}>
                  {busy ? "Conectando…" : "Conectar con este código"}
                </button>
                <button tabIndex={0} type="button" className={quiet} onClick={() => setStep(2)}>Atrás</button>
              </div>
            </div>
          )}

          {error && <p role="alert" className="text-error">{error}</p>}
        </div>
      </dialog>
    </>
  );
}
