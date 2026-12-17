import { latestPublications } from "@/content/instagram";
import { Suspense } from "react";
import { connection } from "next/server";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import ThumbnailStrip from "@/components/ThumbnailStrip";
import Footer from "@/components/Footer";
import Carousel from "@/components/Carousel";
import { fetchLandingStories } from "@/lib/landing-stories";

async function loadStories() {
  await connection();
  const origin = process.env.PAYLOAD_URL;
  if (!origin) return latestPublications();
  try {
    return await fetchLandingStories(origin);
  } catch {
    console.error("No se pudieron leer las historias publicadas de Payload.");
    return null;
  }
}

async function Landing() {
  const stories = await loadStories();
  return (
    <>
      <Hero stories={stories ?? []} />
      <section
        id="carrusel-historias"
        className="scroll-mt-32 bg-surface-container-low border-y border-outline-variant py-section-lg"
      >
        <div className="max-w-[1200px] mx-auto px-gutter-md md:px-page-margin">
          {stories?.length ? (
            <Carousel stories={stories}>
              <ThumbnailStrip stories={stories} />
            </Carousel>
          ) : (
            <p role="status" className="font-body text-body-md">
              {stories ? "Todavía no hay historias publicadas." : "No se han podido cargar las historias. Inténtalo más tarde."}
            </p>
          )}
        </div>
      </section>
    </>
  );
}

export default function Home() {
  return (
    <div className="min-h-dvh flex flex-col">
      <Header />
      <main className="flex-1">
        <Suspense fallback={<p role="status" className="p-section text-center">Cargando historias…</p>}>
          <Landing />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
