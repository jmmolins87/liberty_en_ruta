import DemoPanel from "@/components/DemoPanel";
import publications from "@/content/instagram-stories.json";
import BrandLoader from "@/components/BrandLoader";
import { io } from "next/cache";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import Header from "@/components/Header";
import { AdminEditor, AdminLogin } from "@/components/AdminForms";
import { LogoutButton } from "@/components/AccountMenu";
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
  const instagram = role === "member" ? await instagramDestination() : "disabled";
  const [sample] = publications;
  return (
    <>
      <Header active="/admin" actions={role && <LogoutButton />} />
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-3xl px-gutter-md py-section md:py-section-lg">
        {role
          ? role === "demo"
            ? <DemoPanel><AdminEditor instagram={instagram} example={{
                key: sample.slug, kind: "Story", title: sample.title, summary: sample.summary,
                publishedAt: sample.publishedAt, source: sample.source, images: sample.photos.map(photo => photo.url),
              }} /></DemoPanel>
            : <AdminEditor instagram={instagram} />
          : <AdminLogin siteKey={process.env.RECAPTCHA_SITE_KEY?.trim()} canActivate={canActivate} enabled={adminConfigured()} recovery={Boolean(!canActivate && recoveryConfig())} />}
        {!role && <p className="mt-4 text-center text-body-md text-primary">
          <a tabIndex={0} href="/privacidad" className="underline">Privacidad</a> · <a tabIndex={0} href="/cookies" className="underline">Cookies</a>
        </p>}
      </main>
    </>
  );
}

export default function AdminPage() {
  return <Suspense fallback={<BrandLoader label="Comprobando la sesión…" />}><MemberArea /></Suspense>;
}
