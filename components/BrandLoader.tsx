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
    function show() {
      loader.dataset.visible = "true";
      var animation = loader.animate({ visibility: ["visible", "visible"] }, ${minimumDuration});
      var clear = function () {
        if (!loader.getAnimations().some(function (item) {
          return item !== animation && item.playState === "running";
        })) delete loader.dataset.visible;
      };
      animation.finished.then(clear, clear);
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
      <div aria-hidden="true" className="brand-loader fixed inset-0 z-[100] grid place-items-center bg-surface text-primary">
        <BrandSpinner />
      </div>
      <script dangerouslySetInnerHTML={{ __html: keepVisible }} />
    </>
  );
}
