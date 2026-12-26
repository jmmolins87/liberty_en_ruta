"use client";

import { useId, useRef, useSyncExternalStore } from "react";

export type Choice = { maps: boolean; analytics: boolean };
const values: Record<string, Choice> = {
  "v2-all": { maps: true, analytics: true },
  "v2-maps": { maps: true, analytics: false },
  "v2-analytics": { maps: false, analytics: true },
  "v2-essential": { maps: false, analytics: false },
  // Choices saved before statistics existed never enable them silently.
  "maps-v1": { maps: true, analytics: false },
  "essential-v1": { maps: false, analytics: false },
};
const name = "liberty-consent";
const changed = "liberty:consent";
let temporary: string | null = null;

function readCookie(): string | null {
  try {
    const value = document.cookie.split("; ").find(part => part.startsWith(name + "="))?.slice(name.length + 1);
    return value && value in values ? value : null;
  } catch {
    return null;
  }
}

function subscribe(update: () => void) {
  window.addEventListener(changed, update);
  window.addEventListener("focus", update);
  window.addEventListener("pageshow", update);
  return () => {
    window.removeEventListener(changed, update);
    window.removeEventListener("focus", update);
    window.removeEventListener("pageshow", update);
  };
}

function useChoice(): Choice | null | undefined {
  const raw = useSyncExternalStore(subscribe, () => temporary ?? readCookie(), () => undefined);
  return raw === undefined ? undefined : raw ? values[raw] : null;
}

export function useMapsAllowed() {
  return useChoice()?.maps === true;
}

export function useAnalyticsAllowed() {
  return useChoice()?.analytics === true;
}

function save(choice: Choice) {
  const value = choice.maps && choice.analytics ? "v2-all"
    : choice.maps ? "v2-maps" : choice.analytics ? "v2-analytics" : "v2-essential";
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = name + "=" + value + "; Path=/; Max-Age=15552000; SameSite=Lax" + secure;
  } catch {
    // When the browser blocks storage the choice only lasts for this document.
  }
  temporary = readCookie() === value ? null : value;
  window.dispatchEvent(new Event(changed));
}

const button = "min-h-11 rounded-full border border-primary px-4 text-label-lg text-primary hover:bg-surface-container-low";

export function CookieSettings({ label = "Configurar cookies" }: { label?: string }) {
  const description = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const choice = useChoice();
  const allowed = choice?.maps === true;
  const analytics = choice?.analytics === true;
  return (
    <>
      <button tabIndex={0} type="button" className="min-h-11 text-label-lg text-primary underline underline-offset-4"
        aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>{label}</button>
      <dialog ref={dialog} aria-label="Preferencias de cookies"
        onClose={event => event.currentTarget.querySelector("form")?.reset()}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-surface-container-lowest p-6 text-left text-body-md text-on-surface shadow-xl backdrop:bg-black/45 backdrop:backdrop-blur-md">
        <h2 className="font-headline text-headline-lg-mobile">Preferencias de cookies</h2>
        <p className="my-4">Las cookies necesarias protegen el acceso y recuerdan tu elección durante 180 días. No usamos cookies de publicidad ni servicios de análisis de terceros. «Cómo llegar» es independiente: abre otra pestaña de esta web que solo allí pide tu ubicación y, con tu permiso, continúa a Google Maps.</p>
        <form key={`${allowed}-${analytics}`} onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          save({ maps: data.has("maps"), analytics: data.has("analytics") });
          dialog.current?.close();
        }}>
          <label className="flex min-h-11 items-center gap-3 text-label-lg">
            <input tabIndex={0} type="checkbox" name="maps" defaultChecked={allowed} aria-describedby={description} className="size-5 accent-primary" />
            Mapas de OpenStreetMap
          </label>
          <p id={description}>Al abrir un mapa, tu navegador comunica tu dirección IP y la zona mostrada a OpenStreetMap. Puedes desmarcar esta opción en cualquier momento.</p>
          <label className="mt-3 flex min-h-11 items-center gap-3 text-label-lg">
            <input tabIndex={0} type="checkbox" name="analytics" defaultChecked={analytics} className="size-5 accent-primary" />
            Estadísticas propias agregadas
          </label>
          <p>Contamos visitas, páginas y clics por día para saber qué historias se leen, sin guardar tu IP ni ningún identificador y sin enviar datos a terceros.</p>
          <a tabIndex={0} href="/cookies" className="inline-flex min-h-11 items-center text-primary underline">Política de cookies</a>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="submit" tabIndex={0} className="min-h-11 rounded-full bg-primary px-4 text-label-lg text-on-primary">Guardar preferencias</button>
            <button type="button" tabIndex={0} className={button} onClick={() => dialog.current?.close()}>Cancelar</button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function CookieNotice() {
  const choice = useChoice();
  if (choice !== null) return null;
  function choose(value: Choice) {
    save(value);
    document.getElementById("contenido")?.focus({ preventScroll: true });
  }
  return (
    // Fixed to the viewport so appearing/disappearing never shifts page content.
    <aside aria-label="Uso de cookies" className="fixed inset-x-0 bottom-0 z-40 max-h-[85dvh] overflow-y-auto border-t border-outline-variant bg-surface-container-lowest shadow-[0_-8px_30px_rgb(18_29_36/0.18)]">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-gutter-md py-4 text-body-md lg:flex-row lg:items-center lg:justify-between md:px-page-margin">
        <p className="max-w-2xl"><strong>Cookies, mapas y estadísticas.</strong> Usamos cookies necesarias para el acceso y tus preferencias.
          Si lo autorizas, al abrir un mapa OpenStreetMap recibirá tu IP y la zona consultada, y contaremos visitas y clics de forma agregada, sin identificadores.
          Tu ubicación solo se pide en la pestaña que abre «Cómo llegar», nunca en la historia.{" "}
          <a tabIndex={0} href="/cookies" className="inline-flex min-h-11 items-center text-primary underline">Más información</a>
        </p>
        <div className="flex shrink-0 flex-wrap items-center gap-x-4">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" tabIndex={0} className={button} onClick={() => choose({ maps: false, analytics: false })}>Rechazar</button>
            <button type="button" tabIndex={0} className={button} onClick={() => choose({ maps: true, analytics: true })}>Aceptar</button>
          </div>
          <CookieSettings label="Configurar" />
        </div>
      </div>
    </aside>
  );
}
