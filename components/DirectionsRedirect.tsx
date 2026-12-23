"use client";

import { useEffect, useState } from "react";
import { directionsUrl, type Destination } from "@/lib/directions";

type State = "buscando" | "redirigiendo" | "error";

const replace = (url: string) => window.location.replace(url);

// Runs only on /como-llegar, the visible intermediate page opened in its own
// tab from the story map: the story page itself never asks for location.
// On success this same tab continues to Google Maps with origin+destination;
// on denial, timeout or an unavailable API it stays here and offers the
// destination-only route instead of a blank tab.
export default function DirectionsRedirect({
  destination,
  navigate = replace,
}: {
  destination: Destination;
  navigate?: (url: string) => void;
}) {
  const [state, setState] = useState<State>("buscando");
  const { latitude, longitude } = destination;

  useEffect(() => {
    let active = true;
    if (!navigator.geolocation) {
      // Deferred so the error is not a synchronous setState in the effect.
      const timer = window.setTimeout(() => { if (active) setState("error"); }, 0);
      return () => { active = false; window.clearTimeout(timer); };
    }
    navigator.geolocation.getCurrentPosition(
      position => {
        if (!active) return;
        setState("redirigiendo");
        navigate(directionsUrl(
          { latitude, longitude },
          { latitude: position.coords.latitude, longitude: position.coords.longitude },
        ));
      },
      () => { if (active) setState("error"); },
      { timeout: 10000 },
    );
    return () => { active = false; };
  }, [latitude, longitude, navigate]);

  if (state === "error") {
    return (
      <div>
        <p role="alert" className="text-body-lg text-on-surface-variant">
          No hemos podido obtener tu ubicación (permiso denegado, tiempo agotado o
          no disponible en este navegador). Puedes abrir la ruta solo con el destino
          y elegir allí el punto de partida.
        </p>
        <p className="mt-6">
          <a tabIndex={0} href={directionsUrl(destination)}
            className="inline-flex min-h-11 items-center rounded-full bg-primary px-gutter-lg text-label-lg text-on-primary">
            Abrir ruta solo con el destino en Google Maps
          </a>
        </p>
      </div>
    );
  }

  return (
    <div>
      <p role="status" aria-live="polite" className="text-body-lg text-on-surface-variant">
        {state === "buscando"
          ? "Buscando tu ubicación… Tu navegador te pedirá permiso; no la guardamos."
          : "Ubicación encontrada. Abriendo la ruta en Google Maps…"}
      </p>
      <p className="mt-6 text-body-md text-on-surface-variant">
        ¿Prefieres no compartirla?{" "}
        <a tabIndex={0} href={directionsUrl(destination)} className="inline-flex min-h-11 items-center text-primary underline">
          Abrir la ruta solo con el destino
        </a>
      </p>
    </div>
  );
}
