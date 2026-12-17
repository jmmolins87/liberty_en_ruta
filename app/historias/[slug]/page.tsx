import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { formatCoordinates, formatDate, publications } from "@/content/instagram";

export function generateStaticParams() {
  return publications.map(({ slug }) => ({ slug }));
}

async function findStory(params: Promise<{ slug: string }>) {
  const { slug } = await params;
  return publications.find((story) => story.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: PageProps<"/historias/[slug]">) {
  const story = await findStory(params);
  return { title: `${story.title} — Liberty en ruta`, description: story.summary };
}

export default async function Story({ params }: PageProps<"/historias/[slug]">) {
  const story = await findStory(params);
  const { coordinates, location, publishedAt, photos } = story;
  return (
    <div className="min-h-dvh flex flex-col">
      <Header active="/historias" />
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-gutter-md md:px-page-margin py-section">
        <Link href="/historias" className="text-primary text-label-lg hover:underline">← Todas las historias</Link>
        <article>
          <div className="flex flex-wrap gap-gutter-md mt-gutter-xl font-mono text-mono-sm text-secondary">
            {location && <span>{location}</span>}
            {coordinates && (
              <a className="underline underline-offset-4" href={`https://www.openstreetmap.org/?mlat=${coordinates.latitude}&mlon=${coordinates.longitude}#map=13/${coordinates.latitude}/${coordinates.longitude}`}>
                {formatCoordinates(coordinates)}
              </a>
            )}
            <time dateTime={publishedAt}>{formatDate(publishedAt)}</time>
          </div>
          <h1 className="mt-gutter-sm font-headline text-display-lg-mobile md:text-display-lg text-balance">{story.title}</h1>
          <p className="mt-gutter-md text-body-lg max-w-prose text-on-surface-variant text-pretty">{story.summary}</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg my-gutter-xl">
            {photos.map((photo, index) => (
              <figure key={photo.sha256}>
                <a className="block rounded-lg overflow-hidden bg-surface-container" href={photo.url}>
                  <Image
                    src={photo.url}
                    alt={photo.alt}
                    width={photo.width}
                    height={photo.height}
                    className="w-full aspect-[4/3] object-cover"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 380px"
                    loading={index === 0 ? "eager" : "lazy"}
                  />
                </a>
                <figcaption className="mt-gutter-sm text-body-md text-on-surface-variant">{photo.alt}</figcaption>
              </figure>
            ))}
          </div>
          <a href={story.source} className="text-primary text-label-lg underline underline-offset-4">Ver publicación en Instagram</a>
        </article>
      </main>
      <Footer />
    </div>
  );
}
