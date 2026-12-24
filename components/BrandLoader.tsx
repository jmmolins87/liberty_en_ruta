import BrandSpinner, { minimumDuration } from "@/components/BrandSpinner";
import { Suspense } from "react";
import NavigationLoader from "@/components/NavigationLoader";

// The marker disappears with Suspense. The overlay lives across route changes.
export default function BrandLoader({ label = "Cargando…" }: { label?: string }) {
  return <span data-brand-loading="" className="sr-only" role="status" aria-label={label} />;
}

// Run in the initial document before the parser reaches any page content.
// Suspense may finish before React hydrates or never show a fallback at all.
const keepVisible = `
  (function (loader) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    function show() {
      loader.dataset.visible = "true";
      var animation = loader.animate({ visibility: ["visible", "visible"] }, ${minimumDuration});
      var clear = function () {
        if (!loader.getAnimations().some(function (item) {
          return item !== animation && item.playState === "running";
        })) delete loader.dataset.visible;
      };
      animation.finished.then(clear, clear);
      window.setTimeout(clear, 2000);
    }
    show();
    loader.addEventListener("animationstart", function (event) {
      if (event.animationName === "brand-loader-start") show();
    });
  })(document.querySelector(".brand-loader"));
`;

export function BrandOverlay() {
  return (
    <>
      <Suspense fallback={null}><NavigationLoader duration={minimumDuration} /></Suspense>
      {/* Non-blocking indicator: it never captures taps/keys or locks scroll.
          The inline script above intentionally sets data-visible before
          hydration so the loader can appear during the initial document
          load; suppressHydrationWarning covers only that attribute. */}
      <div aria-hidden="true" suppressHydrationWarning className="brand-loader pointer-events-none fixed right-3 bottom-3 z-[100] origin-bottom-right scale-[0.32] text-primary">
        <BrandSpinner />
      </div>
      <script dangerouslySetInnerHTML={{ __html: keepVisible }} />
    </>
  );
}
