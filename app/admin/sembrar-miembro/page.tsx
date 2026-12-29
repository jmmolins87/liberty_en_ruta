import type { Metadata } from "next";
import SeedMemberForm from "@/components/SeedMemberForm";
import { memberEmail } from "@/lib/features";

// TEMPORAL: página de siembra del usuario miembro; retirar tras usarla.
export const metadata: Metadata = {
  title: "Crear usuario — Liberty en ruta",
  robots: { index: false, follow: false },
};

export default function SeedMemberPage() {
  return (
    <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-xl px-gutter-md py-section">
      <h1 className="font-headline text-headline-md">Crear usuario</h1>
      <p className="my-4">
        Crea la cuenta <strong className="whitespace-nowrap">{memberEmail}</strong> sin código
        por correo. Escribe el token de siembra y la contraseña elegida.
      </p>
      <SeedMemberForm />
    </main>
  );
}
