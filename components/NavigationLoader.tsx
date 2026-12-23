"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

// StoryGallery already has the full album list. Switching tabs only updates the URL.
const gallery = /^\/historias(?:\/[^/]+)?$/;

export default function NavigationLoader({ duration }: { duration: number }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const previous = useRef({ pathname, search });

  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const loader = document.querySelector<HTMLElement>(".brand-loader");
    const show = () => {
      if (!loader) return;
      loader.dataset.visible = "true";
      const animation = loader.animate({ visibility: ["visible", "visible"] }, duration);
      const clear = () => {
        if (!loader.getAnimations().some(item => item !== animation && item.playState === "running")) {
          delete loader.dataset.visible;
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
