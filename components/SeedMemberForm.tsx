"use client";

import { useState } from "react";
import { memberEmail } from "@/lib/features";

/**
 * TEMPORAL: formulario de siembra del usuario miembro sin correo de
 * activación. El token y la contraseña se escriben aquí, en el navegador,
 * y solo viajan en el POST same-origin al endpoint protegido.
 */
export default function SeedMemberForm() {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "sending") return;
    setState("sending");
    setError("");
    const form = event.currentTarget;
    try {
      const response = await fetch("/api/admin/seed-member", {
        method: "POST",
        body: new FormData(form),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error ?? "No se pudo crear la cuenta.");
        setState("idle");
        return;
      }
      form.reset();
      setState("done");
    } catch {
      setError("No se pudo crear la cuenta. Comprueba la conexión.");
      setState("idle");
    }
  }

  if (state === "done") {
    return (
      <p role="status" className="my-5">
        Cuenta creada y sesión iniciada en este navegador. A partir de ahora, entra con{" "}
        <strong className="whitespace-nowrap">{memberEmail}</strong> y la contraseña que acabas
        de elegir. <a className="underline" href="/admin">Ir al área de miembros</a>
      </p>
    );
  }

  const field = "mt-1 w-full rounded-lg border border-outline bg-surface px-3 py-2";
  return (
    <form onSubmit={submit} className="grid gap-4">
      <input type="hidden" name="username" value={memberEmail} autoComplete="username" />
      <label>
        Token de siembra
        <input className={field} name="token" type="password" required autoComplete="off" />
      </label>
      <label>
        Contraseña nueva
        <input
          className={field}
          name="password"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
        />
      </label>
      <label>
        Repite la contraseña
        <input
          className={field}
          name="confirm"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
        />
      </label>
      {error && <p role="alert" className="text-error">{error}</p>}
      <button
        type="submit"
        disabled={state === "sending"}
        className="rounded-full bg-primary px-5 py-2 text-on-primary disabled:opacity-60"
      >
        {state === "sending" ? "Creando…" : "Crear usuario"}
      </button>
    </form>
  );
}
