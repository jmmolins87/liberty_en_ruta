"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

// Versioned so a completion recorded by an earlier build (or a demo visit
// in the same browser) cannot hide the tutorial from the real first login.
const storageKey = "liberty-member-tutorial-v2";
const forceKey = "liberty-member-tutorial-force";
const subscribeOnce = () => () => {};

function tutorialSeen() {
  try {
    // Just activated in this tab: always show it once, whatever was stored.
    if (window.sessionStorage.getItem(forceKey) === "1") return false;
    return window.localStorage.getItem(storageKey) === "done";
  } catch {
    return false;
  }
}

export default function MemberTutorial() {
  const seen = useSyncExternalStore(subscribeOnce, tutorialSeen, () => true);
  const [override, setShow] = useState<boolean | null>(null);
  const show = override ?? !seen;

  useEffect(() => {
    // Sliding session renewal, at most once per panel mount; the server
    // only reissues the cookie past half the session lifetime.
    const body = new FormData();
    body.set("action", "renew");
    fetch("/api/admin/login", { method: "POST", body, credentials: "same-origin" }).catch(() => {
      /* La sesión actual sigue valiendo hasta su caducidad. */
    });
  }, []);

  function finish() {
    try {
      window.localStorage.setItem(storageKey, "done");
      window.sessionStorage.removeItem(forceKey);
    } catch { /* Se podrá cerrar igualmente. */ }
    setShow(false);
  }

  if (!show) {
    return (
      <p className="mb-6">
        <button tabIndex={0} type="button" onClick={() => setShow(true)}
          className="min-h-11 text-label-lg text-primary underline">
          Ver tutorial de la membresía
        </button>
      </p>
    );
  }

  return (
    <section aria-labelledby="member-tutorial-title" className="mb-6 grid gap-3 rounded-xl bg-surface-container-low p-4 text-body-md">
      <h2 id="member-tutorial-title" className="font-headline text-title-lg">Bienvenida a tu diario: tutorial rápido</h2>
      <p>Esto es lo esencial para tu primer registro. Puedes volver a verlo cuando quieras con «Ver tutorial de la membresía».</p>
      <ol className="grid list-decimal gap-2 pl-5">
        <li>
          <strong>Tu acceso:</strong> entra con <strong className="whitespace-nowrap">admin@libertyenruta.com</strong> y la
          contraseña que elegiste al activar el regalo. Los códigos por correo sirven para confirmar subidas de
          fotos y llegan también a tu correo personal; no los compartas con nadie.
        </li>
        <li>
          <strong>Nueva historia:</strong> en este panel elige las fotos y completa título, lugar, fechas y relato.
          Al pulsar «Publicar historia» te enviaremos un código por correo para confirmar la subida.
        </li>
        <li>
          <strong>Editar historias, Mensajes y Ubicaciones:</strong> usa los enlaces de arriba para corregir historias
          ya publicadas, leer los mensajes que lleguen desde la web y revisar los lugares guardados.
        </li>
        <li>
          <strong>Instagram (opcional):</strong> si conectas <strong>@liberty_en_ruta</strong>, cada historia de la
          web se añadirá como historia de Instagram con sus datos, y si hay publicaciones nuevas en Instagram la web
          te preguntará si quieres actualizarla. Si todavía no está conectado, puedes publicar en la web con
          normalidad y conectarlo más adelante desde este panel.
        </li>
        <li>
          <strong>Seguridad:</strong> cierra sesión en dispositivos compartidos. Si olvidas la contraseña, usa
          «¿Has olvidado tu contraseña?» en la pantalla de acceso: el enlace llegará a admin@libertyenruta.com y a
          tu correo personal.
        </li>
      </ol>
      <p>
        <button tabIndex={0} type="button" onClick={finish}
          className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 py-2 text-label-lg text-on-primary">
          Entendido, empezar
        </button>
      </p>
    </section>
  );
}
