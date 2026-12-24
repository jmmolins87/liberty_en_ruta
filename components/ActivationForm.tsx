"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Image from "next/image";
import logo from "@/resources/liberty.png";
import { memberEmail } from "@/lib/features";
import PasswordInput from "@/components/PasswordInput";
import { addRecaptcha, RecaptchaNotice } from "@/components/Recaptcha";

const primary = "inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 py-3 text-label-lg text-on-primary hover:bg-primary-container disabled:opacity-80";
const input = "mt-2 block w-full min-w-0 rounded-md border border-outline bg-surface p-3 text-base font-normal";
const seenKey = "liberty-gift-modal-seen";
const resumeKey = "liberty-activation-resume";
const resumeLifetime = 10 * 60_000;

function markSeen() {
  try { window.localStorage.setItem(seenKey, "1"); } catch { /* Sin almacenamiento local. */ }
}

function saveResume(email: string) {
  try {
    window.localStorage.setItem(resumeKey, JSON.stringify({ email, at: Date.now() }));
  } catch { /* Sin almacenamiento local se sigue como hasta ahora. */ }
}

function clearResume() {
  try { window.localStorage.removeItem(resumeKey); } catch { /* Sin almacenamiento local. */ }
}

function openDialog(element: HTMLDialogElement | null) {
  try {
    if (element && !element.open) element.showModal();
  } catch { /* Ya abierto o sin soporte: queda el botón «Activar mi regalo». */ }
}

function closeDialog(element: HTMLDialogElement | null) {
  try {
    if (element?.open) element.close();
  } catch { /* Ya cerrado. */ }
}

function readResume() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(resumeKey) ?? "null") as { email?: unknown; at?: unknown } | null;
    if (typeof saved?.email === "string" && typeof saved.at === "number" &&
        Date.now() - saved.at < resumeLifetime) return saved.email;
    if (saved) clearResume();
  } catch { /* Dato ilegible: se empieza de nuevo. */ }
  return null;
}

const subscribeOnce = () => () => {};

