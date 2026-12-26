"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useAnalyticsAllowed } from "@/components/CookiePreferences";

function send(body: Record<string, unknown>) {
  const payload = JSON.stringify(body);
  if (!navigator.sendBeacon?.("/api/analytics", new Blob([payload], { type: "application/json" }))) {
    void fetch("/api/analytics", {
      method: "POST", body: payload, keepalive: true,
      headers: { "content-type": "application/json" },
    }).catch(() => undefined);
  }
}

function referrerKind() {
  try {
    const host = new URL(document.referrer).hostname;
    if (host === location.hostname) return "directo";
    if (host.endsWith("instagram.com")) return "instagram";
    if (host.includes("google.")) return "google";
    return "otro";
  } catch {
    return "directo";
  }
}

function clickKind(anchor: HTMLAnchorElement) {
  const href = anchor.getAttribute("href") ?? "";
  if (href.startsWith("mailto:")) return { kind: "correo" };
  if (href.includes("instagram.com")) return { kind: "instagram" };
  if (href.startsWith("#carrusel")) return { kind: "explorar" };
  const story = href.match(/^\/historias\/([a-z0-9-]+)/);
  if (story) return { kind: "historia", target: story[1] };
  if (href === "/historias") return { kind: "historias" };
  if (href === "/contacto") return { kind: "contacto" };
  if (href.includes("como-llegar") || href.includes("google.com/maps")) return { kind: "como-llegar" };
  if (/^https?:\/\//.test(href) && !href.includes(location.hostname)) return { kind: "externo" };
  return null;
}

// Consent-gated own analytics: path/kind and coarse categories only, no
// identifiers. Admin routes and member/demo sessions are never counted.
export default function AnalyticsTracker() {
  const allowed = useAnalyticsAllowed();
  const pathname = usePathname();
  const counted = useRef<string | null>(null);

  useEffect(() => {
    if (!allowed || !pathname || pathname.startsWith("/admin")) return;
    if (counted.current === pathname) return;
    counted.current = pathname;
    let visit = false;
    try {
      visit = !sessionStorage.getItem("liberty-visit");
      if (visit) sessionStorage.setItem("liberty-visit", "1");
    } catch { /* storage unavailable: count the pageview only */ }
    send({
      type: "pageview", path: pathname, visit,
      referrer: visit ? referrerKind() : undefined,
      device: window.innerWidth < 768 ? "movil" : "ordenador",
    });
  }, [allowed, pathname]);

  useEffect(() => {
    if (!allowed) return;
    const onClick = (event: MouseEvent) => {
      if (location.pathname.startsWith("/admin")) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const classified = clickKind(anchor);
      if (classified) send({ type: "click", path: location.pathname, ...classified });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, [allowed]);

  return null;
}
