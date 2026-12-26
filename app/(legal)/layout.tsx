import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { CookieNotice } from "@/components/CookiePreferences";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header active="legal" />
      <CookieNotice />
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-gutter-md py-section md:py-section-lg">
        <article data-reveal className="space-y-4 rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg text-body-lg [overflow-wrap:anywhere] md:p-gutter-xl [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_h1]:font-headline [&_h1]:text-display-lg-mobile [&_h2]:mt-8 [&_h2]:font-headline [&_h2]:text-headline-md">
          {children}
        </article>
      </main>
      <Footer />
    </>
  );
}
