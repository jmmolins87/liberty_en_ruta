import type { Metadata } from "next";
import Link from "next/link";
import DirectionsRedirect from "@/components/DirectionsRedirect";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import { parseDestination } from "@/lib/directions";

export const instant = false;

export const metadata: Metadata = {
  title: "Cómo llegar · Liberty en ruta",
  description: "Prepara la ruta en Google Maps hasta una parada de Liberty en ruta.",
  // Intermediate page reached with destination coordinates in the query:
  // useful in its own tab, never a search result.
  robots: { index: false, follow: false },
};

// Visible intermediate page for «Cómo llegar»: it opens in a new tab from the
// story map, asks for location here (never on the story page) and continues
// to Google Maps, or offers the destination-only route if that fails.
// No cookie notice here, so it cannot cover the permission flow.
export default async function ComoLlegar({ searchParams }: PageProps<"/como-llegar">) {
  const destination = parseDestination(await searchParams);
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-gutter-md py-section">
        {destination ? (
          <>
            <h1 className="font-headline text-display-lg-mobile md:text-display-lg [overflow-wrap:anywhere]">
              Cómo llegar a {destination.name}
            </h1>
            <div className="mt-6">
              <DirectionsRedirect destination={destination} />
            </div>
          </>
        ) : (
          <>
            <h1 className="font-headline text-display-lg-mobile md:text-display-lg">Cómo llegar</h1>
            <p role="alert" className="mt-6 text-body-lg text-on-surface-variant">
              El destino de este enlace no es válido: faltan las coordenadas o el
              nombre, o están fuera de rango. Abre el mapa desde la historia para
              preparar la ruta de nuevo.
            </p>
            <p className="mt-6">
              <Link tabIndex={0} href="/historias"
                className="inline-flex min-h-11 items-center rounded-full bg-primary px-gutter-lg text-label-lg text-on-primary">
                Ver las historias
              </Link>
            </p>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
