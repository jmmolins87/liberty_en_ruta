import BrandLoader from "@/components/BrandLoader";
import { io } from "next/cache";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import Header from "@/components/Header";
import { AdminEditor, AdminLogin, LogoutButton } from "@/components/AdminForms";
import { instagramDestination } from "@/lib/instagram-publish";
import { recoveryConfig } from "@/lib/admin-recovery";
import { adminConfigured, sessionRole, sessionCookie, currentAccount } from "@/lib/admin-auth";

export const metadata: Metadata = {
  title: "Área de miembros — Liberty en ruta",
  robots: { index: false, follow: false },
};

async function MemberArea() {
  await io();
  const token = (await cookies()).get(sessionCookie.name)?.value;
  const role = await sessionRole(token);
  const account = !role && adminConfigured() ? await currentAccount().catch(() => undefined) : undefined;
  const canActivate = account !== undefined && !account?.snapshot.record;
  return (
    <>
      <Header active="/admin" actions={role && <LogoutButton />} />
      <main className="mx-auto w-full max-w-3xl px-gutter-md py-section md:py-section-lg">
        {role
          ? <AdminEditor demo={role === "demo"} instagram={role === "member" ? instagramDestination() : "disabled"} />
          : <AdminLogin canActivate={canActivate} enabled={adminConfigured()} recovery={Boolean(!canActivate && recoveryConfig())} />}
      </main>
    </>
  );
}

export default function AdminPage() {
  return <Suspense fallback={<BrandLoader label="Comprobando la sesión…" />}><MemberArea /></Suspense>;
}