export default function ActivationForm({ onReturn, siteKey }: { onReturn: () => void; siteKey?: string }) {
  const resumedEmail = useSyncExternalStore(subscribeOnce, readResume, () => null);
  const dialog = useRef<HTMLDialogElement>(null);
  const code = useRef<HTMLInputElement>(null);
  const errorBox = useRef<HTMLParagraphElement>(null);
  const suppressSeen = useRef(false);
  const [stepOverride, setStep] = useState<"request" | "activate" | "done" | null>(null);
  const step = stepOverride ?? (resumedEmail ? "activate" : "request");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [typedEmail, setEmail] = useState<string | null>(null);
  const email = typedEmail ?? resumedEmail ?? "";
  const [instagramAvailable, setInstagramAvailable] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    // A code was already requested in this browser: resume exactly where
    // she left off, even after a reload or closing the tab, while the code
    // is still within its ten minutes.
    if (resumedEmail) {
      openDialog(element);
    } else {
      // Sin registro, el modal del regalo se abre solo la primera vez en
      // este navegador; después queda el botón «Activar mi regalo». It is
      // only marked as seen once she actually closes or completes it, so
      // a reload while it is open shows it again instead of losing it.
      let seen = false;
      try { seen = window.localStorage.getItem(seenKey) === "1"; } catch { /* Se muestra. */ }
      if (!seen) openDialog(element);
    }
    return () => {
      // Unmounting is not her closing the gift: do not mark it as seen.
      suppressSeen.current = true;
      closeDialog(element);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al montar: reanudar o abrir el regalo
  }, []);

  useEffect(() => {
    if (step === "activate") code.current?.focus();
  }, [step]);

  useEffect(() => {
    if (error) errorBox.current?.focus();
  }, [error]);

  useEffect(() => {
    if (step !== "done") return;
    // Only offer connecting Instagram when it is actually configured; the
    // activation response has already signed her in, so this check works.
    const controller = new AbortController();
    fetch("/api/admin/instagram", { cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (data?.connectAvailable) setInstagramAvailable(true); })
      .catch(() => { /* Sin conexión a Instagram se oculta la opción. */ });
    return () => controller.abort();
  }, [step]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = new FormData(event.currentTarget);
    const submittedEmail = email.trim();
    if (step === "request") {
      body.set("email", submittedEmail);
      setEmail(submittedEmail);
    }
    if (step === "activate") {
      body.set("code", String(body.get("code") ?? "").replace(/\D/g, ""));
      const password = String(body.get("password") ?? "").trim();
      const confirm = String(body.get("confirm") ?? "").trim();
      if (password !== confirm) return setError("Las contraseñas no coinciden.");
      body.set("password", password);
      body.set("confirm", confirm);
    }
    body.set("action", step);
    setBusy(true);
    setError("");
    try {
      if (!await addRecaptcha(body, siteKey, "ACTIVATE")) {
        return setError("No se pudo cargar la verificación de seguridad. Comprueba tu conexión, desactiva bloqueadores para esta web e inténtalo de nuevo.");
      }
      const response = await fetch("/api/admin/activate", { method: "POST", body });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) return setError(result.error || "No se pudo completar la activación.");
      if (step === "request") {
        saveResume(submittedEmail);
        setStep("activate");
      } else {
        clearResume();
        markSeen();
        try {
          window.sessionStorage.setItem("liberty-member-tutorial-force", "1");
          window.localStorage.removeItem("liberty-instagram-connect");
        } catch { /* El tutorial también se versiona por clave. */ }
        setStep("done");
      }
    } catch {
      setError("Comprueba tu conexión e inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button tabIndex={0} type="button" className="mt-4 min-h-11 text-label-lg text-primary underline" onClick={() => openDialog(dialog.current)}>
        Activar mi regalo
      </button>
      <dialog ref={dialog} aria-labelledby="gift-title" onClose={() => {
        if (suppressSeen.current) {
          suppressSeen.current = false;
          return;
        }
        markSeen();
        if (step !== "done") onReturn();
      }} onCancel={event => {
        if (busy) event.preventDefault();
        else if (step === "done") window.location.replace("/admin");
      }} className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl bg-surface-container-lowest p-6 text-center text-on-surface shadow-xl backdrop:bg-black/45 backdrop:backdrop-blur-md">
        {step !== "activate" && <Image src={logo} width={72} height={72} alt="" className="mx-auto mb-3 rounded-full" />}
        <h2 id="gift-title" className="font-headline text-headline-lg-mobile md:text-headline-lg">
          {step === "request" ? "Este diario es para ti" : step === "activate" ? "Activa tu diario" : "¡Tu diario está listo!"}
        </h2>
        {step === "done" ? (
          <>
            <p role="status" className="my-5">Cuenta activada y sesión iniciada en este navegador. A partir de ahora, entra con <strong className="whitespace-nowrap">{memberEmail}</strong> y la contraseña que acabas de elegir. Al entrar verás un tutorial rápido de la membresía.</p>
            <div className="grid gap-3">
              <a tabIndex={0} href="/admin" className={primary + " w-full"}>Entrar a mi diario</a>
              {instagramAvailable && (
                <>
                  <p className="text-body-md">
                    Si quieres, también puedes conectar <strong>@liberty_en_ruta</strong>: al publicar aquí se añadirá
                    como historia de Instagram, y cuando haya publicaciones nuevas en Instagram la web te preguntará
                    si quieres actualizarla.
                  </p>
                  <a tabIndex={0} href="/api/admin/instagram/connect" className="inline-flex min-h-11 items-center justify-center text-label-lg text-primary underline">
                    Conectar Instagram (opcional)
                  </a>
                </>
              )}
            </div>
          </>
        ) : (
          <form key={step} onSubmit={submit} method="post" action="/api/admin/activate" encType="multipart/form-data" className="mt-4 grid gap-4 text-left">
            {step === "request" ? (
              <>
                <p>Guarda aquí tus fotos y los recuerdos de cada viaje. Para empezar, escribe el correo al que va dirigido el regalo.</p>
                <p className="text-body-md text-on-surface-variant">Te enviaremos un código a ese correo. Después podrás elegir tu contraseña en este mismo navegador.</p>
                <label className="text-label-lg">Tu correo personal
                  <input className={input} name="email" type="email" required autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254}
                    value={email} onChange={event => setEmail(event.target.value)} />
                </label>
              </>
            ) : (
              <>
                <p className="text-body-md">
                  Si <strong className="break-all">{email}</strong> coincide con la invitación, recibirás un código de
                  seis cifras en ese correo. Revisa también la carpeta de spam o promociones.
                </p>
                <p className="text-body-md text-on-surface-variant">
                  Escribe el código aquí, en este mismo navegador, en los próximos 10 minutos. Si recargas la página
                  volverás a este paso. Si acabas de pedirlo, espera un minuto antes de pedir otro: el código
                  anterior seguirá valiendo.
                </p>
                <label className="text-label-lg">Código de activación
                  <input ref={code} name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={12}
                    onChange={event => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, "").slice(0, 6); }}
                    className={input + " text-center tracking-[0.4em]"} />
                </label>
                <input type="hidden" name="username" value={memberEmail} autoComplete="username" />
                <label className="text-label-lg">Nueva contraseña
                  <PasswordInput name="password" className={input} required autoComplete="new-password" minLength={12} maxLength={128} aria-describedby="gift-help" />
                </label>
                <p className="text-body-md text-on-surface-variant" id="gift-help">Usa entre 12 y 128 caracteres. Los espacios al principio y al final no cuentan.</p>
                <label className="text-label-lg">Repite la contraseña
                  <PasswordInput name="confirm" className={input} required autoComplete="new-password" minLength={12} maxLength={128} />
                </label>
              </>
            )}
            {error && <p ref={errorBox} tabIndex={-1} role="alert" className="text-error">{error}</p>}
            <button tabIndex={0} type="submit" className={primary} disabled={busy}>
              {busy ? "Un momento…" : step === "request" ? "Enviar código" : "Activar mi cuenta"}
            </button>
            {siteKey && <RecaptchaNotice />}
            {step === "activate" && <button tabIndex={0} type="button" disabled={busy} className="min-h-11 text-label-lg text-primary underline"
              onClick={() => { setError(""); clearResume(); setStep("request"); }}>Revisar el correo o pedir otro código</button>}
          </form>
        )}
        {step !== "done" && (
          <button tabIndex={0} type="button" disabled={busy} className="mt-2 min-h-11 text-label-lg text-primary underline" onClick={() => { markSeen(); closeDialog(dialog.current); }}>
            Volver al acceso
          </button>
        )}
      </dialog>
    </>
  );
}
