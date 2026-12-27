"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Place = { location: string; region: string; latitude: string; longitude: string };
type Defaults = Place & { title: string };
type Fields = Defaults & { country: string; city: string };
type Option = Place & { country: string; detail?: string };
type Results = { options: Option[]; total: number; exact: number };
type Source = "title" | "country" | "city" | "location" | "point";
type Query = { source: Source; params: Record<string, string>; offset: number; fieldName?: keyof Fields };

const field = "block min-w-0 text-label-lg";
const input = "block w-full min-w-0 rounded-md border border-outline bg-surface py-3 pr-11 pl-3 text-base font-normal text-on-surface";

function countryName(code: string) {
  if (!code) return "";
  try {
    return new Intl.DisplayNames(["es"], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

export default function PlaceFields({ defaults, editing = false, children }: {
  defaults?: Partial<Defaults>; editing?: boolean; children?: ReactNode;
}) {
  const [changes, setChanges] = useState<Partial<Fields>>({});
  const [customTitle, setCustomTitle] = useState(editing && defaults?.title !== defaults?.location);
  const [linked, setLinked] = useState(true);
  const [results, setResults] = useState<(Results & Query) | null>(null);
  const [message, setMessage] = useState("");
  const [searching, setSearching] = useState<keyof Fields | null>(null);
  // A chosen site (La Alhambra) survives coordinate tweaks; a town is
  // replaced by the nearest town to the new point.
  const [siteChosen, setSiteChosen] = useState(false);
  const active = useRef<AbortController | null>(null);
  const hasTitle = Boolean(children);
  // Stored stories only keep location + region. Ciudad/región starts from the
  // region and Lugar (opcional) from the location when it adds something, so
  // "La Alhambra / Granada" and "Orihuela del Tremedal / Teruel" both read
  // naturally and saving an untouched story keeps its exact values.
  const initial: Fields = {
    title: defaults?.title ?? "",
    country: defaults?.location || defaults?.region ? "" : "España",
    city: defaults?.region ?? "",
    location: defaults?.location && defaults.location !== defaults.region ? defaults.location : "",
    region: defaults?.region ?? "",
    latitude: defaults?.latitude ?? "",
    longitude: defaults?.longitude ?? "",
  };
  const values = { ...initial, ...changes };
  useEffect(() => () => active.current?.abort(), []);

  function stop() {
    active.current?.abort();
    setResults(null);
    setMessage("");
    setSearching(null);
  }

  function apply(place: Option, source: Source, automatic = false) {
    if (source === "title") setCustomTitle(!linked);
    if (linked && source !== "point" && source !== "country") {
      setSiteChosen(source !== "city" && Boolean(place.detail));
    }
    setChanges(previous => {
      const current = { ...initial, ...previous };
      if (!linked && source !== "point") {
        if (source === "country") return { ...previous, country: place.location };
        if (source === "city") return { ...previous, city: place.location, region: place.region || current.region };
        if (source === "title") return { ...previous, title: place.location };
        return { ...previous, location: place.location };
      }
      const next = { ...previous };
      if (source === "country") {
        next.country = place.location;
        return next;
      }
      if (source !== "point") {
        next.latitude = place.latitude;
        next.longitude = place.longitude;
      }
      if (place.country) next.country = countryName(place.country);
      if (source === "city" || source === "point") {
        next.city = place.location;
        next.region = place.region || place.location;
        if (source === "city") next.location = "";
        else if (!siteChosen) next.location = place.location;
      } else {
        next.location = place.location;
        next.city = place.detail || place.region || current.city;
        next.region = place.region || current.region;
      }
      // Keep a custom travel headline, even when the map point changes.
      if (hasTitle && (source === "title" ? !automatic : !customTitle)) next.title = place.location;
      return next;
    });
  }

  function search(query: Query) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setMessage("Buscando lugares y sitios…");
    setSearching(query.fieldName ?? (query.source === "point" ? "latitude" : query.source));
    const timer = window.setTimeout(async () => {
      const form = new FormData();
      for (const [key, value] of Object.entries(query.params)) form.set(key, value);
      form.set("offset", String(query.offset));
      try {
        const timeout = window.setTimeout(() => active.current?.abort(), 6000);
        const response = await fetch("/api/admin/photo-location", {
          method: "POST", body: form, signal,
        }).finally(() => window.clearTimeout(timeout));
        if (!response.ok) throw new Error();
        const data: Results = await response.json();
        if (signal.aborted) return;
        setResults({ ...data, ...query });
        setMessage(data.total ? "" : "Sin coincidencias. Puedes rellenar los campos a mano.");
        if (linked && query.offset === 0 && data.options.length &&
            (query.source === "point" || (data.exact === 1 && query.source !== "country"))) {
          apply(data.options[0], query.source, true);
        }
      } catch {
        if (!signal.aborted) setMessage("No se pudieron consultar los lugares. Puedes escribir los datos a mano.");
      } finally {
        if (active.current === controller) setSearching(null);
      }
    }, query.offset ? 0 : 300);
    signal.addEventListener("abort", () => window.clearTimeout(timer), { once: true });
  }

  function change(event: React.ChangeEvent<HTMLInputElement>) {
    const name = (event.currentTarget.name === "place" ? "location" : event.currentTarget.name) as keyof Fields;
    const value = event.currentTarget.value;
    if (name === "title") setCustomTitle(Boolean(value.trim()));
    setChanges(previous => ({ ...previous, [name]: value }));
    stop();
    const context = {
      ...(values.country.trim() ? { country: values.country.trim() } : {}),
      ...(values.city.trim() ? { city: values.city.trim() } : {}),
    };
    if (name === "country" || name === "city" || name === "location" || name === "title") {
      if (value.trim().length >= 2) {
        search({
          source: name, fieldName: name, offset: 0,
          params: {
            query: value.trim(),
            ...(name === "country" ? { field: "country" } : {}),
            ...(name === "city" ? { field: "city", ...(context.country ? { country: context.country } : {}) } : {}),
            ...(name === "location" ? { field: "place", ...context } : {}),
            ...(name === "title" && context.country ? { country: context.country } : {}),
          },
        });
      }
    } else if (name === "latitude" || name === "longitude") {
      const point = { ...values, [name]: value };
      const latitude = point.latitude.trim().replace(",", ".");
      const longitude = point.longitude.trim().replace(",", ".");
      if ([latitude, longitude].every(part => /^[+-]?\d+(?:\.\d+)?$/.test(part)) &&
          Math.abs(Number(latitude)) <= 90 && Math.abs(Number(longitude)) <= 180) {
        search({ source: "point", fieldName: name, params: { latitude, longitude, options: "true" }, offset: 0 });
      }
    }
  }

  function options(source: Source) {
    if (!results?.options.length || results.source !== source) return null;
    const end = results.offset + results.options.length;
    const label = source === "country"
      ? "Elige un país:"
      : "Elige una para rellenar país, ciudad/región, lugar y coordenadas:";
    return (
      <div className="grid min-w-0 gap-2 rounded-md bg-surface-container-low p-3">
        <p className={field} id={"place-options-" + source}>Coincidencias ({results.offset + 1}–{end} de {results.total}). {label}</p>
        <ul role="listbox" aria-label="Coincidencias" className="grid max-h-72 gap-1 overflow-y-auto">
          {results.options.map((place, i) => {
            const parts = [place.location,
              ...(place.detail && place.detail !== place.location && place.detail !== place.region ? [place.detail] : []),
              place.region, place.country].filter(Boolean);
            return <li key={i}>
              <button tabIndex={0} type="button" role="option" aria-selected="false"
                className="w-full cursor-pointer rounded-md border border-outline bg-surface px-3 py-3 text-left text-base text-on-surface hover:bg-surface-container"
                onClick={() => { apply(place, source); stop(); }}>
                {parts.join(" · ")}{place.latitude && place.longitude ? ` (${place.latitude}, ${place.longitude})` : ""}
              </button>
            </li>;
          })}
        </ul>
        {results.total > 20 && <div className="flex justify-between gap-3 text-label-lg text-primary">
          <button tabIndex={0} type="button" className="py-2 disabled:opacity-50" disabled={!results.offset}
            onClick={() => search({ source, params: results.params, offset: results.offset - 20 })}>Anteriores</button>
          <button tabIndex={0} type="button" className="py-2 disabled:opacity-50" disabled={end >= results.total}
            onClick={() => search({ source, params: results.params, offset: end })}>Siguientes</button>
        </div>}
      </div>
    );
  }

  function placeInput(name: keyof Fields, props: React.InputHTMLAttributes<HTMLInputElement>) {
    const busy = searching === name;
    return (
      <span className="relative mt-2 block">
        <input {...props} name={name === "location" ? "place" : name} value={values[name]} onChange={change} className={input}
          aria-busy={busy || undefined} />
        {busy && <span role="status" aria-label="Cargando opciones"
          className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 rounded-full border-[3px] border-primary/20 border-t-primary motion-safe:animate-spin" />}
      </span>
    );
  }

  const required = !editing && !(defaults?.latitude && defaults?.longitude);
  return (
    <>
      <div className="grid gap-1">
        <label className="flex items-center gap-2 py-2 text-label-lg">
          <input tabIndex={0} type="checkbox" checked={linked} className="size-5 accent-primary" onChange={event => {
            stop();
            setLinked(event.target.checked);
          }} /> Vincular los campos
        </label>
        <p className="text-body-md text-on-surface-variant">
          {linked ? "Elige país y ciudad o región, y si quieres un sitio concreto de esa ciudad en Lugar (opcional). También puedes escribir ambas coordenadas."
            : "Cada campo se edita por separado. Las sugerencias siguen disponibles."}
        </p>
      </div>
      {hasTitle && <label className={field}>Título{placeInput("title", { required: true, maxLength: 120 })}</label>}
      {options("title")}
      {children}
      {hasTitle && !editing && defaults && (!values.city.trim() && !values.location.trim()) &&
        <p role="status">{defaults.latitude && defaults.longitude
          ? "Las fotos traen coordenadas en sus metadatos: la ciudad se completará automáticamente si la dejas vacía."
          : "Completa la ciudad o región que falte."}</p>}
      <div className="grid gap-5 sm:grid-cols-3">
        <label className={field}>País{placeInput("country", { autoComplete: "off", placeholder: "Escribe un país", required, maxLength: 120 })}</label>
        <label className={field}>Ciudad o región{placeInput("city", { autoComplete: "off", placeholder: "Escribe una ciudad o región", required, maxLength: 120 })}</label>
        <label className={field}>Lugar (opcional){placeInput("location", { autoComplete: "off", placeholder: "Un sitio de la ciudad", maxLength: 120 })}</label>
      </div>
      {options("country")}
      {options("city")}
      {options("location")}
      {/* Stored shape stays location + region: the optional site wins as
          location, otherwise the city does. */}
      <input type="hidden" name="location" value={values.location.trim() || values.city.trim()} />
      <input type="hidden" name="region" value={values.region.trim() || values.city.trim()} />
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={field}>Latitud{hasTitle && " (opcional)"}{placeInput("latitude", { inputMode: "decimal" })}</label>
        <label className={field}>Longitud{hasTitle && " (opcional)"}{placeInput("longitude", { inputMode: "decimal" })}</label>
      </div>
      {options("point")}
      {message && <p role="status" className="text-body-md">{message}</p>}
    </>
  );
}
