"use client";

import { addRecaptcha, RecaptchaNotice } from "@/components/Recaptcha";
import { zodResolver } from "@hookform/resolvers/zod";
import { useActionState, useState } from "react";
import { useForm } from "react-hook-form";
import { submitStoryForm } from "@/lib/actions";
import { messageSchema, type Contact } from "@/lib/validations";

const fields = [
  ["nombre", "Nombre", "Ej. Laura Martínez"],
  ["email", "Correo electrónico", "laura@ejemplo.com"],
  ["ruta", "Asunto", "Ej. Cabo de Gata en primavera"],
  ["mensaje", "Mensaje", "¿Qué te gustaría contarnos?"],
] as const;

export default function ContactForm({ siteKey }: { siteKey?: string }) {
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Contact>({
    mode: "onTouched",
    resolver: zodResolver(messageSchema),
    defaultValues: { nombre: "", email: "", ruta: "", mensaje: "", permiso: false },
  });
  // Keep the native POST available before hydration. Enhance it with local validation.
  const [initial, nativeAction] = useActionState(submitStoryForm, null, "/contacto");
  const [result, setResult] = useState(initial);

  async function send(data: Contact, event?: { target: unknown }) {
    if (!(event?.target instanceof HTMLFormElement)) return;
    const element = event.target;
    const form = new FormData();
    for (const [name, value] of Object.entries(data)) {
      if (typeof value === "string") form.set(name, value);
    }
    form.set("permiso", data.permiso ? "on" : "");
    if (!await addRecaptcha(form, siteKey, "CONTACT")) {
      setResult({ error: "No se pudo cargar reCAPTCHA. Comprueba tu conexión e inténtalo de nuevo." });
      return;
    }
    try {
      const response = await submitStoryForm(null, form);
      setResult(response);
      if ("success" in response) {
        element.reset();
        reset();
      }
    } catch {
      setResult({ error: "Error al enviar. Inténtalo de nuevo." });
    }
  }

  return (
    <form action={nativeAction} noValidate onSubmit={handleSubmit(send)} onChange={() => setResult(null)}
      className="flex flex-col gap-gutter-lg">
      <fieldset disabled={isSubmitting} className="flex min-w-0 flex-col gap-gutter-lg">
        <div className="grid gap-gutter-md md:grid-cols-2">
          {fields.map(([name, label, placeholder]) => {
            const error = errors[name];
            const attributes = {
              ...register(name),
              id: name,
              placeholder,
              required: true,
              "aria-invalid": !!error,
              "aria-describedby": error ? name + "-error" : undefined,
              className: "w-full rounded-lg border border-outline px-gutter-md py-2.5 text-base text-on-surface placeholder:text-on-surface-variant focus:border-primary aria-invalid:border-error",
            };
            return (
              <div key={name} className={(name === "mensaje" || name === "ruta") ? "md:col-span-2" : ""}>
                <label htmlFor={name} className="mb-gutter-xs block text-label-lg">{label}</label>
                {name === "mensaje" ? (
                  <textarea {...attributes} rows={4} />
                ) : (
                  <input {...attributes} type={name === "email" ? "email" : "text"}
                    autoComplete={name === "nombre" ? "name" : name === "email" ? "email" : "off"} />
                )}
                {error && <p role="alert" id={name + "-error"} className="text-label-lg text-error">{error.message}</p>}
              </div>
            );
          })}
        </div>

        <div>
          <label className="flex min-h-11 cursor-pointer items-center gap-gutter-sm text-body-md text-on-surface-variant">
            <input tabIndex={0} type="checkbox" required {...register("permiso")} aria-invalid={!!errors.permiso}
              aria-describedby={errors.permiso ? "permiso-error" : undefined} className="size-5 shrink-0 accent-primary" />
            Acepto que Liberty en ruta use mis datos para responder a esta consulta.
          </label>
          {errors.permiso && <p role="alert" id="permiso-error" className="text-label-lg text-error">{errors.permiso.message}</p>}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <button tabIndex={0} type="submit" disabled={isSubmitting}
          className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-gutter-sm rounded-full bg-primary px-gutter-lg py-gutter-sm text-label-lg text-on-primary transition-colors duration-state-change hover:bg-primary-container disabled:cursor-progress">
          {isSubmitting ? "Enviando…" : "Enviar mensaje"}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 3l18 9-18 9 2-9zM5 12h16" />
          </svg>
        </button>
      </div>

      {siteKey && <RecaptchaNotice />}
      {result && ("success" in result
        ? <p role="status" className="rounded-lg bg-secondary-container p-gutter-md text-body-md text-on-surface">¡Mensaje recibido! Lo revisaremos en la próxima parada.</p>
        : <p role="alert" className="rounded-lg bg-error-container p-gutter-md text-body-md text-on-error-container">{result.error}</p>
      )}
    </form>
  );
}
