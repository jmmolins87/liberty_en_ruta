import { LogoutButton } from "@/components/AdminForms";
import BrandLoader from "@/components/BrandLoader";
import { Suspense } from "react";
import Link from "next/link";
import Header from "@/components/Header";

export const metadata = { robots: { index: false, follow: false } };

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header active="/admin" actions={<LogoutButton />} />
      <main className="mx-auto w-full max-w-3xl px-gutter-md py-section">
        <Link prefetch={false} href="/admin" className="text-primary text-label-lg hover:underline">← Área de miembros</Link>
        <Suspense fallback={<BrandLoader />}>{children}</Suspense>
      </main>
    </>
  );
}
