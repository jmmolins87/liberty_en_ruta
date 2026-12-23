"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import PasswordField from "@/components/PasswordField";

export default function RecoveryForm({ action }: { action: "request" | "reset" }) {
  const token = useRef("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const reset = action === "reset";

  useEffect(() => {
    if (reset && window.location.hash) {
      token.current = window.location.hash.slice(1);
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, [reset]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = new FormData(event.currentTarget);
    if (reset) {
      if (!token.current) return setError("Abre el enlace que recibiste por correo o solicita uno nuevo.");
      if (body.get("password") !== body.get("confirm")) return setError("Las contraseñas no coinciden.");
      body.set("token", token.current);
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/recovery", { method: "POST", body });
      const result = await response.json();
      if (!response.ok || !result.ok) return setError(result.error || "Inténtalo de nuevo más tarde.");
      token.current = "";
      setDone(true);
    } catch {
      setError("No se pudo contactar con el servidor. Comprueba tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  if (done) return (
    <p role="status" className="mt-4 text-body-md text-secondary">
      {reset ? "Contraseña actualizada. Vuelve a entrar con tu nueva contraseña."
        : "Revisa el correo de la cuenta. El enlace caduca en un máximo de 15 minutos."}
    </p>
  );
  return (
    <form method="post" action="/api/admin/recovery" encType="multipart/form-data" onSubmit={submit} className="mt-4 grid gap-4">
      <input type="hidden" name="action" value={action} />
      {reset ? (
        <>
          <p id="password-hint" className="text-body-md text-on-surface-variant">Usa entre 12 y 128 caracteres.</p>
          {["password", "confirm"].map(name => (
            <label key={name} className="block min-w-0 text-label-lg">
              {name === "password" ? "Nueva contraseña" : "Repite la contraseña"}
              <PasswordField name={name} autoComplete="new-password" required minLength={12} maxLength={128}
                aria-describedby="password-hint" className="mt-2 block w-full min-w-0 rounded-md border border-outline bg-surface px-3 py-3 text-base font-normal" />
            </label>
          ))}
        </>
      ) : (
        <p className="text-body-md text-on-surface-variant">
          Te enviaremos tu usuario y un enlace de un solo uso al correo de la cuenta.
        </p>
      )}
      {error && <p role="alert" className="text-error">{error}</p>}
      <button tabIndex={0} disabled={busy} className="rounded-full bg-primary px-6 py-3 text-label-lg text-on-primary hover:bg-primary-container disabled:opacity-80">
        {reset ? (busy ? "Guardando…" : "Guardar contraseña") : (busy ? "Enviando…" : "Enviar enlace")}
      </button>
    </form>
  );
}
