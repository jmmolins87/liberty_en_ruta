import PhotoLocation from "@/components/PhotoLocation";
import { isOptimizablePhotoUrl } from "@/lib/photo-image";
import PlaceFields from "@/components/PlaceFields";
import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { heicProblem, isHeicPhoto, maxPhotos, normalizePhoto, photoAccept, photoError } from "@/app/admin/prepare-photos";
import { suggestStory, type Suggestions } from "@/app/admin/photo-metadata";

const field = "block min-w-0 text-label-lg";
const input = "mt-2 block w-full min-w-0 rounded-md border border-outline bg-surface px-3 py-3 text-base font-normal text-on-surface";
// iOS Safari sizes date inputs by their intrinsic content and can push them
// past the card; constrain them to the same width as every other field.
const dateInput = `${input} max-w-full appearance-none [-webkit-appearance:none] [&::-webkit-date-and-time-value]:text-left`;
type Preview = { url: string; id: string };

// Local draft of the new-story text. Only text fields and the idempotency key
// are kept, in this browser, for a week; photos and coordinates are never
// stored, so a restored draft still needs its photos selected again.
export type StoryDraft = {
  title: string; summary: string; location: string; region: string;
  startDate: string; endDate: string; clientKey: string; savedAt: number;
};
export const storyDraftKey = "liberty-nueva-historia-borrador";
const draftLifetime = 7 * 24 * 60 * 60 * 1000;
const draftLimits: Record<Exclude<keyof StoryDraft, "clientKey" | "savedAt">, number> = {
  title: 120, summary: 5000, location: 120, region: 120, startDate: 10, endDate: 10,
};

export function parseStoryDraft(raw: string | null, now = Date.now()): StoryDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (typeof value.savedAt !== "number" || now - value.savedAt > draftLifetime ||
        typeof value.clientKey !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.clientKey)) {
      return null;
    }
    const draft = { clientKey: value.clientKey, savedAt: value.savedAt } as StoryDraft;
    for (const [name, limit] of Object.entries(draftLimits)) {
      const entry = value[name];
      if (typeof entry !== "string") return null;
      draft[name as keyof typeof draftLimits] = entry.slice(0, limit) as never;
    }
    return Object.values(draftLimits).some((_, index) =>
      draft[Object.keys(draftLimits)[index] as keyof StoryDraft]) ? draft : null;
  } catch {
    return null;
  }
}

type Props = {
  reading: boolean;
  onReading: (reading: boolean) => void;
  draft?: StoryDraft | null;
};

