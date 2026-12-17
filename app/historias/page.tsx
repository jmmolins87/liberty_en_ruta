import Image from "next/image";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { formatDate, publications } from "@/content/instagram";

export const metadata = { title: "Historias en el camino — Liberty en ruta" };

export default function Stories() {
  return (
    <div className="min-h-dvh flex flex-col">
      <Header active="/historias" />
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-gutter-md md:px-page-margin py-section">
        <h1 className="font-headline text-display-lg-mobile md:text-display-lg">Historias en el camino</h1>
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg mt-gutter-xl">
          {publications.map(({ slug, title, photos, publishedAt }) => (
            <li key={slug}>
              <Link href={`/historias/${slug}`} className="group block rounded-lg">
                <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-surface-container">
                  <Image src={photos[0].url} alt={photos[0].alt} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 380px" className="object-cover" />
                </div>
                <p className="mt-gutter-md font-mono text-mono-sm text-secondary">
                  <time dateTime={publishedAt}>{formatDate(publishedAt)}</time> · {photos.length} fotos
                </p>
                <h2 className="font-headline text-headline-md group-hover:text-primary">{title}</h2>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <Footer />
    </div>
  );
}
