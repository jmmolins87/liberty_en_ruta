import { CookieSettings, useMapsAllowed } from "@/components/CookiePreferences";
import BrandSpinner from "@/components/BrandSpinner";
import { useRef, useState } from "react";
import AlbumMap from "@/components/AlbumMap";
import { comoLlegarUrl, directionsUrl } from "@/lib/directions";
import type { GeoPoint, Story } from "@/lib/stories";

export { directionsUrl };

export type MapPoint = GeoPoint & { label: string };

export function mapPoints(story: Pick<Story, "coordinates" | "photos">): MapPoint[] {
  const grouped = new Map<string, GeoPoint & { numbers: number[] }>();
  function add({ latitude, longitude }: GeoPoint, number?: number) {
    const key = latitude + "," + longitude;
    const entry = grouped.get(key) ?? { latitude, longitude, numbers: [] as number[] };
    if (number) entry.numbers.push(number);
    grouped.set(key, entry);
  }
  if (story.coordinates) add(story.coordinates);
  story.photos.forEach(({ point }, index) => { if (point) add(point, index + 1); });
  return Array.from(grouped.values(), ({ latitude, longitude, numbers }) => ({
    latitude, longitude,
    label: numbers.length ? (numbers.length === 1 ? "Foto " : "Fotos ") + numbers.join(", ") : "Ubicación de la historia",
  }));
}

function mapLink({ latitude, longitude }: GeoPoint) {
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=13/${latitude}/${longitude}`;
}

export default function StoryMap({ points, place }: { points: MapPoint[]; place: string }) {
  const { latitude: lat, longitude: lon } = points[0];
  const mapsAllowed = useMapsAllowed();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLAnchorElement>(null);
  const href = mapLink(points[0]);
  const bbox = [Math.max(-180, lon - 0.04), Math.max(-90, lat - 0.025), Math.min(180, lon + 0.04), Math.min(90, lat + 0.025)];
  const params = new URLSearchParams({ bbox: bbox.join(","), layer: "mapnik", marker: lat + "," + lon });

  // «Cómo llegar» is a plain link to our own /como-llegar page in a new tab:
  // this story page never asks for location and no blank tab is pre-opened.
  // That visible page requests the location and continues to Google Maps.
  const directionsButton = (destination: GeoPoint, label: string) => (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <a tabIndex={0} href={comoLlegarUrl(destination, label)} target="_blank" rel="noopener noreferrer"
        aria-describedby="directions-privacy"
        className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 py-2 text-label-lg text-on-primary">
        Cómo llegar{" "}<span className="sr-only">a {label} (abre en otra pestaña)</span>
      </a>
      <a tabIndex={0} href={directionsUrl(destination)} target="_blank" rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center text-primary underline">
        Abrir solo el destino<span className="sr-only"> en Google Maps, sin compartir tu ubicación (abre en otra pestaña)</span>
      </a>
    </span>
  );

  return (
    <>
      <a tabIndex={0} href={href} ref={trigger} aria-haspopup="dialog" className="inline-flex min-h-11 items-center hover:underline" onClick={event => {
        event.preventDefault();
        setOpen(true);
        dialog.current?.showModal();
      }}>Ver en el mapa</a>
      <dialog ref={dialog} aria-labelledby="map-title" onClose={() => {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }} onClick={event => { if (event.currentTarget === event.target) dialog.current?.close(); }}
        className="m-auto h-[94dvh] max-h-none w-[96vw] max-w-none rounded-xl bg-surface-container-lowest text-on-surface backdrop:bg-black/45 backdrop:backdrop-blur-md">
        <div className="grid h-full grid-rows-[auto_minmax(8rem,1fr)_auto]">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2">
            <h2 id="map-title" className="font-headline text-title-lg [overflow-wrap:anywhere]">Mapa de {place}</h2>
            <button tabIndex={0} type="button" className="min-h-11 shrink-0 px-3 text-primary text-label-lg" onClick={() => dialog.current?.close()}>Cerrar mapa</button>
            <p id="directions-privacy" className="w-full text-body-md text-on-surface-variant">
              «Cómo llegar» abre otra pestaña de esta web que te pedirá tu ubicación allí para preparar la ruta en Google Maps. No la guardamos. Si prefieres no compartirla, usa «Abrir solo el destino».
            </p>
          </div>
          {open && !mapsAllowed ? (
            <div className="grid place-items-center overflow-y-auto bg-surface-container-low p-4 text-center">
              <div className="max-w-sm">
                <p className="font-headline text-headline-md">Mapa externo desactivado</p>
                <p className="my-3 text-body-md">Para mostrar este mapa, permite que OpenStreetMap reciba tu IP y la zona consultada. Puedes consultar las coordenadas sin activarlo.</p>
                <CookieSettings label="Configurar mapas y cookies" />
              </div>
            </div>
          ) : open && (points.length > 1 ? <AlbumMap points={points} /> :
            <MapFrame place={place} src={"https://www.openstreetmap.org/export/embed.html?" + params} />)}
          {points.length > 1 ? (
            <details className="max-h-[25dvh] overflow-auto px-4 py-1 text-body-md">
              <summary tabIndex={0} className="cursor-pointer py-3 text-primary">{points.length} ubicaciones · Ver coordenadas</summary>
              <ol className="list-decimal pl-6">
                {points.map(point => (
                  <li key={mapLink(point)} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
                    <a tabIndex={0} href={mapLink(point)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-primary underline">
                      {point.label} · {point.latitude}, {point.longitude}<span className="sr-only"> en OpenStreetMap (abre en otra pestaña)</span>
                    </a>
                    {directionsButton(point, place + " · " + point.label)}
                  </li>
                ))}
              </ol>
            </details>
          ) : <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 text-body-md">
            <span className="font-mono">{lat}, {lon}</span>
            {directionsButton(points[0], place)}
            <a tabIndex={0} className="inline-flex min-h-11 items-center text-primary underline" href={href} target="_blank" rel="noopener noreferrer">Ver en OpenStreetMap<span className="sr-only"> (abre en otra pestaña)</span></a>
          </div>}
        </div>
      </dialog>
    </>
  );
}

function MapFrame({ place, src }: { place: string; src: string }) {
  const [loaded, setLoaded] = useState(false);
  const pending = !loaded;
  return (
    <div className="relative min-h-0 overflow-hidden bg-surface">
      <iframe className="block h-full w-full border-0" title={"Ubicación de " + place}
        src={src} referrerPolicy="no-referrer" tabIndex={pending ? -1 : 0}
        aria-busy={pending} onLoad={() => setLoaded(true)} />
      {pending && (
        <div role="status" aria-label="Cargando mapa" className="absolute inset-0 grid place-items-center bg-surface">
          <BrandSpinner />
        </div>
      )}
    </div>
  );
}
