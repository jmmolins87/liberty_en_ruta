"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import PasswordInput from "@/components/PasswordInput";
import { memberEmail } from "@/lib/features";

const tokenKey = "liberty-recovery-token";

export default function RecoveryForm({ action }: { action: "request" | "reset" }) {
  const token = useRef("");
  const errorBox = useRef<HTMLParagraphElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const reset = action === "reset";

  useEffect(() => {
    if (!reset) return;
    if (window.location.hash) {
      token.current = window.location.hash.slice(1);
      window.history.replaceState(window.history.state, "", window.location.pathname);
      // Keep the token for this tab only, so reloading the page (the hash
      // is already stripped) does not lose the one-use link.
      try { window.sessionStorage.setItem(tokenKey, token.current); } catch { /* Solo en memoria. */ }
    } else {
      try { token.current = window.sessionStorage.getItem(tokenKey) ?? ""; } catch { /* Sin almacenamiento. */ }
    }
  }, [reset]);

  useEffect(() => {
    if (error) errorBox.current?.focus();
  }, [error]);

  function forgetToken() {
    token.current = "";
    try { window.sessionStorage.removeItem(tokenKey); } catch { /* Sin almacenamiento. */ }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = new FormData(event.currentTarget);
    if (reset) {
      if (!token.current) return setError("Abre el enlace que recibiste por correo o solicita uno nuevo.");
      const password = String(body.get("password") ?? "").trim();
      const confirm = String(body.get("confirm") ?? "").trim();
      if (password !== confirm) return setError("Las contraseñas no coinciden.");
      body.set("password", password);
      body.set("confirm", confirm);
      body.set("token", token.current);
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/recovery", { method: "POST", body });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        const message = result.error || "Inténtalo de nuevo más tarde.";
        // A dead link will stay dead after a reload; do not keep resuming it.
        if (reset && response.status === 400 && /caducado|ya no es válido/.test(message)) forgetToken();
        return setError(message);
      }
      forgetToken();
      setDone(true);
    } catch {
      setError("No se pudo contactar con el servidor. Comprueba tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  if (done) return (
    <div className="mt-4 grid gap-3">
      <p role="status" className="text-body-md text-secondary">
        {reset ? "Contraseña actualizada. Vuelve a entrar con tu nueva contraseña."
          : `Revisa ${memberEmail} y el correo personal vinculado a la cuenta, también la carpeta de spam. El enlace caduca en un máximo de 15 minutos.`}
      </p>
      {reset && (
        <p>
          <a tabIndex={0} href="/admin" className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 py-2 text-label-lg text-on-primary">
            Iniciar sesión
          </a>
        </p>
      )}
    </div>
  );
  return (
    <form method="post" action="/api/admin/recovery" encType="multipart/form-data" onSubmit={submit} className="mt-4 grid gap-4">
      <input type="hidden" name="action" value={action} />
      {reset ? (
        <>
          <p id="password-hint" className="text-body-md text-on-surface-variant">
            Usa entre 12 y 128 caracteres. Los espacios al principio y al final no cuentan.
          </p>
          {/* Lets the password manager file the new password under the account. */}
          <input type="hidden" name="username" value={memberEmail} autoComplete="username" />
          {["password", "confirm"].map(name => (
            <label key={name} className="block min-w-0 text-label-lg">
              {name === "password" ? "Nueva contraseña" : "Repite la contraseña"}
              <PasswordInput name={name} autoComplete="new-password" required minLength={12} maxLength={128}
                aria-describedby="password-hint" className="mt-2 block w-full min-w-0 rounded-md border border-outline bg-surface px-3 py-3 text-base font-normal" />
            </label>
          ))}
        </>
      ) : (
        <p className="text-body-md text-on-surface-variant">
          Te enviaremos tu usuario y un enlace de un solo uso a {memberEmail} y al correo personal vinculado a la cuenta.
        </p>
      )}
      {error && <p ref={errorBox} tabIndex={-1} role="alert" className="text-error">{error}</p>}
      <button tabIndex={0} disabled={busy} className="rounded-full bg-primary px-6 py-3 text-label-lg text-on-primary hover:bg-primary-container disabled:opacity-80">
        {reset ? (busy ? "Guardando…" : "Guardar contraseña") : (busy ? "Enviando…" : "Enviar enlace")}
      </button>
    </form>
  );
}
