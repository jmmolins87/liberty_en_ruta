import { useRef, useState } from "react";
import type { Story } from "@/lib/stories";

export default function StoryMap({ point, place }: { point: NonNullable<Story["coordinates"]>; place: string }) {
  const { latitude: lat, longitude: lon } = point;
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLAnchorElement>(null);
  const href = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=13/${lat}/${lon}`;
  const bbox = [Math.max(-180, lon - 0.04), Math.max(-90, lat - 0.025), Math.min(180, lon + 0.04), Math.min(90, lat + 0.025)];
  const params = new URLSearchParams({ bbox: bbox.join(","), layer: "mapnik", marker: lat + "," + lon });

  return (
    <>
      <a href={href} ref={trigger} aria-haspopup="dialog" className="py-gutter-xs hover:underline" onClick={event => {
        event.preventDefault();
        setOpen(true);
        dialog.current?.showModal();
      }}>Ver en el mapa</a>
      <dialog ref={dialog} aria-labelledby="map-title" onClose={() => {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }} onClick={event => { if (event.currentTarget === event.target) dialog.current?.close(); }}
        className="m-auto w-[calc(100%-1rem)] max-w-4xl max-h-[94dvh] rounded-xl bg-surface-container-lowest text-on-surface backdrop:bg-black/45 backdrop:backdrop-blur-md">
        <div>
          <div className="flex items-center justify-between gap-3 p-gutter-md">
            <h2 id="map-title" className="font-headline text-title-lg [overflow-wrap:anywhere]">Mapa de {place}</h2>
            <button type="button" className="min-h-11 px-3 text-primary text-label-lg" onClick={() => dialog.current?.close()}>Cerrar mapa</button>
          </div>
          {open && <iframe className="block h-[60dvh] w-full border-0" title={"Ubicación de " + place}
            src={"https://www.openstreetmap.org/export/embed.html?" + params} referrerPolicy="no-referrer" />}
          <div className="flex flex-wrap justify-between gap-3 p-gutter-md">
            <span className="font-mono">{lat}, {lon}</span>
            <a className="text-primary underline" href={href}>Ver en OpenStreetMap</a>
          </div>
        </div>
      </dialog>
    </>
  );
}
