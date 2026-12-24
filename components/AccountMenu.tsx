"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

export function LogoutButton({ withLabel = false }: { withLabel?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function logout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const response = await fetch("/api/admin/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      window.location.replace("/");
    } catch {
      setBusy(false);
      setError(true);
    }
  }

  return (
    <form method="post" action="/api/admin/logout" onSubmit={logout} className="relative justify-self-center in-[dialog]:w-full in-[dialog]:justify-self-stretch">
      <button tabIndex={0} disabled={busy} aria-label="Cerrar sesión" title="Cerrar sesión" aria-busy={busy}
        className={`inline-flex items-center justify-center gap-2 text-label-lg disabled:opacity-60 in-[dialog]:min-h-12 in-[dialog]:w-full in-[dialog]:rounded-full in-[dialog]:bg-primary in-[dialog]:px-6 in-[dialog]:text-on-primary ${withLabel
          ? "min-h-11 whitespace-nowrap rounded-lg px-4 text-primary hover:bg-surface-container-low"
          : "size-11 rounded-full bg-primary text-on-primary hover:bg-primary-container"}`}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5M9 12h12m-5-5 5 5-5 5" />
        </svg>
        <span className={withLabel ? undefined : "hidden in-[dialog]:inline"}>Cerrar sesión</span>
      </button>
      {error && <p role="alert" className="absolute right-0 top-full w-52 rounded-lg bg-surface-container-lowest p-3 text-error shadow-md in-[dialog]:bottom-full in-[dialog]:top-auto">
        No se pudo cerrar la sesión. Inténtalo otra vez.
      </p>}
    </form>
  );
}

export default function AccountMenu({ initial }: { initial: string }) {
  const [open, setOpen] = useState(false);
  const link = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (link.current?.parentElement?.contains(document.activeElement)) link.current.focus();
      setOpen(false);
    }
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [open]);

  return (
    <div className="relative flex items-center justify-self-center gap-3"
      onPointerEnter={event => { if (event.pointerType === "mouse") setOpen(true); }}
      onPointerLeave={event => { if (!event.currentTarget.matches(":focus-within")) setOpen(false); }}
      onFocus={event => { if (event.target.matches(":focus-visible")) setOpen(true); }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <a tabIndex={0} ref={link} href="/admin" aria-label="Área de miembros"
        className="grid size-11 place-items-center rounded-full bg-primary text-label-lg text-on-primary hover:bg-primary-container">
        {initial}
      </a>
      <div className={`absolute right-0 top-full pt-2 in-[dialog]:static in-[dialog]:block in-[dialog]:pt-0 ${open ? "block" : "hidden"}`}>
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-1 shadow-md">
          <LogoutButton withLabel />
        </div>
      </div>
    </div>
  );
}
