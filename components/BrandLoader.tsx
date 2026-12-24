import BrandSpinner, { minimumDuration } from "@/components/BrandSpinner";
import Script from "next/script";
import { Suspense } from "react";
import NavigationLoader from "@/components/NavigationLoader";

// The marker disappears with Suspense. The overlay lives across route changes.
export default function BrandLoader({ label = "Cargando…" }: { label?: string }) {
  return <span data-brand-loading="" className="sr-only" role="status" aria-label={label} />;
}

// Runs before hydration (beforeInteractive) so the loader can appear during
// the initial document load even if Suspense resolves before React hydrates.
// A raw <script> here makes React warn that component scripts never run on
// the client; next/script injects it into <head> instead. The loader element
// does not exist yet at that point, so wait for the parser to create it.
const keepVisible = `
  (function () {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.location.pathname === "/como-llegar") return;
    function start(loader) {
    function show() {
      loader.dataset.visible = "true";
      var animation = loader.animate({ visibility: ["visible", "visible"] }, ${minimumDuration});
      var clear = function () {
        // Keep the loader up while a loading marker is still on the page;
        // hide it once the marker unmounts (retry until then).
        if (document.querySelector("[data-brand-loading]")) {
          window.setTimeout(clear, 250);
          return;
        }
        if (!loader.getAnimations().some(function (item) {
          return item !== animation && item.playState === "running";
        })) loader.dataset.visible = "false";
      };
      animation.finished.then(clear, clear);
      window.setTimeout(clear, 2000);
    }
    show();
    loader.addEventListener("animationstart", function (event) {
      if (event.animationName === "brand-loader-start") show();
    });
    }
    var existing = document.querySelector(".brand-loader");
    if (existing) {
      start(existing);
    } else {
      var observer = new MutationObserver(function () {
        var loader = document.querySelector(".brand-loader");
        if (!loader) return;
        observer.disconnect();
        start(loader);
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  })();
`;

export function BrandOverlay() {
  return (
    <>
      <Suspense fallback={null}><NavigationLoader duration={minimumDuration} /></Suspense>
      {/* Non-blocking indicator: it never captures taps/keys or locks scroll.
          The inline script above intentionally sets data-visible before
          hydration so the loader can appear during the initial document
          load; suppressHydrationWarning covers only that attribute. */}
      <div aria-hidden="true" suppressHydrationWarning className="brand-loader pointer-events-none fixed inset-0 z-[100] grid place-items-center bg-surface/60 backdrop-blur-md text-primary">
        <BrandSpinner />
      </div>
      {/* eslint-disable-next-line @next/next/no-before-interactive-script-outside-document -- root layout is the app-router equivalent */}
      <Script id="brand-loader-keep-visible" strategy="beforeInteractive">{keepVisible}</Script>
    </>
  );
}
