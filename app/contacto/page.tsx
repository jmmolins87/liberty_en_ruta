import { notFound } from "next/navigation";
import { CONTACT_ENABLED, contactEmail } from "@/lib/features";
import ContactForm from "@/components/ContactForm";
import Footer from "@/components/Footer";
import Header from "@/components/Header";

export const metadata = {
  title: "Contacto · Liberty en ruta",
  description: "Escríbenos para preguntarnos por una ruta o contarnos tu experiencia en autocaravana.",
};

export default function ContactPage() {
  if (!CONTACT_ENABLED) notFound();
  return (
    <>
      <Header active="/contacto" />
      <main className="mx-auto w-full max-w-3xl flex-1 px-gutter-md py-section">
        <h1 className="font-headline text-display-lg-mobile md:text-display-lg">Contacto</h1>
        <p className="mt-3 text-body-lg text-on-surface-variant">
          Escríbenos aquí o envíanos un correo a{" "}
          <a className="break-all text-primary underline" href={"mailto:" + contactEmail}>{contactEmail}</a>.
        </p>
        <div className="mt-6 rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg md:p-gutter-xl">
          <ContactForm />
        </div>
      </main>
      <Footer />
    </>
  );
}