export default function StoryFields({ reading, onReading, draft }: Props) {
  const [photos, setPhotos] = useState<Preview[]>([]);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestions>();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const active = useRef<AbortController | null>(null);

  const previewUrls = useRef<string[]>([]);
  useEffect(() => {
    const current = photos.map(photo => photo.url);
    for (const url of previewUrls.current) {
      if (!current.includes(url)) URL.revokeObjectURL(url);
    }
    previewUrls.current = current;
  }, [photos]);
  useEffect(() => () => previewUrls.current.forEach(url => URL.revokeObjectURL(url)), []);
  useEffect(() => () => active.current?.abort(), []);

  async function select(event: ChangeEvent<HTMLInputElement>) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const inputElement = event.currentTarget;
    const files = Array.from(inputElement.files ?? []);
    const problem = photoError(files);
    inputElement.setCustomValidity(problem);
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
      // Check HEIC/HEIF conversion now, while the member can still export a
      // JPEG, and use the converted copy for the preview where needed. The
      // submitted file is converted again by preparePhotos.
      for (const [index, file] of files.entries()) {
        if (!isHeicPhoto(file) || controller.signal.aborted) continue;
        try {
          const converted = await normalizePhoto(file);
          if (controller.signal.aborted) return;
          setPhotos(current => current.map((photo, position) =>
            position === index ? { ...photo, url: URL.createObjectURL(converted) } : photo));
        } catch {
          if (!controller.signal.aborted) {
            inputElement.setCustomValidity(heicProblem);
            setError(heicProblem);
          }
          return;
        }
      }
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

  // A restored draft wins over photo suggestions for the fields it has, so
  // re-selecting photos after a reload does not overwrite the saved text.
  const draftFields = draft ? Object.fromEntries(
    Object.entries(draft).filter(([name, value]) => name in draftLimits && value)) : {};
  const defaults = { ...suggestions?.fields, ...draftFields };

  return (
    <>
      <div className="grid gap-3">
        <label className={field}>Fotos{photos.length ? ` (${photos.length} de ${maxPhotos})` : ""}
          <input
            tabIndex={0}
            className={`${input} text-label-lg file:mr-3 file:text-primary file:font-semibold`}
            type="file" name="photos" accept={photoAccept} multiple required
            aria-describedby="photo-tips" onChange={select}
          />
        </label>
        <p id="photo-tips" className="text-body-md text-on-surface-variant">
          Elige entre 1 y {maxPhotos} fotos JPEG, PNG, WebP o HEIC/HEIF. La primera será la portada.
          Las HEIC/HEIF se convierten a JPEG en tu dispositivo si el navegador puede leerlas; si no, te avisaremos para exportarlas como JPEG.
          Usaremos sus datos para preparar un borrador editable. Si superan los 4 MB en total, se comprimirán antes del envío.
        </p>
        {error && <p role="alert" className="text-error">{error}</p>}
        <div role="status" className="empty:hidden rounded-lg bg-surface-container-low p-gutter-md text-body-md">
          {reading ? "Leyendo los datos de las fotos…" : suggestions && (
            <>
              <p>Revisa el texto, las descripciones y la ubicación antes de publicar. Puedes modificar cualquier campo.</p>
              {suggestions.usedGazetteer && <p>Localidad sugerida a partir del GPS con datos de{" "}
                <a tabIndex={0} className="text-primary underline" href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a>.
              </p>}
              <p>El mapa será público. Las coordenadas leídas de las fotos ya van redondeadas a unos 100 metros.
                Revisa también las de cada foto y borra los puntos que prefieras mantener en privado.</p>
            </>
          )}
        </div>
      </div>
      <StoryDetails defaults={defaults} />
      <label className="flex items-start gap-2 py-2 text-label-lg">
        <input tabIndex={0} type="checkbox" name="gpsExact" value="on" className="mt-1 size-5 shrink-0 accent-primary" />
        <span>Publicar las coordenadas exactas, sin redondear.
          <span className="block text-body-md font-normal text-on-surface-variant">
            Sin marcar esta casilla, las coordenadas de la historia y de cada foto se redondean a unos 100 metros antes de guardarse.
          </span>
        </span>
      </label>
      {photos.map((photo, index) => (
        <div key={`${photo.url}-${index}`} className="grid min-w-0 gap-1">
          <div className="flex items-center gap-3">
            <Image unoptimized={!isOptimizablePhotoUrl(photo.url)} src={photo.url} width={80} height={80} sizes="80px" alt={index === 0 ? "Portada" : ""} className={`size-16 sm:size-20 shrink-0 rounded-lg object-contain bg-surface-container ${index === 0 ? "outline-3 outline-offset-2 outline-secondary" : ""}`} />
            <label className={`${field} flex-1`}>Descripción de la foto {index + 1}
              <input name="alt" {...editable(photo.id, suggestions?.descriptions[index])} className={input} required maxLength={250} />
            </label>
          </div>
          {!reading && <PhotoLocation number={index + 1} point={suggestions?.points[index]} />}
        </div>
      ))}
    </>
  );
}


type Details = Suggestions["fields"];

export function StoryDetails({ defaults, editing = false }: { defaults?: Partial<Details>; editing?: boolean }) {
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
  return (
    <>
      <PlaceFields defaults={defaults} editing={editing}>
        <div>
          <label className={field} htmlFor="story-summary">Historia</label>
          <textarea id="story-summary" {...bind("summary")} className={input} required rows={6} maxLength={5000} />
        </div>
      </PlaceFields>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2">
        <label className={field}>Fecha de inicio
          <input tabIndex={0} {...start} className={dateInput} type="date" required={Boolean(end.value)} aria-describedby="date-help" />
        </label>
        <label className={field}>Fecha de fin
          <input tabIndex={0} {...end} className={dateInput} type="date" required={Boolean(start.value)} min={start.value || undefined}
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
