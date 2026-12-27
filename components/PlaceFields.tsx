"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Place = { location: string; region: string; latitude: string; longitude: string };
type Fields = Place & { title: string };
type Option = Place & { country: string };
type Results = { options: Option[]; total: number; exact: number };
type Source = "title" | "location" | "region" | "point";
type Query = { source: Source; params: Record<string, string>; offset: number };

const field = "block min-w-0 text-label-lg";
const input = "mt-2 block w-full min-w-0 rounded-md border border-outline bg-surface px-3 py-3 text-base font-normal text-on-surface";
const empty = { location: "", region: "", latitude: "", longitude: "", title: "" };

export default function PlaceFields({ defaults, editing = false, children }: {
  defaults?: Partial<Fields>; editing?: boolean; children?: ReactNode;
}) {
  const [changes, setChanges] = useState<Partial<Fields>>({});
  const [customTitle, setCustomTitle] = useState(editing && defaults?.title !== defaults?.location);
  const [linked, setLinked] = useState(true);
  const [results, setResults] = useState<(Results & Query) | null>(null);
  const [message, setMessage] = useState("");
  const active = useRef<AbortController | null>(null);
  const values = { ...empty, ...defaults, ...changes };
  const hasTitle = Boolean(children);
  useEffect(() => () => active.current?.abort(), []);

  function stop() {
    active.current?.abort();
    setResults(null);
    setMessage("");
  }

  function apply(place: Option, source: Source, automatic = false) {
    if (source === "title") setCustomTitle(!linked);
    setChanges(previous => {
      if (!linked && source !== "point") return { ...previous, [source]: source === "region" ? place.region || place.country : place.location };
      const next = { ...previous };
      if (source !== "point" || !linked) {
        next.latitude = place.latitude;
        next.longitude = place.longitude;
      }
      if (linked) {
        next.location = place.location;
        next.region = place.region || place.country;
        // Keep a custom travel headline, even when the map point changes.
        if (hasTitle && (source === "title" ? !automatic : !customTitle)) next.title = place.location;
      }
      return next;
    });
  }

  function search(query: Query) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setMessage("Buscando localidades…");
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
        if (linked && query.offset === 0 && data.options.length && (query.source === "point" || data.exact === 1)) {
          apply(data.options[0], query.source, true);
        }
      } catch {
        if (!signal.aborted) setMessage("No se pudieron consultar las localidades. Puedes escribir los datos a mano.");
      }
    }, query.offset ? 0 : 300);
    signal.addEventListener("abort", () => window.clearTimeout(timer), { once: true });
  }

  function change(event: React.ChangeEvent<HTMLInputElement>) {
    const name = event.currentTarget.name as keyof Fields;
    const value = event.currentTarget.value;
    if (name === "title") setCustomTitle(Boolean(value.trim()));
    setChanges(previous => ({ ...previous, [name]: value }));
    stop();
    if (name === "title" || name === "location" || name === "region") {
      if (value.trim().length >= 2) search({ source: name, params: { query: value.trim(), ...(name === "region" ? { field: "region" } : {}) }, offset: 0 });
    } else if (name === "latitude" || name === "longitude") {
      const point = { ...values, [name]: value };
      const latitude = point.latitude.trim().replace(",", ".");
      const longitude = point.longitude.trim().replace(",", ".");
      if ([latitude, longitude].every(part => /^[+-]?\d+(?:\.\d+)?$/.test(part)) &&
          Math.abs(Number(latitude)) <= 90 && Math.abs(Number(longitude)) <= 180) {
        search({ source: "point", params: { latitude, longitude, options: "true" }, offset: 0 });
      }
    }
  }

  function options(source: Source) {
    if (!results?.options.length || results.source !== source) return null;
    const end = results.offset + results.options.length;
    return (
      <div className="grid min-w-0 gap-2 rounded-md bg-surface-container-low p-3">
        <p className={field} id={"place-options-" + source}>Coincidencias ({results.offset + 1}–{end} de {results.total}). Elige una para rellenar lugar, región y coordenadas:</p>
        <ul role="listbox" aria-labelledby={"place-options-" + source} className="grid max-h-72 gap-1 overflow-y-auto">
          {results.options.map((place, i) => <li key={i}>
            <button tabIndex={0} type="button" role="option" aria-selected="false"
              className="w-full cursor-pointer rounded-md border border-outline bg-surface px-3 py-3 text-left text-base text-on-surface hover:bg-surface-container"
              onClick={() => { apply(place, source); stop(); }}>
              {[place.location, place.region, place.country].filter(Boolean).join(" · ")} ({place.latitude}, {place.longitude})
            </button>
          </li>)}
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
          {linked ? "Busca por nombre, provincia o región y elige de la lista, o escribe ambas coordenadas. Se conserva el punto exacto y se sugiere la localidad más cercana."
            : "Cada campo se edita por separado. Las sugerencias siguen disponibles."}
        </p>
      </div>
      {hasTitle && <label className={field}>Título<input name="title" value={values.title} onChange={change} className={input} required maxLength={120} /></label>}
      {options("title")}
      {children}
      {hasTitle && !editing && defaults && (!values.location.trim() || !values.region.trim()) &&
        <p role="status">{defaults.latitude && defaults.longitude
          ? "Las fotos traen coordenadas en sus metadatos: el lugar se completará automáticamente si lo dejas vacío."
          : "Completa el lugar y la provincia o región que falten."}</p>}
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={field}>Lugar<input autoComplete="off" placeholder="Escribe un lugar" name="location" value={values.location} onChange={change} className={input} required={!editing && !(defaults?.latitude && defaults?.longitude)} maxLength={120} /></label>
        <label className={field}>Provincia o región<input name="region" value={values.region} onChange={change} className={input} autoComplete="off" placeholder="Escribe una provincia o región" required={!editing && !(defaults?.latitude && defaults?.longitude)} maxLength={120} /></label>
      </div>
      {options("location")}
      {options("region")}
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={field}>Latitud{hasTitle && " (opcional)"}<input name="latitude" value={values.latitude} onChange={change} className={input} inputMode="decimal" /></label>
        <label className={field}>Longitud{hasTitle && " (opcional)"}<input name="longitude" value={values.longitude} onChange={change} className={input} inputMode="decimal" /></label>
      </div>
      {options("point")}
      {message && <p role="status" className="text-body-md">{message}</p>}
    </>
  );
}
