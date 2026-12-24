"use client";

import { useEffect, useState } from "react";
import { directionsUrl, type Destination } from "@/lib/directions";
import BrandSpinner from "@/components/BrandSpinner";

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
      <div data-no-brand-overlay="">
        <p role="alert" className="text-body-lg text-on-surface-variant">
          No hemos podido obtener tu ubicación (permiso denegado, tiempo agotado o
          no disponible en este navegador). Activa el permiso de ubicación para
          esta pestaña y vuelve a intentarlo.
        </p>
        <p className="mt-6">
          <button tabIndex={0} type="button" onClick={() => window.location.reload()}
            className="inline-flex min-h-11 items-center rounded-full bg-primary px-gutter-lg text-label-lg text-on-primary">
            Reintentar
          </button>
        </p>
      </div>
    );
  }

  return (
    // No global brand overlay here: this page's own spinner is the loader
    // while the browser looks up the location (globals.css hides it).
    <div data-no-brand-overlay="" className="grid place-items-center gap-6 py-10 text-center">
      <BrandSpinner />
      <p role="status" aria-live="polite" className="text-body-lg text-on-surface-variant">
        {state === "buscando"
          ? "Buscando tu ubicación… Tu navegador te pedirá permiso; no la guardamos."
          : "Ubicación encontrada. Abriendo la ruta en Google Maps…"}
      </p>
    </div>
  );
}
