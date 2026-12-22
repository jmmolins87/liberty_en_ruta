import Image from "next/image";
import { Suspense } from "react";
import NavigationLoader from "@/components/NavigationLoader";
import logo from "@/resources/liberty.png";

// The marker disappears with Suspense. The overlay lives across route changes.
export default function BrandLoader({ label = "Cargando…" }: { label?: string }) {
  return <span data-brand-loading="" className="sr-only" role="status">{label}</span>;
}

// Listen before hydration so streamed fallbacks also get their minimum display time.
// A visibility-only animation keeps the overlay up independently of the marker.
const minimumDuration = 500;
const keepVisible = `
  document.addEventListener("animationstart", function (event) {
    if (event.animationName !== "brand-loader-start") return;
    event.target.animate({visibility: ["visible", "visible"]}, ${minimumDuration});
  });
`;

export function BrandOverlay() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: keepVisible }} />
      <Suspense fallback={null}><NavigationLoader duration={minimumDuration} /></Suspense>
      <div aria-hidden="true" className="brand-loader fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-surface text-primary">
        <div className="relative grid size-24 place-items-center">
          <span className="absolute inset-0 rounded-full border-[3px] border-surface-container-highest border-t-primary motion-safe:animate-spin motion-safe:[animation-duration:1.6s]">
            <span className="absolute -top-1.5 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-sun-amber" />
          </span>
          <Image src={logo} alt="" width={80} height={80} loading="eager" className="size-20 rounded-full object-cover" />
        </div>
        <span className="text-label-lg">Cargando…</span>
      </div>
    </>
  );
}
