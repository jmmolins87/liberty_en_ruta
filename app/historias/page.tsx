import Link from "next/link";
import StoryGallery from "@/components/StoryGallery";
import { getStories } from "@/lib/stories";

export const metadata = {
  title: "Historias en el camino — Liberty en ruta",
  description: "Todas las historias del diario de viajes en autocaravana de Liberty en ruta: rutas, paradas y fotografías.",
  alternates: { canonical: "/historias" },
  openGraph: {
    type: "website" as const,
    locale: "es_ES",
    siteName: "Liberty en ruta",
    title: "Historias en el camino — Liberty en ruta",
    description: "Todas las historias del diario de viajes en autocaravana de Liberty en ruta: rutas, paradas y fotografías.",
    url: "/historias",
  },
  twitter: {
    title: "Historias en el camino — Liberty en ruta",
    description: "Todas las historias del diario de viajes en autocaravana de Liberty en ruta: rutas, paradas y fotografías.",
  },
};

export default async function Stories() {
  const stories = await getStories();
  return stories.length ? (
    <StoryGallery stories={stories} />
  ) : (
    <div data-reveal className="py-section text-center">
      <h1 className="font-headline text-headline-lg">Aún no hay historias publicadas</h1>
      <p className="mx-auto mt-3 max-w-prose text-body-lg text-on-surface-variant">
        Estamos preparando la primera parada. Vuelve pronto para leerla.
      </p>
      <Link tabIndex={0} href="/" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-primary px-gutter-lg text-label-lg text-on-primary">
        Volver al inicio
      </Link>
    </div>
  );
}
