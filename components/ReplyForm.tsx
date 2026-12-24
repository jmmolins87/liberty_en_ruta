"use client";

import { useRef, useState, type FormEvent } from "react";

export default function ReplyForm({ kind, id, email }: { kind: "mail" | "web"; id: string; email: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const [notice, setNotice] = useState("");
  const nonce = useRef("");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const body = new FormData(form);
    body.set("kind", kind);
    body.set("id", id);
    if (!nonce.current) nonce.current = crypto.randomUUID();
    body.set("nonce", nonce.current);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/reply", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) return setError(result.error);
      setSent(String(body.get("text")));
      setNotice(result.saved ? "Respuesta enviada." : "Respuesta enviada. No se pudo guardar una copia.");
      nonce.current = crypto.randomUUID();
      form.reset();
    } catch {
      setError("Envío sin confirmar. Comprueba el buzón antes de repetir.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details>
      <summary tabIndex={0} className="cursor-pointer py-3 text-label-lg text-primary underline">Responder</summary>
      {sent && <p className="whitespace-pre-wrap rounded-md bg-surface-container-low p-3">{sent}</p>}
      <form method="post" action="/api/admin/reply" onSubmit={send} className="grid gap-3">
        <label className="text-label-lg">Respuesta para {email}
          <textarea name="text" rows={5} maxLength={5000} required disabled={busy}
            className="mt-2 block w-full rounded-md border border-outline bg-surface p-3 text-base" />
        </label>
        <button tabIndex={0} disabled={busy} className="min-h-11 justify-self-start rounded-full bg-primary px-5 text-on-primary">
          {busy ? "Enviando…" : "Enviar respuesta"}
        </button>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert" className="text-error">{error}</p>}
      </form>
    </details>
  );
}
