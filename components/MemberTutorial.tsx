"use client";

import { useState, useSyncExternalStore } from "react";

const storageKey = "liberty-member-tutorial-v1";
const subscribeOnce = () => () => {};

function tutorialSeen() {
  try {
    return window.localStorage.getItem(storageKey) === "done";
  } catch {
    return false;
  }
}

export default function MemberTutorial() {
  const seen = useSyncExternalStore(subscribeOnce, tutorialSeen, () => true);
  const [override, setShow] = useState<boolean | null>(null);
  const show = override ?? !seen;

  function finish() {
    try { window.localStorage.setItem(storageKey, "done"); } catch { /* Se podrá cerrar igualmente. */ }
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
          contraseña que elegiste al activar el regalo. El código por correo solo sirve para activar la cuenta y para
          confirmar subidas de fotos; no lo compartas con nadie.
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
          <strong>Instagram:</strong> si conectas <strong>@liberty_en_ruta</strong>, cada historia de la web se añadirá
          como historia de Instagram con sus datos, y si hay publicaciones nuevas en Instagram la web te preguntará si
          quieres actualizarla. Si ves «pendiente de configurar», pulsa <strong>Configurar ahora</strong> y sigue los pasos.
        </li>
        <li>
          <strong>Seguridad:</strong> cierra sesión en dispositivos compartidos. Si olvidas la contraseña, usa
          «¿Has olvidado tu contraseña?» en la pantalla de acceso.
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
