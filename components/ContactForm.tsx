"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { compressPhoto } from "@/app/admin/prepare-photos";
import { submitStoryForm } from "@/lib/actions";
import { contactSchema, photoLimit, topics, type Contact } from "@/lib/validations";

const fields = [
  ["nombre", "Nombre", "Ej. Laura Martínez"],
  ["email", "Correo electrónico", "laura@ejemplo.com"],
  ["instagram", "Instagram (opcional)", "@tu_cuenta_camper"],
  ["ruta", "Zona o título de la historia", "Ej. Cabo de Gata en primavera"],
  ["mensaje", "Cuéntanos tu historia o consulta", "Cuéntanos qué paradas recomiendas, cuándo ir o qué te gustaría saber…"],
] as const;

export default function ContactForm() {
  const { control, register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<Contact>({
    mode: "onTouched",
    resolver: zodResolver(contactSchema),
    defaultValues: { tipo: topics[0], permiso: false, foto: null },
  });
  // Keep the native POST available before hydration. Enhance it with local validation and compression.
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
    if (data.foto) form.set("foto", data.foto);
    if (data.foto && data.foto.size > photoLimit) {
      try {
        form.set("foto", await compressPhoto(data.foto, photoLimit));
      } catch {
        setError("foto", { message: "No se pudo preparar la foto. Prueba con otra más pequeña." }, { shouldFocus: true });
        return;
      }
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
        <fieldset>
          <legend className="mb-gutter-sm text-label-lg">¿Cómo quieres participar?</legend>
          <div className="flex flex-wrap gap-gutter-sm">
            {topics.map((topic) => (
              <label key={topic} className="relative cursor-pointer">
                <input {...register("tipo")} type="radio" value={topic} defaultChecked={topic === topics[0]}
                  className="peer absolute inset-0 size-full cursor-pointer opacity-0" />
                <span className="inline-flex rounded-full border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm text-label-sm text-on-surface-variant transition-colors duration-state-change peer-checked:border-primary peer-checked:bg-primary peer-checked:text-on-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
                  {topic}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-gutter-md md:grid-cols-2">
          {fields.map(([name, label, placeholder]) => {
            const error = errors[name];
            const attributes = {
              ...register(name),
              id: name,
              placeholder,
              required: name !== "instagram",
              "aria-invalid": !!error,
              "aria-describedby": error ? name + "-error" : undefined,
              className: "w-full rounded-lg border border-outline px-gutter-md py-2.5 text-base text-on-surface placeholder:text-on-surface-variant focus:border-primary aria-invalid:border-error",
            };
            return (
              <div key={name} className={name === "mensaje" ? "md:col-span-2" : ""}>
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

        <Controller
          name="foto"
          control={control}
          render={({ field }) => (
            <div className="flex min-w-0 flex-col gap-gutter-xs">
              <label htmlFor="foto" className="text-label-lg">Fotografía de la ruta (opcional)</label>
              <div className="relative flex items-center gap-gutter-md rounded-lg border border-dashed border-outline bg-surface-container-low p-gutter-md text-primary focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
                <svg width="26" height="26" className="shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                  <path d="M13 4H3v17h18V11M18 1v8m-4-4h8M3 19l5-6 4 4 3-3 6 6" />
                  <circle cx="8" cy="9" r="1" />
                </svg>
                <span className="min-w-0 flex-1 text-label-lg text-on-surface">
                  <span className="block truncate">{field.value?.name || "Adjuntar imagen"}</span>
                  <span id="formatos" className="font-mono text-mono-sm text-on-surface-variant">JPG, PNG o WebP · Máx. 10 MB</span>
                </span>
                <span className="rounded-full border border-outline-variant bg-surface-container-lowest px-gutter-md py-gutter-xs text-label-sm">Elegir</span>
                <input type="file" id="foto" name={field.name} ref={field.ref} onBlur={field.onBlur}
                  onChange={(event) => { field.onChange(event.target.files?.[0] ?? null); field.onBlur(); }}
                  accept="image/jpeg,image/png,image/webp" className="absolute inset-0 size-full cursor-pointer opacity-0"
                  aria-invalid={!!errors.foto} aria-describedby={errors.foto ? "formatos foto-error" : "formatos"} />
              </div>
              <noscript>Sin JavaScript, elige una foto de hasta 3,8 MB.</noscript>
              {field.value && (
                <button type="button" className="min-h-8 cursor-pointer self-start text-label-lg text-primary underline"
                  onClick={() => {
                    const input = document.getElementById("foto");
                    if (input instanceof HTMLInputElement) input.value = "";
                    field.onChange(null);
                    setResult(null);
                    input?.focus();
                  }}>
                  Quitar fotografía
                </button>
              )}
              {errors.foto && <p role="alert" id="foto-error" className="text-label-lg text-error">{errors.foto.message}</p>}
            </div>
          )}
        />

        <div>
          <label className="flex cursor-pointer items-start gap-gutter-sm text-body-md text-on-surface-variant">
            <input type="checkbox" required {...register("permiso")} aria-invalid={!!errors.permiso}
              aria-describedby={errors.permiso ? "permiso-error" : undefined} className="mt-1 size-4 shrink-0 accent-primary" />
            Acepto que Liberty en ruta me responda por correo o mencione mi historia en la galería de comunidad.
          </label>
          {errors.permiso && <p role="alert" id="permiso-error" className="text-label-lg text-error">{errors.permiso.message}</p>}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <button type="submit" disabled={isSubmitting}
          className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-gutter-sm rounded-full bg-primary px-gutter-lg py-gutter-sm text-label-lg text-on-primary transition-colors duration-state-change hover:bg-primary-container disabled:cursor-progress">
          {isSubmitting ? "Enviando…" : "Enviar mensaje"}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 3l18 9-18 9 2-9zM5 12h16" />
          </svg>
        </button>
        <Link href="/admin" prefetch={false} className="text-label-lg text-primary underline underline-offset-4">
          Subir una historia como miembro
        </Link>
      </div>

      {result && ("success" in result
        ? <p role="status" className="rounded-lg bg-secondary-container p-gutter-md text-body-md text-on-surface">¡Mensaje recibido! Lo revisaremos en la próxima parada.</p>
        : <p role="alert" className="rounded-lg bg-error-container p-gutter-md text-body-md text-on-error-container">{result.error}</p>
      )}
    </form>
  );
}
