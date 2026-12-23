import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import BrandSpinner, { minimumDuration } from "@/components/BrandSpinner";
import type { MapPoint } from "@/components/StoryMap";

export default function AlbumMap({ points }: { points: MapPoint[] }) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [elapsed, setElapsed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const element = host.current!;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    const minimum = window.setTimeout(() => setElapsed(true), minimumDuration);
    const timeout = window.setTimeout(() => setStatus("failed"), 15000);
    async function init() {
      const L = await import("leaflet");
      if (disposed) return;
      const map = L.map(element, { zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false });
      const resize = new ResizeObserver(() => map.invalidateSize({ animate: false }));
      cleanup = () => { resize.disconnect(); map.remove(); };
      resize.observe(element);
      const positions = points.map(({ latitude, longitude }): [number, number] => [latitude, longitude]);
      map.fitBounds(positions, { padding: [30, 45], maxZoom: 18 });
      let loaded = false;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, keepBuffer: 1,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).on("tileload", () => { loaded = true; }).once("load", () => {
        if (disposed) return;
        window.clearTimeout(timeout);
        setStatus(loaded ? "ready" : "failed");
      }).addTo(map);
      points.forEach(({ label, latitude, longitude }, index) => {
        const name = (index + 1) + " · " + label;
        const icon = L.divIcon({ className: "album-pin", html: String(index + 1), iconSize: [36, 36], iconAnchor: [18, 36] });
        const marker = L.marker(positions[index], { icon, title: name }).addTo(map);
        marker.getElement()?.setAttribute("aria-label", name);
        const description = document.createElement("p");
        description.textContent = name + " · " + latitude + ", " + longitude;
        marker.bindPopup(description, { offset: [0, -30] });
      });
    }
    init().catch(() => { if (!disposed) setStatus("failed"); });
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      window.clearTimeout(minimum);
      cleanup?.();
    };
  }, [points, attempt]);

  const pending = status === "loading" || !elapsed;
  return (
    <div className="relative isolate min-h-0 bg-surface">
      <div ref={host} role="region" aria-label="Mapa de las paradas" className="relative z-0 h-full" inert={pending || status === "failed"} />
      {pending ? (
        <div role="status" aria-label="Cargando mapa" className="absolute inset-0 z-10 grid place-items-center bg-surface">
          <BrandSpinner />
        </div>
      ) : status === "failed" && (
        <div className="absolute inset-0 z-10 grid place-content-center bg-surface px-4 text-center">
          <p role="alert">No se pudo cargar el mapa. Puedes consultar los puntos debajo.</p>
          <button type="button" tabIndex={0} className="min-h-11 text-primary underline"
            onClick={() => { setElapsed(false); setStatus("loading"); setAttempt(value => value + 1); }}>Volver a intentar</button>
        </div>
      )}
    </div>
  );
}
