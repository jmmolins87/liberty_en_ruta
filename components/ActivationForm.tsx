"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import logo from "@/resources/liberty.png";
import { memberEmail } from "@/lib/features";
import PasswordInput from "@/components/PasswordInput";

const primary = "inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 py-3 text-label-lg text-on-primary hover:bg-primary-container disabled:opacity-80";
const input = "mt-2 block w-full min-w-0 rounded-md border border-outline bg-surface p-3 text-base font-normal";

export default function ActivationForm({ onReturn }: { onReturn: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const code = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"request" | "activate" | "done">("request");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");

  useEffect(() => {
    const element = dialog.current;
    // Sin registro, el modal del regalo se abre solo la primera vez en este
    // navegador; después queda el botón «Activar mi regalo» para reabrirlo.
    let seen = false;
    try {
      seen = window.localStorage.getItem("liberty-gift-modal-seen") === "1";
      if (!seen) window.localStorage.setItem("liberty-gift-modal-seen", "1");
    } catch { /* Sin almacenamiento local se muestra como hasta ahora. */ }
    if (!seen) element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (step === "activate") code.current?.focus();
  }, [step]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = new FormData(event.currentTarget);
    if (step === "activate" && body.get("password") !== body.get("confirm")) {
      return setError("Las contraseñas no coinciden.");
    }
    body.set("action", step);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/activate", { method: "POST", body });
      const result = await response.json();
      if (!response.ok || !result.ok) return setError(result.error || "No se pudo completar la activación.");
      if (step === "activate") setEmail("");
      setStep(step === "request" ? "activate" : "done");
    } catch {
      setError("Comprueba tu conexión e inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button tabIndex={0} type="button" className="mt-4 min-h-11 text-label-lg text-primary underline" onClick={() => dialog.current?.showModal()}>
        Activar mi regalo
      </button>
      <dialog ref={dialog} aria-labelledby="gift-title" onClose={() => {
        if (step !== "done" && !dialog.current?.open) onReturn();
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
            <p role="status" className="my-5">Cuenta activada. A partir de ahora, entra con <strong className="whitespace-nowrap">{memberEmail}</strong> y la contraseña que acabas de elegir. Al entrar verás un tutorial rápido de la membresía.</p>
            <p className="mb-5 text-body-md">
              ¿Quieres conectar <strong>@liberty_en_ruta</strong>? Al publicar aquí se añadirá como historia de Instagram,
              y cuando haya publicaciones nuevas en Instagram la web te preguntará si quieres actualizarla.
            </p>
            <div className="grid gap-3">
              <a tabIndex={0} href="/admin" className={primary + " w-full"} onClick={() => {
                try { window.localStorage.setItem("liberty-instagram-connect", "1"); } catch { /* El panel volverá a preguntar. */ }
              }}>Sí, entrar y conectar Instagram</a>
              <a tabIndex={0} href="/admin" className="inline-flex min-h-11 items-center justify-center text-label-lg text-primary underline" onClick={() => {
                try { window.localStorage.removeItem("liberty-instagram-connect"); } catch { /* Sin almacenamiento local. */ }
              }}>Iniciar sesión</a>
            </div>
          </>
        ) : (
          <form key={step} onSubmit={submit} method="post" action="/api/admin/activate" encType="multipart/form-data" className="mt-4 grid gap-4 text-left">
            {step === "request" ? (
              <>
                <p>Guarda aquí tus fotos y los recuerdos de cada viaje. Para empezar, escribe el correo al que va dirigido el regalo.</p>
                <p className="text-body-md text-on-surface-variant">Te enviaremos un código. Después podrás elegir tu contraseña.</p>
                <label className="text-label-lg">Tu correo personal
                  <input className={input} name="email" type="email" required autoComplete="email" maxLength={254}
                    value={email} onChange={event => setEmail(event.target.value)} />
                </label>
              </>
            ) : (
              <>
                <p className="text-body-md">Si el correo coincide con la invitación, recibirás un código de seis cifras. Úsalo aquí en los próximos 10 minutos.</p>
                <label className="text-label-lg">Código de activación
                  <input ref={code} name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
                    className={input + " text-center tracking-[0.4em]"} />
                </label>
                <input type="hidden" name="username" value={memberEmail} autoComplete="username" />
                <label className="text-label-lg">Nueva contraseña
                  <PasswordInput name="password" className={input} required autoComplete="new-password" minLength={12} maxLength={128} aria-describedby="gift-help" />
                </label>
                <p className="text-body-md text-on-surface-variant" id="gift-help">Usa entre 12 y 128 caracteres.</p>
                <label className="text-label-lg">Repite la contraseña
                  <PasswordInput name="confirm" className={input} required autoComplete="new-password" minLength={12} maxLength={128} />
                </label>
              </>
            )}
            {error && <p role="alert" className="text-error">{error}</p>}
            <button tabIndex={0} type="submit" className={primary} disabled={busy}>
              {busy ? "Un momento…" : step === "request" ? "Enviar código" : "Activar mi cuenta"}
            </button>
            {step === "activate" && <button tabIndex={0} type="button" disabled={busy} className="min-h-11 text-label-lg text-primary underline"
              onClick={() => { setError(""); setStep("request"); }}>Revisar el correo o pedir otro código</button>}
          </form>
        )}
        {step !== "done" && (
          <button tabIndex={0} type="button" disabled={busy} className="mt-2 min-h-11 text-label-lg text-primary underline" onClick={() => dialog.current?.close()}>
            Volver al acceso
          </button>
        )}
      </dialog>
    </>
  );
}
