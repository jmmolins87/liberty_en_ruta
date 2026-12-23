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
    const loader = document.querySelector(".brand-loader");
    const show = () => loader?.animate({ visibility: ["visible", "visible"] }, duration);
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
