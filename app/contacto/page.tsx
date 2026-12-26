import type { CSSProperties } from "react";
import { publisher } from "@/lib/legal";
import { CookieNotice } from "@/components/CookiePreferences";
import { notFound } from "next/navigation";
import { CONTACT_ENABLED, contactEmail } from "@/lib/features";
import ContactForm from "@/components/ContactForm";
import Footer from "@/components/Footer";
import Header from "@/components/Header";

export const metadata = {
  title: "Contacto · Liberty en ruta",
  description: "Escríbenos para preguntarnos por una ruta o contarnos tu experiencia en autocaravana.",
  alternates: { canonical: "/contacto" },
  openGraph: {
    type: "website" as const,
    locale: "es_ES",
    siteName: "Liberty en ruta",
    title: "Contacto · Liberty en ruta",
    description: "Escríbenos para preguntarnos por una ruta o contarnos tu experiencia en autocaravana.",
    url: "/contacto",
  },
  twitter: {
    title: "Contacto · Liberty en ruta",
    description: "Escríbenos para preguntarnos por una ruta o contarnos tu experiencia en autocaravana.",
  },
};

export default function ContactPage() {
  if (!CONTACT_ENABLED) notFound();
  return (
    <>
      <Header active="/contacto" />
      <CookieNotice />
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-gutter-md py-section">
        <h1 data-reveal="left" className="font-headline text-display-lg-mobile md:text-display-lg">Contacto</h1>
        <p data-reveal="1" className="mt-3 text-body-lg text-on-surface-variant">
          Escríbenos aquí o envíanos un correo a{" "}
          <a tabIndex={0} className="inline-flex min-h-11 max-w-full items-center break-all text-primary underline" href={"mailto:" + contactEmail}>{contactEmail}</a>.
        </p>
        <div data-reveal="zoom" style={{ "--reveal-delay": "160ms" } as CSSProperties} className="mt-6 rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg md:p-gutter-xl">
          <p className="mb-6 text-body-md text-on-surface-variant">
            Con tu permiso, {publisher ?? "Liberty en ruta"} usará estos datos para responderte. Vercel aloja el buzón y Resend gestiona el correo.
            Puedes retirar el consentimiento y ejercer tus derechos.{" "}
            <a tabIndex={0} href="/privacidad" className="text-primary underline">Consulta la política de privacidad</a>.
          </p>
          <ContactForm siteKey={process.env.RECAPTCHA_SITE_KEY?.trim()} />
        </div>
      </main>
      <Footer />
    </>
  );
}
