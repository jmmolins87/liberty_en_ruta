"use client";

import Image from "next/image";
import { isOptimizablePhotoUrl } from "@/lib/photo-image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import { heicProblem, maxPhotos, normalizePhoto, photoAccept, photoError, preparePhotos } from "@/app/admin/prepare-photos";
import { suggestPhoto } from "@/app/admin/photo-metadata";
import { useUploadApproval } from "@/components/UploadApproval";
import { StoryDetails } from "@/components/StoryFields";
import PhotoLocation, { type PhotoPoint } from "@/components/PhotoLocation";
import StoryConfirmation from "@/components/StoryConfirmation";
import { usePhotoDrag } from "@/components/usePhotoDrag";
import { formatDate } from "@/content/instagram";
import type { Story } from "@/lib/stories";

type Photo = { id: string; url: string; alt: string; file?: File; point?: PhotoPoint };
const subscribeOnce = () => () => {};
const control = "min-h-11 px-2 text-label-lg text-primary underline disabled:opacity-40 disabled:no-underline";

function hasExactPoint(point?: { latitude: string | number; longitude: string | number } | null) {
  return Boolean(point && [point.latitude, point.longitude].some(value =>
    Math.abs(Number(value) * 1000 - Math.round(Number(value) * 1000)) > 1e-9));
}

