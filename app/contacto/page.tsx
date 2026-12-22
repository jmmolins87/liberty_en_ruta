import { notFound } from "next/navigation";
import { CONTACT_ENABLED } from "@/lib/features";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import ContactForm from "@/components/ContactForm";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import { typography } from "@/components/typography";
import logo from "@/resources/stitch_visual_storytelling_landing_page/captura_de_pantalla_2026_12_17_a_las_20_dd1d0e.png/screen.png";

export const metadata: Metadata = CONTACT_ENABLED ? {
  title: "Contacto y participación · Liberty en ruta",
  description: "Propón una ruta, comparte tus fotografías o pregúntanos por una parada en autocaravana.",
} : { robots: { index: false } };

const instagram = "https://www.instagram.com/liberty_en_ruta/";
const steps = [
  "Cuéntanos dónde paraste y qué hizo especial ese lugar. Si tienes una duda, dinos qué te gustaría saber.",
  "Adjunta una fotografía de la ruta si quieres compartirla con nosotros.",
  "Recibiremos tu mensaje en privado. Si nos propones una historia, la revisaremos antes de publicarla.",
];

export default function ContactPage() {
  if (!CONTACT_ENABLED) notFound();
  return (
    <>
      <Header active="/contacto" />
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-gutter-xl px-gutter-md py-section md:px-page-margin">
        <section className="flex max-w-prose flex-col gap-gutter-md">
          <div className="inline-flex items-center gap-gutter-sm self-start rounded-full bg-secondary-container px-gutter-md py-gutter-xs text-on-secondary-container">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 3h14v10H7l-4 4zM8 16v1h9l4 4V7h-1" />
            </svg>
            <span className="font-mono text-mono-sm" {...typography("mono-sm")}>COMUNIDAD EN RUTA</span>
          </div>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg" {...typography("display-lg")}>
            Comparte tu ruta o escríbenos
          </h1>
          <p className="text-body-lg text-pretty text-on-surface-variant" {...typography("body-lg")}>
            ¿Conoces un mirador tranquilo para pernoctar o tienes alguna duda sobre nuestras paradas?
            Cuéntanoslo aquí o escríbenos por{" "}
            <a href={instagram} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">Instagram</a>.
          </p>
        </section>

        <div className="grid items-start gap-gutter-xl lg:grid-cols-12">
          <div className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg md:p-gutter-xl lg:col-span-7">
            <ContactForm />
          </div>

          <aside className="flex flex-col gap-gutter-lg lg:col-span-5">
            <section className="flex flex-col gap-gutter-lg rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg">
              <h2 className="flex items-center gap-gutter-sm font-headline text-headline-md">
                <svg className="shrink-0 text-primary" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="5" cy="18" r="3" /><circle cx="19" cy="6" r="3" />
                  <path d="M8 18h10a3 3 0 0 0 0-6H6a3 3 0 0 1 0-6h10" />
                </svg>
                ¿Cómo compartir tu historia?
              </h2>
              <ol className="flex flex-col gap-gutter-md">
                {steps.map((step, index) => (
                  <li key={step} className="flex items-start gap-gutter-md text-body-md text-on-surface-variant">
                    <span aria-hidden="true" className="rounded bg-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm text-primary">
                      0{index + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </section>

            <section className="flex flex-col gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-low p-gutter-lg">
              <div className="flex items-center gap-gutter-md">
                <Image src={logo} alt="" width={48} height={48} className="size-12 rounded-full border border-outline-variant object-cover" />
                <div>
                  <h2 className="text-title-lg" {...typography("title-lg")}>Directo en ruta</h2>
                  <a href={instagram} target="_blank" rel="noopener noreferrer" className="font-mono text-mono-sm text-primary hover:underline">
                    @liberty_en_ruta
                  </a>
                </div>
              </div>
              <p className="text-body-md text-pretty text-on-surface-variant">
                Compartimos coordenadas, áreas tranquilas y el día a día en carretera desde nuestro perfil de Instagram.
              </p>
              <Link href="/historias" className="inline-flex items-center gap-gutter-xs self-start text-label-lg text-primary hover:underline">
                Ver todas las historias publicadas
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">&#xe5c8;</span>
              </Link>
            </section>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}
