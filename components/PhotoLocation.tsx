import { useState } from "react";

export type PhotoPoint = { latitude: string | number; longitude: string | number };

const field = "mt-1 block w-full min-w-0 rounded-md border border-outline bg-surface px-3 py-3 text-base font-normal";

export default function PhotoLocation({ number, point }: { number: number; point?: PhotoPoint }) {
  const [latitude, setLatitude] = useState(String(point?.latitude ?? ""));
  const [longitude, setLongitude] = useState(String(point?.longitude ?? ""));
  const hasPoint = Boolean(latitude || longitude);
  function valid(value: string, limit: number) {
    return /^[+-]?\d+(?:[.,]\d+)?$/.test(value) && Math.abs(Number(value.replace(",", "."))) <= limit;
  }
  const problem = hasPoint && (!valid(latitude, 90) || !valid(longitude, 180));

  return (
    <details className="min-w-0 text-label-lg" onInvalidCapture={event => { event.currentTarget.open = true; }}>
      <summary tabIndex={0} className="cursor-pointer py-3 text-primary [overflow-wrap:anywhere]">
        Ubicación de la foto {number}{hasPoint ? " · " + latitude + " / " + longitude : " (opcional)"}
      </summary>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="min-w-0">Latitud de la foto {number}
          <input name="photoLatitude" inputMode="decimal" value={latitude} maxLength={24} className={field}
            required={hasPoint} onChange={event => setLatitude(event.target.value)}
            ref={input => { input?.setCustomValidity(latitude && !valid(latitude, 90) ? "Indica una latitud entre −90 y 90." : ""); }} />
        </label>
        <label className="min-w-0">Longitud de la foto {number}
          <input name="photoLongitude" inputMode="decimal" value={longitude} maxLength={24} className={field}
            required={hasPoint} onChange={event => setLongitude(event.target.value)}
            ref={input => { input?.setCustomValidity(longitude && !valid(longitude, 180) ? "Indica una longitud entre −180 y 180." : ""); }} />
        </label>
      </div>
      {problem && <p className="mt-2 text-error">Indica la latitud entre −90 y 90 y la longitud entre −180 y 180, o borra las dos.</p>}
      {hasPoint && <button type="button" tabIndex={0} className="min-h-11 text-primary underline"
        onClick={() => { setLatitude(""); setLongitude(""); }}>Borrar ubicación de la foto {number}</button>}
    </details>
  );
}
