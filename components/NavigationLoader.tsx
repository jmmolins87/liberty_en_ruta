"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect } from "react";

// A cached route or a History API update can commit without a Suspense fallback.
export default function NavigationLoader({ duration }: { duration: number }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useLayoutEffect(() => {
    const loader = document.querySelector(".brand-loader");
    const show = () => loader?.animate({ visibility: ["visible", "visible"] }, duration);
    const restore = (event: PageTransitionEvent) => { if (event.persisted) show(); };
    show();
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [pathname, search, duration]);

  return null;
}
