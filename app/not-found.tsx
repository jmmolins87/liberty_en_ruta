import type { Metadata } from "next";
import Link from "next/link";
import { CookieNotice } from "@/components/CookiePreferences";
import Footer from "@/components/Footer";
import Header from "@/components/Header";

export const metadata: Metadata = {
  title: "Página no encontrada · Liberty en ruta",
  description: "La página que buscas no existe o se ha movido. Vuelve al inicio o lee las historias de Liberty en ruta.",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <CookieNotice />
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-gutter-md py-section text-center">
        <p className="font-mono text-mono-sm text-primary">Error 404</p>
        <h1 className="mt-3 font-headline text-display-lg-mobile md:text-display-lg">Página no encontrada</h1>
        <p className="mx-auto mt-3 max-w-prose text-body-lg text-on-surface-variant">
          Esta parada no aparece en el mapa: la página no existe o se ha movido.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link tabIndex={0} href="/" className="inline-flex min-h-11 items-center rounded-full bg-primary px-gutter-lg text-label-lg text-on-primary">
            Volver al inicio
          </Link>
          <Link tabIndex={0} href="/historias" className="inline-flex min-h-11 items-center rounded-full border border-primary px-gutter-lg text-label-lg text-primary">
            Ver las historias
          </Link>
          <Link tabIndex={0} href="/contacto" className="inline-flex min-h-11 items-center rounded-full border border-primary px-gutter-lg text-label-lg text-primary">
            Contacto
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
