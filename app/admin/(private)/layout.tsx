import DemoPanel from "@/components/DemoPanel";
import { requirePanelRole } from "./session";
import { LogoutButton } from "@/components/AccountMenu";
import BrandLoader from "@/components/BrandLoader";
import { Suspense } from "react";
import Link from "next/link";
import Header from "@/components/Header";

export const metadata = { robots: { index: false, follow: false } };

async function Panel({ children }: { children: React.ReactNode }) {
  const role = await requirePanelRole();
  return role === "demo" ? <DemoPanel>{children}</DemoPanel> : children;
}

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header active="/admin" actions={<LogoutButton />} />
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-3xl px-gutter-md py-section">
        <Link tabIndex={0} prefetch={false} href="/admin" className="text-primary text-label-lg hover:underline">← Área de miembros</Link>
        <Suspense fallback={<BrandLoader />}><Panel>{children}</Panel></Suspense>
      </main>
    </>
  );
}
