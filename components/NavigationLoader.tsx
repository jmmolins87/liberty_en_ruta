"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

// StoryGallery already has the full album list. Switching tabs only updates the URL.
const gallery = /^\/historias(?:\/[^/]+)?$/;

export default function NavigationLoader({ duration }: { duration: number }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const previous = useRef({ pathname, search });

  // The loader is CSS-visible from the first paint (scripting: enabled).
  // On mount, hide it after the minimum duration unless a loading marker is
  // still on the page (same retry rule as show() below).
  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (pathname === "/como-llegar") return;
    const loader = document.querySelector<HTMLElement>(".brand-loader");
    if (!loader) return;
    let timer = 0;
    const hide = () => {
      if (document.querySelector("[data-brand-loading]")) {
        timer = window.setTimeout(hide, 250);
        return;
      }
      loader.dataset.visible = "false";
    };
    timer = window.setTimeout(hide, duration);
    return () => window.clearTimeout(timer);
  }, [duration, pathname]);

  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // /como-llegar shows its own spinner while searching; no global overlay.
    if (pathname === "/como-llegar") {
      previous.current = { pathname, search };
      return;
    }
    const loader = document.querySelector<HTMLElement>(".brand-loader");
    const show = () => {
      if (!loader) return;
      loader.dataset.visible = "true";
      const animation = loader.animate({ visibility: ["visible", "visible"] }, duration);
      const clear = () => {
        // Keep the loader up while a loading marker is still on the page;
        // hide it once the marker unmounts (retry until then).
        if (document.querySelector("[data-brand-loading]")) {
          window.setTimeout(clear, 250);
          return;
        }
        if (!loader.getAnimations().some(item => item !== animation && item.playState === "running")) {
          loader.dataset.visible = "false";
        }
      };
      animation.finished.then(clear, clear);
      window.setTimeout(clear, duration + 1500);
    };
    const restore = (event: PageTransitionEvent) => { if (event.persisted) show(); };
    // The initial HTML already showed the loader. Never replay it at hydration.
    const last = previous.current;
    const storyChange = last.pathname !== pathname && gallery.test(last.pathname) && gallery.test(pathname);
    if (!storyChange && (last.pathname !== pathname || last.search !== search)) show();
    previous.current = { pathname, search };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [pathname, search, duration]);

  return null;
}
