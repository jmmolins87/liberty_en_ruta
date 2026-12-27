"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { uploadFingerprint, type UploadAction } from "@/lib/upload-fingerprint";

type Pending = { operation: UploadAction; count: string; fingerprint: string };
type Result = { grant: string } | { error: string; expired?: boolean } | null;

async function exchange(fields: Record<string, string>) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  const response = await fetch("/api/admin/upload-approval", { method: "POST", body });
  const result = await response.json();
  if (!response.ok) return { error: result.error || "No se pudo validar la subida.", expired: response.status === 401 };
  return result as { id?: string; grant?: string };
}

export function useUploadApproval() {
  const [pending, setPending] = useState<(Pending & { id: string }) | null>(null);
  const resolve = useRef<(result: Result) => void>(() => {});

  async function approve(operation: UploadAction, form: FormData): Promise<Result> {
    const details = { operation, count: String(form.getAll(operation === "import" ? "selection" : "photos").length), fingerprint: await uploadFingerprint(operation, form) };
    const response = await exchange({ action: "send", ...details });
    if ("error" in response) return response;
    const { id } = response;
    if (!id) return { error: "No se pudo solicitar el código." };
    return new Promise(finish => {
      resolve.current = finish;
      setPending({ ...details, id });
    });
  }

  const dialog = pending && <CodeDialog pending={pending} finish={result => {
    setPending(null);
    resolve.current(result);
  }} />;
  return { approve, dialog };
}

function CodeDialog({ pending, finish }: { pending: Pending & { id: string }; finish: (result: Result) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [id, setId] = useState(pending.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resent, setResent] = useState(false);

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const resend = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "resend";
    setBusy(true);
    setError("");
    setResent(false);
    try {
      // Codes are scoped to this operation and session, so verifying names
      // the operation instead of relying on a single shared record.
      const result = await exchange(resend
        ? { ...pending, action: "send" }
        : { action: "verify", operation: pending.operation, id, code: String(new FormData(form).get("code")) });
      if ("error" in result) return result.expired ? finish(result) : setError(result.error);
      if (result.grant && !resend) return finish({ grant: result.grant });
      if (result.id && resend) {
        setId(result.id);
        setResent(true);
        form.reset();
      } else setError("No se pudo validar la operación.");
    } catch {
      setError("No se pudo contactar con el servidor. Comprueba tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="upload-title" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-surface-container-lowest text-on-surface backdrop:bg-black/50"
      onCancel={event => { event.preventDefault(); if (!busy) finish(null); }}>
      <form method="dialog" onSubmit={submit} className="grid gap-4 p-gutter-lg">
        <h2 id="upload-title" className="font-headline text-headline-lg-mobile">Aprobar subida</h2>
        <p>Enviamos un código a hola@libertyenruta.com para {pending.operation === "import"
          ? "importar " + pending.count + (pending.count === "1" ? " historia de Instagram" : " historias de Instagram")
          : "subir " + pending.count + (pending.count === "1" ? " foto" : " fotos")}. Caduca en 10 minutos y solo sirve para esta operación en esta sesión.</p>
        <p className="text-label-sm text-on-surface-variant">Referencia del envío · {pending.fingerprint.slice(0, 8)}</p>
        <label className="text-label-lg">Código de seis cifras
          <input required name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
            className="mt-2 block w-full rounded-md border border-outline bg-surface p-3 font-mono text-lg tracking-widest" />
        </label>
        {error && <p role="alert" className="text-error">{error}</p>}
        {resent && <p role="status">Te hemos enviado un código nuevo. El anterior ya no sirve.</p>}
        <button tabIndex={0} disabled={busy} className="rounded-full bg-primary px-6 py-3 text-label-lg text-on-primary">
          {busy ? "Verificando…" : "Aprobar y subir"}
        </button>
        <div className="flex flex-wrap justify-between gap-3 text-primary text-label-lg">
          <button tabIndex={0} type="button" disabled={busy} className="py-3" onClick={() => finish(null)}>Cancelar</button>
          <button tabIndex={0} value="resend" formNoValidate disabled={busy} className="py-3">Reenviar código</button>
        </div>
      </form>
    </dialog>
  );
}
