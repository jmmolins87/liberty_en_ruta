import BrandLoader from "@/components/BrandLoader";
import { CookieNotice } from "@/components/CookiePreferences";
import { getStories } from "@/lib/stories";
import { storyCovers } from "@/content/instagram";
import Link from "next/link";
import { cache, Suspense } from "react";
import { connection } from "next/server";
import Header from "@/components/Header";
import HeroImageCard from "@/components/HeroImageCard";
import { getHeroImage } from "@/lib/hero";
import Hero, { HeroStats } from "@/components/Hero";
import ThumbnailStrip from "@/components/ThumbnailStrip";
import Footer from "@/components/Footer";
import Carousel from "@/components/Carousel";

export const metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    type: "website" as const,
    locale: "es_ES",
    siteName: "Liberty en ruta",
    url: "/",
    title: "Liberty en ruta — Diario de viajes en autocaravana",
    description:
      "Recorremos carreteras secundarias, acantilados atlánticos y valles de montaña a bordo de nuestra autocaravana. Cada parada, su luz.",
  },
};

const loadStories = cache(async () => {
  await connection();
  try {
    const catalog = await getStories();
    return {
      stories: storyCovers(catalog),
      latestPhotos: catalog[0]?.photos.map(({ url, alt, width, height }) => ({ url, alt, width, height })) ?? [],
      photos: catalog.reduce((sum, story) => sum + story.photos.length, 0),
    };
  } catch {
    console.error("No se pudieron leer las historias publicadas.");
    return null;
  }
});

async function Stats() {
  const data = await loadStories();
  return data ? <HeroStats total={data.stories.length} photos={data.photos} /> : null;
}

const loadHero = cache(getHeroImage);

async function Snapshot() {
  // Independent hero image, editable from the panel; never derived
  // automatically from the first story.
  return <HeroImageCard hero={await loadHero()} />;
}

async function HeroWithContent() {
  const hero = await loadHero().catch(() => null);
  return (
    <Hero
      content={hero?.content}
      stats={
        <Suspense fallback={<><BrandLoader /><span className="h-10 w-56 rounded-full bg-surface-container-low" /></>}>
          <Stats />
        </Suspense>
      }
      snapshot={
        <Suspense fallback={<><BrandLoader /><div aria-hidden="true" className="rounded-xl bg-surface-container-low min-h-72" /></>}>
          <Snapshot />
        </Suspense>
      }
    />
  );
}

async function Landing() {
  const data = await loadStories();
  const stories = data?.stories;
  return (
    <section
      className="bg-surface-container-low border-y border-outline-variant py-section-lg"
    >
      <div id="carrusel-historias" className="scroll-mt-24 max-w-[1200px] mx-auto px-gutter-md md:px-page-margin">
        {data && stories?.length ? (
          <Carousel key={stories[0].slug} story={stories[0]} photos={data.latestPhotos}>
            <ThumbnailStrip stories={stories} />
            <Link
              data-reveal="fade"
              tabIndex={0}
              href="/historias"
              className="self-center min-h-11 px-3 text-label-lg text-primary hover:underline underline-offset-4 flex flex-wrap items-center justify-center gap-2"
            >
              Ver las {stories.length} historias · {data.photos} fotografías
              <span className="material-symbols-outlined" data-icon="arrow_forward" aria-hidden="true">&#xe5c8;</span>
            </Link>
          </Carousel>
        ) : (
          <p role="status" className="font-body text-body-md">
            {stories ? "Todavía no hay historias publicadas." : "No se han podido cargar las historias. Inténtalo más tarde."}
          </p>
        )}
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <div className="min-h-dvh flex flex-col">
      <Header />
      <CookieNotice />
      <main id="contenido" tabIndex={-1} className="flex-1">
        <Suspense fallback={<BrandLoader />}>
          <HeroWithContent />
        </Suspense>
        <Suspense fallback={<><BrandLoader /><div aria-hidden="true" className="min-h-dvh bg-surface-container-low" /></>}>
          <Landing />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
