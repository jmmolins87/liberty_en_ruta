import BrandLoader from "@/components/BrandLoader";
import { io } from "next/cache";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import Header from "@/components/Header";
import { AdminEditor, AdminLogin } from "@/components/AdminForms";
import { instagramEnabled } from "@/lib/instagram-publish";
import { recoveryConfig } from "@/lib/admin-recovery";
import { adminConfigured, isMember, sessionCookie } from "@/lib/admin-auth";

export const metadata: Metadata = {
  title: "Área de miembros — Liberty en ruta",
  robots: { index: false, follow: false },
};

async function MemberArea() {
  await io();
  const token = (await cookies()).get(sessionCookie.name)?.value;
  return await isMember(token)
    ? <AdminEditor instagram={instagramEnabled()} />
    : <AdminLogin enabled={adminConfigured()} recovery={Boolean(recoveryConfig())} />;
}

export default function AdminPage() {
  return (
    <>
      <Header active="/admin" />
      <main className="mx-auto w-full max-w-3xl px-gutter-md py-section md:py-section-lg">
        <Suspense fallback={<BrandLoader label="Comprobando la sesión…" />}>
          <MemberArea />
        </Suspense>
      </main>
    </>
  );
}
