import DemoPanel from "@/components/DemoPanel";
import InstagramReview from "@/components/InstagramReview";
import publications from "@/content/instagram-stories.json";
import { requirePanelRole } from "./session";
import { LogoutButton } from "@/components/AccountMenu";
import BrandLoader from "@/components/BrandLoader";
import { Suspense } from "react";
import Link from "next/link";
import Header from "@/components/Header";

export const metadata = { robots: { index: false, follow: false } };

async function Panel({ children }: { children: React.ReactNode }) {
  const role = await requirePanelRole();
  // Entering any private page reviews Instagram synchronization in both
  // directions and asks before importing or publishing; the component
  // re-runs the check on every private route change. The demo only reads
  // it, with the same example fallback as the membership home.
  const [sample] = publications;
  const review = role === "demo"
    ? <InstagramReview example={{
        key: sample.slug, kind: "Story", title: sample.title, summary: sample.summary,
        publishedAt: sample.publishedAt, source: sample.source, images: sample.photos.map(photo => photo.url),
      }} />
    : <InstagramReview />;
  return role === "demo"
    ? <DemoPanel>{review}{children}</DemoPanel>
    : <>{review}{children}</>;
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