export default function EditStory({ story, version }: { story: Story; version: string }) {
  const ready = useSyncExternalStore(subscribeOnce, () => true, () => false);
  const [photos, setPhotos] = useState<Photo[]>(() => story.photos.map(({ url, alt, point }, i) => ({ id: String(i), url, alt, point })));
  const { approve, dialog } = useUploadApproval();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [confirmation, setConfirmation] = useState<"save" | Photo | null>(null);
  const { drag, list, handle, preview } = usePhotoDrag(move);
  const canDrag = ready && !busy && !reading && photos.length > 1;
  const previews = useRef(new Set<string>());
  // Stories published before rounding may carry an exact point; keep it only
  // with the box visibly checked, so saving never silently degrades or
  // silently keeps precision the member has not confirmed.
  const exactByDefault = hasExactPoint(story.coordinates) ||
    story.photos.some(photo => hasExactPoint(photo.point));
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  function move(from: number, to: number) {
    const next = photos.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    setPhotos(next);
  }

  function confirm() {
    setConfirmation(null);
    if (confirmation === "save") return form.current?.requestSubmit();
    if (!confirmation) return;
    const index = photos.indexOf(confirmation);
    const inputs = form.current?.querySelectorAll<HTMLInputElement>('input[name="alt"]');
    (inputs?.[index + 1] ?? inputs?.[index - 1])?.focus({ preventScroll: true });
    if (previews.current.delete(confirmation.url)) URL.revokeObjectURL(confirmation.url);
    setPhotos(photos.filter(item => item !== confirmation));
    setError("");
  }

  async function add(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!files.length) return;
    if (photos.length + files.length > maxPhotos) {
      setError(`Puedes guardar como máximo ${maxPhotos} fotos por historia. Ya hay ${photos.length} en el álbum; quita alguna antes de añadir ${files.length}.`);
      return;
    }
    const problem = photoError(files);
    setError(problem);
    if (problem) return;
    setReading(true);
    try {
      const added: Photo[] = [];
      for (const file of files) {
        const metadata = await suggestPhoto(file);
        // Convert HEIC/HEIF now so the preview works and the upload is JPEG.
        const normalized = await normalizePhoto(file);
        if (!event.target.isConnected) return;
        const url = URL.createObjectURL(normalized);
        previews.current.add(url);
        added.push({ id: url, url, file: normalized, ...metadata });
      }
      setPhotos(current => [...current, ...added]);
    } catch (problem) {
      setError(problem instanceof Error && problem.message === heicProblem
        ? heicProblem
        : "No se pudieron leer las fotos. Vuelve a seleccionarlas.");
    } finally {
      setReading(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || reading) return;
    const data = new FormData(event.currentTarget);
    const headers = new Headers();
    for (const photo of photos) if (photo.file) data.append("photos", photo.file);
    setBusy(true);
    setError("");
    try {
      if (data.has("photos")) {
        const problem = await preparePhotos(data);
        if (problem) return setError(problem);
        const approval = await approve("edit", data);
        if (!approval) return;
        if ("error" in approval) return setError(approval.error);
        headers.set("x-upload-approval", approval.grant);
      }
      const result = await fetch("/api/admin/stories/edit", { method: "POST", body: data, headers });
      const response = await result.json();
      if (!result.ok || !response.ok) return setError(response.error || "No se pudieron guardar los cambios.");
      window.location.replace("/admin/historias?guardada=" + story.slug);
    } catch {
      setError("Se perdió la conexión. Comprueba la historia antes de volver a guardar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 grid gap-5">
      <h1 className="font-headline text-headline-lg">Editar historia</h1>
      <p className="text-body-md text-on-surface-variant">
        Los cambios solo se aplicarán a la web. El enlace de la historia se mantendrá.
        {!story.startDate && " Sin fechas de viaje se mostrará la fecha de publicación, " + formatDate(story.publishedAt) + "."}
      </p>
      <form ref={form} method="post" onSubmit={save} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg md:p-gutter-xl">
        <fieldset className="min-w-0 grid gap-5" disabled={!ready || busy}>
          <input type="hidden" name="slug" value={story.slug} />
          <input type="hidden" name="version" value={version} />
          <StoryDetails editing defaults={{
            title: story.title, summary: story.summary, location: story.location ?? "", region: story.region ?? "",
            latitude: String(story.coordinates?.latitude ?? ""), longitude: String(story.coordinates?.longitude ?? ""),
            startDate: story.startDate ?? "", endDate: story.endDate ?? "",
          }} />
          <label className="flex items-start gap-2 py-2 text-label-lg">
            <input tabIndex={0} type="checkbox" name="gpsExact" value="on" defaultChecked={exactByDefault}
              className="mt-1 size-5 shrink-0 accent-primary" />
            <span>Publicar las coordenadas exactas, sin redondear.
              <span className="block text-body-md font-normal text-on-surface-variant">
                {exactByDefault
                  ? "Esta historia ya tenía un punto exacto publicado; desmarca la casilla para redondearlo a unos 100 metros al guardar."
                  : "Sin marcar esta casilla, las coordenadas se redondean a unos 100 metros antes de guardarse."}
              </span>
            </span>
          </label>
          <div className="border-t border-outline-variant pt-5">
            <h2 className="font-headline text-title-lg">Fotos del viaje</h2>
            <p className="mt-1 text-body-md text-on-surface-variant">La primera foto será la portada. Arrastra las miniaturas o usa «Subir» y «Bajar» para ordenarlas.</p>
            <p className="mt-1 text-body-md text-on-surface-variant">Las coordenadas de la historia y de cada foto son públicas en el mapa de la web. Revisa los puntos antes de guardar.</p>
            {photos.length > maxPhotos && (
              <p role="alert" className="mt-1 text-error">
                Este álbum tiene {photos.length} fotos, más del máximo actual de {maxPhotos}. Quita {photos.length - maxPhotos} para poder guardar.
              </p>
            )}
          </div>
          <ol ref={list} aria-label="Orden de las fotos" className="grid min-w-0 gap-5">
            {photos.map((photo, i) => (
              <li key={photo.id} className={`relative grid min-w-0 gap-1 ${drag?.from === i ? "opacity-40" : ""}`}>
                {drag?.over === i && drag.from !== i && (
                  <span className={`absolute inset-x-0 h-1 rounded-full bg-primary ${drag.from < i ? "-bottom-3" : "-top-3"}`} />
                )}
                <div className="flex gap-3 items-center">
                  <span {...(canDrag ? handle(i) : {})}
                    className={`relative shrink-0 rounded-lg ${canDrag ? "touch-none select-none cursor-grab active:cursor-grabbing" : ""}`}>
                    <Image unoptimized={!isOptimizablePhotoUrl(photo.url)} draggable={false} src={photo.url} width={80} height={80} sizes="80px" alt={i === 0 ? "Portada" : ""}
                      className={`size-16 sm:size-20 rounded-lg object-contain bg-surface-container ${i === 0 ? "outline-3 outline-offset-2 outline-secondary" : ""}`} />
                    {canDrag && (
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"
                        className="pointer-events-none absolute bottom-1 right-1 size-6 rounded-full bg-surface-container-lowest text-primary shadow">
                        <circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" />
                        <circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" />
                        <circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" />
                      </svg>
                    )}
                  </span>
                  <input type="hidden" name="photoId" value={photo.file ? "new" : photo.id} />
                  <label className="flex-1 min-w-0 text-label-lg">Descripción de la foto {i + 1}
                    <input name="alt" required maxLength={250} defaultValue={photo.alt}
                      className="mt-2 block w-full min-w-0 rounded-md border border-outline bg-surface px-3 py-3 text-base font-normal" />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1 items-center">
                  <button tabIndex={0} className={control} disabled={!i} type="button" aria-label={"Subir foto " + (i + 1)} onClick={() => move(i, i - 1)}>Subir</button>
                  <button tabIndex={0} className={control} disabled={i === photos.length - 1} type="button" aria-label={"Bajar foto " + (i + 1)} onClick={() => move(i, i + 1)}>Bajar</button>
                  <button tabIndex={0} className={control + " text-error"} disabled={photos.length === 1} type="button" aria-haspopup="dialog" aria-label={"Quitar foto " + (i + 1)} onClick={() => setConfirmation(photo)}>Quitar</button>
                </div>
                <PhotoLocation number={i + 1} point={photo.point} />
              </li>
            ))}
          </ol>
          {drag && photos[drag.from] && (
            <Image ref={preview} unoptimized={!isOptimizablePhotoUrl(photos[drag.from].url)} src={photos[drag.from].url} width={80} height={80} sizes="80px" alt=""
              className="pointer-events-none fixed left-0 top-0 z-50 size-20 -translate-x-1/2 -translate-y-1/2 rounded-lg object-contain bg-surface-container shadow-xl"
              style={{ transform: "translateX(-100%)" }} />
          )}
          <label className="min-w-0 text-label-lg">Añadir fotos ({photos.length} de {maxPhotos} en el álbum)
            <input tabIndex={0} className="mt-2 block w-full min-w-0 py-2 file:text-primary" type="file" multiple
              accept={photoAccept} disabled={reading || photos.length >= maxPhotos} onChange={add} />
          </label>
          <p className="text-body-md text-on-surface-variant">
            JPEG, PNG, WebP o HEIC/HEIF. Las HEIC/HEIF se convierten a JPEG en tu dispositivo si el navegador puede leerlas.
          </p>
          {reading && <p role="status">Leyendo fotos…</p>}
          {error && <p role="alert" className="text-error">{error}</p>}
          <div className="flex flex-wrap gap-4 items-center">
            <button tabIndex={0} disabled={reading} type="submit" aria-haspopup="dialog" onClick={event => {
              event.preventDefault();
              if (form.current?.reportValidity()) setConfirmation("save");
            }} className="rounded-full bg-primary text-on-primary px-6 py-3 text-label-lg hover:bg-primary-container disabled:opacity-80">
              {busy ? "Guardando…" : "Guardar cambios"}
            </button>
            <Link tabIndex={0} prefetch={false} href="/admin/historias" className="text-primary underline py-3">Cancelar</Link>
          </div>
        </fieldset>
      </form>
      {confirmation && (
        <StoryConfirmation
          remove={confirmation === "save" ? undefined : { url: confirmation.url, position: photos.indexOf(confirmation) + 1 }}
          uploading={photos.some(photo => photo.file)}
          onCancel={() => setConfirmation(null)}
          onConfirm={confirm}
        />
      )}
      {dialog}
    </section>
  );
}
