"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import { photoError, preparePhotos } from "@/app/admin/prepare-photos";
import { suggestDescription } from "@/app/admin/photo-metadata";
import { useUploadApproval } from "@/components/UploadApproval";
import { StoryDetails } from "@/components/StoryFields";
import { formatDate } from "@/content/instagram";
import type { Story } from "@/lib/stories";

type Photo = { id: string; url: string; alt: string; file?: File };
const subscribeOnce = () => () => {};
const control = "min-h-11 px-2 text-label-lg text-primary underline disabled:opacity-40 disabled:no-underline";

export default function EditStory({ story, version }: { story: Story; version: string }) {
  const ready = useSyncExternalStore(subscribeOnce, () => true, () => false);
  const [photos, setPhotos] = useState<Photo[]>(() => story.photos.map(({ url, alt }, i) => ({ id: String(i), url, alt })));
  const { approve, dialog } = useUploadApproval();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  function move(from: number, to: number) {
    const next = photos.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    setPhotos(next);
  }

  function remove(photo: Photo) {
    if (previews.current.delete(photo.url)) URL.revokeObjectURL(photo.url);
    setPhotos(photos.filter(item => item.id !== photo.id));
    setError("");
  }

  async function add(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!files.length) return;
    const problem = files.length + photos.length > 10 ? "El álbum admite hasta diez fotos." : photoError(files);
    setError(problem);
    if (problem) return;
    setReading(true);
    try {
      const added: Photo[] = [];
      for (const file of files) {
        const alt = await suggestDescription(file);
        if (!event.target.isConnected) return;
        const url = URL.createObjectURL(file);
        previews.current.add(url);
        added.push({ id: url, url, file, alt });
      }
      setPhotos(current => [...current, ...added]);
    } catch {
      setError("No se pudieron leer las fotos. Vuelve a seleccionarlas.");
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
      <form method="post" onSubmit={save} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg md:p-gutter-xl">
        <fieldset className="min-w-0 grid gap-5" disabled={!ready || busy}>
          <input type="hidden" name="slug" value={story.slug} />
          <input type="hidden" name="version" value={version} />
          <StoryDetails editing defaults={{
            title: story.title, summary: story.summary, location: story.location ?? "", region: story.region ?? "",
            latitude: String(story.coordinates?.latitude ?? ""), longitude: String(story.coordinates?.longitude ?? ""),
            startDate: story.startDate ?? "", endDate: story.endDate ?? "",
          }} />
          <div className="border-t border-outline-variant pt-5">
            <h2 className="font-headline text-title-lg">Fotos del viaje</h2>
            <p className="mt-1 text-body-md text-on-surface-variant">La primera foto será la portada. Puedes mover, quitar o añadir fotos antes de guardar.</p>
          </div>
          {photos.map((photo, i) => (
            <div key={photo.id} className="grid gap-1">
              <div className="flex gap-3 items-center">
                <Image unoptimized src={photo.url} width={80} height={80} alt="" className="size-16 sm:size-20 shrink-0 rounded-lg object-cover" />
                <input type="hidden" name="photoId" value={photo.file ? "new" : photo.id} />
                <label className="flex-1 min-w-0 text-label-lg">Descripción de la foto {i + 1}
                  <input name="alt" required maxLength={250} defaultValue={photo.alt}
                    className="mt-2 block w-full min-w-0 rounded-md border border-outline bg-surface px-3 py-3 text-base font-normal" />
                </label>
              </div>
              <div className="flex flex-wrap gap-1 items-center">
                {i === 0 && <span className="mr-auto text-label-sm text-secondary">Portada</span>}
                <button className={control} disabled={!i} type="button" aria-label={"Subir foto " + (i + 1)} onClick={() => move(i, i - 1)}>Subir</button>
                <button className={control} disabled={i === photos.length - 1} type="button" aria-label={"Bajar foto " + (i + 1)} onClick={() => move(i, i + 1)}>Bajar</button>
                <button className={control + " text-error"} disabled={photos.length === 1} type="button" aria-label={"Quitar foto " + (i + 1)} onClick={() => remove(photo)}>Quitar</button>
              </div>
            </div>
          ))}
          <label className="min-w-0 text-label-lg">Añadir fotos ({photos.length}/10)
            <input className="mt-2 block w-full min-w-0 py-2 file:text-primary" type="file" multiple
              accept="image/jpeg,image/png,image/webp" disabled={reading || photos.length >= 10} onChange={add} />
          </label>
          {reading && <p role="status">Leyendo fotos…</p>}
          {error && <p role="alert" className="text-error">{error}</p>}
          <div className="flex flex-wrap gap-4 items-center">
            <button disabled={reading} className="rounded-full bg-primary text-on-primary px-6 py-3 text-label-lg hover:bg-primary-container disabled:opacity-60">
              {busy ? "Guardando…" : "Guardar cambios"}
            </button>
            <Link prefetch={false} href="/admin/historias" className="text-primary underline py-3">Cancelar</Link>
          </div>
        </fieldset>
      </form>
      {dialog}
    </section>
  );
}
