import Link from "next/link";
import Header from "@/components/Header";
import RecoveryForm from "@/components/RecoveryForm";

export const metadata = {
  title: "Restablecer contraseña — Liberty en ruta",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export default function ResetPage() {
  return (
    <>
      <Header active="/admin" />
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-3xl px-gutter-md py-section md:py-section-lg">
        <section className="mx-auto max-w-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg md:p-gutter-xl">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg">Restablecer contraseña</h1>
          <RecoveryForm action="reset" />
          <Link tabIndex={0} href="/admin" prefetch={false} className="mt-4 inline-block py-2 text-label-lg text-primary hover:underline">
            ← Volver al acceso
          </Link>
        </section>
      </main>
    </>
  );
}
