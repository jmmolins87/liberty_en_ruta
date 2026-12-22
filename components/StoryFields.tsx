import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { photoError } from "@/app/admin/prepare-photos";
import { suggestStory, type Suggestions } from "@/app/admin/photo-metadata";

const field = "block min-w-0 text-label-lg";
const input = "mt-2 block w-full min-w-0 rounded-md border border-outline bg-surface px-3 py-3 text-base font-normal text-on-surface";
type Preview = { url: string; id: string };
type Props = { reading: boolean; onReading: (reading: boolean) => void };

export default function StoryFields({ reading, onReading }: Props) {
  const [photos, setPhotos] = useState<Preview[]>([]);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestions>();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => photos.forEach(photo => URL.revokeObjectURL(photo.url)), [photos]);
  useEffect(() => () => active.current?.abort(), []);

  async function select(event: ChangeEvent<HTMLInputElement>) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const files = Array.from(event.currentTarget.files ?? []);
    const problem = photoError(files);
    event.currentTarget.setCustomValidity(problem);
    setError(problem);
    setSuggestions(undefined);
    const occurrences = new Map<string, number>();
    const previews = problem ? [] : files.map(file => {
      const signature = JSON.stringify([file.name, file.size, file.lastModified]);
      const index = occurrences.get(signature) ?? 0;
      occurrences.set(signature, index + 1);
      return { url: URL.createObjectURL(file), id: `alt:${signature}:${index}` };
    });
    setPhotos(previews);
    onReading(!problem);
    if (problem) return;
    setEdits(previous => Object.fromEntries(Object.entries(previous)
      .filter(([key]) => previews.some(photo => photo.id === key))));

    try {
      const result = await suggestStory(files, controller.signal);
      if (!controller.signal.aborted) setSuggestions(result);
    } catch {
      if (!controller.signal.aborted) setError("No se pudieron leer los datos. Puedes rellenarlos a mano.");
    } finally {
      if (!controller.signal.aborted) onReading(false);
    }
  }

  function editable(key: string, suggestion?: string) {
    return {
      value: edits[key] ?? suggestion ?? "",
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const value = event.currentTarget.value;
        setEdits(previous => ({ ...previous, [key]: value }));
      },
    };
  }

  return (
    <>
      <div className="grid gap-3">
        <label className={field}>Fotos
          <input
            className={`${input} text-label-lg file:mr-3 file:text-primary file:font-semibold`}
            type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required
            aria-describedby="photo-tips" onChange={select}
          />
        </label>
        <p id="photo-tips" className="text-body-md text-on-surface-variant">
          Elige hasta 10 fotos JPEG, PNG o WebP. La primera será la portada.
          Usaremos sus datos para preparar un borrador editable. Si superan los 4 MB en total, se comprimirán antes del envío.
        </p>
        {error && <p role="alert" className="text-error">{error}</p>}
        <div role="status" className="empty:hidden rounded-lg bg-surface-container-low p-gutter-md text-body-md">
          {reading ? "Leyendo los datos de las fotos…" : suggestions && (
            <>
              <p>Revisa el texto, las descripciones y la ubicación antes de publicar. Puedes modificar cualquier campo.</p>
              {suggestions.usedGazetteer && <p>Localidad sugerida a partir del GPS con datos de{" "}
                <a className="text-primary underline" href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a>.
              </p>}
              {suggestions.fields.latitude && <p>Las coordenadas se mostrarán en el mapa. Borra ambas para ocultarlas.</p>}
            </>
          )}
        </div>
      </div>
      <StoryDetails defaults={suggestions?.fields} />
      {photos.map((photo, index) => (
        <div key={photo.url} className="flex items-center gap-3">
          <Image unoptimized src={photo.url} width={80} height={80} alt="" className="size-20 rounded-md object-cover" />
          <label className={`${field} flex-1`}>Descripción de la foto {index + 1}
            <input name="alt" {...editable(photo.id, suggestions?.descriptions[index])} className={input} required maxLength={250} />
          </label>
        </div>
      ))}
    </>
  );
}


type Details = Suggestions["fields"];

export function StoryDetails({ defaults, editing = false }: { defaults?: Details; editing?: boolean }) {
  const [changes, setChanges] = useState<Partial<Details>>({});
  function bind(name: keyof Details) {
    return {
      name, value: changes[name] ?? defaults?.[name] ?? "",
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const value = event.currentTarget.value;
        setChanges(previous => ({ ...previous, [name]: value }));
      },
    };
  }
  const start = bind("startDate");
  const end = bind("endDate");
  const reversed = Boolean(end.value && start.value > end.value);
  const missingPlace = !bind("location").value.trim() || !bind("region").value.trim();
  return (
    <>
      {!editing && defaults && missingPlace && <p role="status">Completa el lugar y la provincia o región que falten.</p>}
      <label className={field}>Título<input {...bind("title")} className={input} required maxLength={120} /></label>
      <div>
        <label className={field} htmlFor="story-summary">Historia</label>
        <textarea id="story-summary" {...bind("summary")} className={input} required rows={6} maxLength={5000} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={field}>Lugar<input {...bind("location")} className={input} required={!editing} maxLength={120} /></label>
        <label className={field}>Provincia o región<input {...bind("region")} className={input} required={!editing} maxLength={120} /></label>
        <label className={field}>Latitud (opcional)<input {...bind("latitude")} className={input} inputMode="decimal" /></label>
        <label className={field}>Longitud (opcional)<input {...bind("longitude")} className={input} inputMode="decimal" /></label>
        <label className={field}>Fecha de inicio
          <input {...start} className={input} type="date" required={Boolean(end.value)} aria-describedby="date-help" />
        </label>
        <label className={field}>Fecha de fin
          <input {...end} className={input} type="date" required={Boolean(start.value)} min={start.value || undefined}
            aria-invalid={reversed || undefined} aria-describedby={reversed ? "date-error" : "date-help"} />
        </label>
        <p id="date-help" className="sm:col-span-2 text-body-md text-on-surface-variant">
          Para un viaje de un día, usa la misma fecha en ambos campos. Puedes dejar las dos fechas vacías.
        </p>
        {reversed && <p id="date-error" role="alert" className="sm:col-span-2 text-error">La fecha de fin no puede ser anterior a la de inicio.</p>}
      </div>
    </>
  );
}
