"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { CONTACT_ENABLED } from "@/lib/features";

/**
 * Menú de navegación móvil con efecto cortina a pantalla completa.
 *
 * - Botón hamburguesa visible solo en breakpoint móvil.
 * - Overlay cortina (position: fixed, inset: 0) que cubre toda la pantalla.
 * - Cierre automático al navegar, al pulsar Escape, o al seleccionar un enlace.
 * - Manejo de foco: al abrir mueve el foco al primer enlace; al cerrar lo retorna al botón.
 * - Bloquea el scroll del body mientras está abierto.
 * - Respeta prefers-reduced-motion (sin animación de entrada/salida).
 */
export default function MobileMenu() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);

  // Cerrar menú al cambiar de ruta (clic en enlace o navegación por historial)
  useEffect(() => {
    if (open) {
      startTransition(() => setOpen(false));
    }
  }, [pathname, open]);

  // Bloquear scroll del body mientras el menú está abierto
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // Mover foco al primer enlace al abrir el menú
  useEffect(() => {
    if (open) {
      firstLinkRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  const toggle = useCallback(() => setOpen((prev) => !prev), []);

  const close = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus({ preventScroll: true });
  }, []);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
      }
    },
    [close]
  );

  const links = [
    ["/", "Inicio"],
    ["/historias", "Historias"],
    ...(CONTACT_ENABLED ? [["/contacto", "Contacto"]] : []),
  ];

  return (
    <>
      {/* Botón hamburguesa: visible solo en móvil (md:hidden lo oculta en desktop) */}
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "Cerrar menú" : "Abrir menú"}
        onClick={toggle}
        onKeyDown={handleKeyDown}
        className="md:hidden flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container hover:text-primary transition-colors duration-state-change"
      >
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-title-md"
        >
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      {/* Overlay cortina a pantalla completa */}
      <nav
        id="mobile-menu"
        role="navigation"
        aria-label="Menú principal"
        aria-hidden={!open}
        className={`mobile-menu-panel fixed inset-0 z-[60] flex flex-col bg-surface text-on-surface ${open ? "open" : ""}`}
      >
        {/* Fondo del overlay (animado mediante .mobile-menu-panel.open en CSS) */}
        <div className="absolute inset-0 bg-surface/95 backdrop-blur-sm" />

        <div className="relative z-10 flex flex-col h-full gap-gutter-md p-gutter-lg">
          <button
            type="button"
            onClick={close}
            aria-label="Cerrar menú"
            className="self-end p-gutter-sm text-on-surface-variant hover:text-primary transition-colors"
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-title-md"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>

          {links.map(([href, label], i) => (
            <Link
              key={href}
              href={href}
              onClick={close}
              ref={i === 0 ? firstLinkRef : undefined}
              className="px-gutter-md py-gutter-md text-label-lg font-body transition-colors hover:bg-surface-container-low hover:text-primary rounded-lg"
              aria-current={pathname === href ? "page" : undefined}
            >
              {label}
            </Link>
          ))}

          <a
            href="/admin"
            onClick={close}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-label-lg text-on-primary hover:bg-primary-container mt-gutter-md self-start"
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="12" cy="7" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
            Acceder
          </a>
        </div>
      </nav>
    </>
  );
}
