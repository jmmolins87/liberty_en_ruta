import PlaceFields from "@/components/PlaceFields";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStories, place, saveLocation, storyVersion } from "@/lib/stories";
import { requireMember, requirePanelRole } from "../session";

// Panel pages read the session/stories at request time: never prerender.
export const instant = false;

export const metadata = { title: "Ubicaciones — Liberty en ruta" };

async function update(form: FormData) {
  "use server";
  await requireMember();
  const value = (name: string) => String(form.get(name) || "").trim();
  const latitude = value("latitude").replace(",", ".");
  const longitude = value("longitude").replace(",", ".");
  // Rounded to about 100 m unless exact publication is explicitly confirmed.
  const round = (entry: string) => {
    const parsed = Number(entry);
    return form.get("gpsExact") === "on" || !Number.isFinite(parsed)
      ? parsed
      // Epsilon as in roundCoordinate: exact halves round away from zero
      // despite binary float error (40.5525 must not become 40.552).
      : Math.sign(parsed) * Math.round(Math.abs(parsed) * 1000 + 1e-9) / 1000;
  };
  const parsed = place.safeParse({
    slug: value("slug"), location: value("location"), region: value("region"),
    coordinates: !latitude && !longitude ? null : {
      latitude: latitude ? round(latitude) : null,
      longitude: longitude ? round(longitude) : null, source: "",
    },
  });
  if (!parsed.success) redirect("/admin/ubicaciones?error=datos");
  try {
    // Optimistic concurrency: the version rendered into the form must still
    // be current, so two tabs cannot silently overwrite each other.
    await saveLocation(parsed.data, value("version") || undefined);
  } catch {
    redirect("/admin/ubicaciones?error=guardar");
  }
  revalidatePath("/", "layout");
  redirect("/admin/ubicaciones?guardada=" + parsed.data.slug);
}

function hasExactPoint(story: Awaited<ReturnType<typeof getStories>>[number]) {
  const point = story.coordinates;
  return Boolean(point && [point.latitude, point.longitude].some(value =>
    Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-9));
}

export default async function Locations({ searchParams }: PageProps<"/admin/ubicaciones">) {
  await requirePanelRole();
  const params = await searchParams;
  const stories = await getStories();
  const saved = stories.find(story => story.slug === params.guardada);
  return (
    <section className="mt-6 grid gap-4">
      <h1 className="font-headline text-headline-lg">Ubicaciones</h1>
      <p className="text-body-md text-on-surface-variant">
        Aquí puedes cambiar el punto principal, que es público en el mapa de la web.
        Las coordenadas se redondean a unos 100 metros al guardar, salvo que confirmes las exactas en cada historia.
        Para ocultar todo el mapa, borra ambas coordenadas y revisa también las de cada foto en «Editar historia completa».
      </p>
      {params.error && <p role="alert" className="text-error">{params.error === "datos"
        ? "Revisa el lugar y las dos coordenadas."
        : "No se han guardado los cambios. Puede que la historia haya cambiado en otra pestaña; recarga la página y vuelve a intentarlo."}</p>}
      {saved && <p role="status" className="text-secondary">Ubicación guardada en «{saved.title}».</p>}
      {stories.map(story => (
        <details key={story.slug} className="rounded-xl bg-surface-container-lowest border border-outline-variant p-5">
          <summary tabIndex={0} className="cursor-pointer font-headline text-title-lg text-primary [overflow-wrap:anywhere]">{story.title}</summary>
          <form action={update} className="mt-5 grid sm:grid-cols-2 gap-4 text-label-lg">
            <input type="hidden" name="slug" value={story.slug} />
            <input type="hidden" name="version" value={storyVersion(story)} />
            <div className="grid min-w-0 gap-4 sm:col-span-2">
              <PlaceFields defaults={{
                location: story.location ?? "", region: story.region ?? "",
                latitude: String(story.coordinates?.latitude ?? ""), longitude: String(story.coordinates?.longitude ?? ""),
              }} />
            </div>
            <label className="flex items-start gap-2 py-2 sm:col-span-2">
              <input tabIndex={0} type="checkbox" name="gpsExact" value="on" defaultChecked={hasExactPoint(story)}
                className="mt-1 size-5 shrink-0 accent-primary" />
              <span>Publicar las coordenadas exactas, sin redondear.
                <span className="block text-body-md font-normal text-on-surface-variant">
                  {hasExactPoint(story)
                    ? "Esta historia ya tenía un punto exacto publicado; desmarca la casilla para redondearlo al guardar."
                    : "Sin marcar esta casilla, el punto se redondea a unos 100 metros."}
                </span>
              </span>
            </label>
            <button tabIndex={0} type="submit" className="justify-self-start cursor-pointer bg-primary text-on-primary hover:bg-primary-container px-6 py-3 rounded-full">Guardar ubicación</button>
          </form>
          <Link tabIndex={0} className="inline-block mt-4 py-2 text-primary underline" prefetch={false}
            href={"/admin/historias?editar=" + story.slug}>Editar historia completa</Link>
        </details>
      ))}
    </section>
  );
}
