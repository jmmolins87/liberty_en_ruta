"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import logo from "@/resources/liberty.png";

type MenuProps = {
  active: string;
  links: string[][];
  children: ReactNode;
};

export default function MobileMenu({ active, links, children }: MenuProps) {
  const panel = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    function dismiss() {
      panel.current?.close();
    }
    desktop.addEventListener("change", dismiss);
    window.addEventListener("popstate", dismiss);
    window.addEventListener("pagehide", dismiss);
    return () => {
      desktop.removeEventListener("change", dismiss);
      window.removeEventListener("popstate", dismiss);
      window.removeEventListener("pagehide", dismiss);
    };
  }, []);

  function close() {
    const dialog = panel.current;
    if (!dialog?.open) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dialog.close();
      return;
    }
    const exit = dialog.animate(
      [{ clipPath: getComputedStyle(dialog).clipPath }, { clipPath: "inset(0 0 100%)" }],
      { duration: 220, easing: "ease-in", fill: "forwards" },
    );
    exit.onfinish = () => {
      dialog.close();
      exit.cancel();
    };
  }

  return (
    <>
      <button tabIndex={0} ref={trigger} type="button" aria-label="Abrir menú" aria-haspopup="dialog"
        aria-expanded={open} aria-controls="mobile-menu"
        className="grid size-11 place-items-center rounded-full border border-outline-variant text-primary md:hidden"
        onClick={() => { panel.current?.showModal(); setOpen(true); }}>
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M3 5h18M3 12h18M3 19h18" />
        </svg>
      </button>

      <dialog id="mobile-menu" ref={panel} aria-label="Menú principal"
        className="mobile-menu-panel overflow-y-auto bg-surface text-on-surface"
        onCancel={event => { event.preventDefault(); close(); }}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}>
        <div className="flex min-h-full flex-col">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-headline text-title-lg">
              <Image src={logo} alt="" width={40} height={40} className="rounded-full" />
              Liberty en ruta
            </div>
            <button tabIndex={0} type="button" aria-label="Cerrar menú" onClick={close}
              className="grid size-11 shrink-0 place-items-center rounded-full border border-outline-variant text-primary">
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="m5 5 14 14M19 5 5 19" />
              </svg>
            </button>
          </div>
          <nav aria-label="Navegación principal" className="my-auto py-8">
            {links.map(([href, label]) => (
              <Link tabIndex={0} key={href} href={href} prefetch={false} aria-current={active === href ? "page" : undefined}
                onClick={() => panel.current?.close()}
                className="flex items-center justify-between border-b border-outline-variant py-5 font-headline text-display-lg-mobile aria-[current=page]:text-primary aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8">
                {label}
                <span aria-hidden="true" className="material-symbols-outlined text-title-lg text-primary">&#xe5c8;</span>
              </Link>
            ))}
          </nav>
          {children && <div className="grid gap-3 [&_button]:w-full" onClickCapture={event => {
            if (event.target instanceof Element && event.target.closest("a")) panel.current?.close();
          }}>{children}</div>}
        </div>
      </dialog>
    </>
  );
}
