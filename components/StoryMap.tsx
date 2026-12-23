import { CookieSettings, useMapsAllowed } from "@/components/CookiePreferences";
import BrandSpinner from "@/components/BrandSpinner";
import { useRef, useState } from "react";
import AlbumMap from "@/components/AlbumMap";
import type { GeoPoint, Story } from "@/lib/stories";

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

export function directionsUrl(destination: GeoPoint, origin?: GeoPoint) {
  const params = new URLSearchParams({
    api: "1",
    destination: destination.latitude + "," + destination.longitude,
  });
  if (origin) params.set("origin", origin.latitude + "," + origin.longitude);
  return "https://www.google.com/maps/dir/?" + params;
}

export default function StoryMap({ points, place }: { points: MapPoint[]; place: string }) {
  const { latitude: lat, longitude: lon } = points[0];
  const mapsAllowed = useMapsAllowed();
  const [open, setOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState("");
  // The route link is built inside the modal and only opened when the reader
  // activates it: no blank tab is pre-opened while geolocation resolves.
  const [route, setRoute] = useState<{ href: string; label: string } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLAnchorElement>(null);
  const href = mapLink(points[0]);
  const bbox = [Math.max(-180, lon - 0.04), Math.max(-90, lat - 0.025), Math.min(180, lon + 0.04), Math.min(90, lat + 0.025)];
  const params = new URLSearchParams({ bbox: bbox.join(","), layer: "mapnik", marker: lat + "," + lon });

  // Location is requested only here, after the reader presses «Cómo llegar».
  // Nothing is sent to Google until they activate the resulting link.
  function howToGet(destination: GeoPoint, label: string) {
    if (locating) return;
    setNotice("");
    setRoute(null);
    const ready = (origin?: GeoPoint) => {
      setLocating(false);
      setRoute({ href: directionsUrl(destination, origin), label });
    };
    if (!navigator.geolocation) {
      setNotice("Tu navegador no comparte la ubicación; la ruta se abrirá solo con el destino.");
      return ready();
    }
    setLocating(true);
    setNotice("Buscando tu ubicación… Tu navegador te pedirá permiso; no se enviará nada a Google hasta que abras el enlace de la ruta.");
    navigator.geolocation.getCurrentPosition(
      position => {
        setNotice("Ubicación encontrada. Abre la ruta cuando quieras; Google Maps recibirá tu punto de partida y el destino.");
        ready({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      },
      () => {
        setNotice("Sin tu ubicación, la ruta se abrirá solo con el destino; elige allí el punto de partida.");
        ready();
      },
      { timeout: 10000 },
    );
  }

  const directionsButton = (destination: GeoPoint, label: string) => (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <button tabIndex={0} type="button" disabled={locating} aria-describedby="directions-privacy"
        onClick={() => howToGet(destination, label)}
        className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 py-2 text-label-lg text-on-primary disabled:opacity-50">
        {locating ? "Buscando tu ubicación…" : "Cómo llegar"}
      </button>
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
              «Cómo llegar» solo pide tu ubicación al pulsarlo. No la guardamos; si abres el enlace resultante, Google Maps recibirá tu punto de partida y el destino.
            </p>
            {notice && <p role="status" aria-live="polite" className="w-full text-body-md">{notice}</p>}
            {route && (
              <p className="w-full">
                <a tabIndex={0} href={route.href} target="_blank" rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 py-2 text-label-lg text-on-primary">
                  Abrir ruta a {route.label} en Google Maps<span className="sr-only"> (abre en otra pestaña)</span>
                </a>
              </p>
            )}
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
                    {directionsButton(point, point.label)}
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
