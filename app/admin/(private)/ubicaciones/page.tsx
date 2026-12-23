import PlaceFields from "@/components/PlaceFields";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStories, place, saveLocation } from "@/lib/stories";
import { requireMember, requirePanelRole } from "../session";

export const metadata = { title: "Ubicaciones — Liberty en ruta" };

async function update(form: FormData) {
  "use server";
  await requireMember();
  const value = (name: string) => String(form.get(name) || "").trim();
  const latitude = value("latitude").replace(",", ".");
  const longitude = value("longitude").replace(",", ".");
  const parsed = place.safeParse({
    slug: value("slug"), location: value("location"), region: value("region"),
    coordinates: !latitude && !longitude ? null : {
      latitude: latitude ? Number(latitude) : null, longitude: longitude ? Number(longitude) : null, source: "",
    },
  });
  if (!parsed.success) redirect("/admin/ubicaciones?error=datos");
  try {
    await saveLocation(parsed.data);
  } catch {
    redirect("/admin/ubicaciones?error=guardar");
  }
  revalidatePath("/", "layout");
  redirect("/admin/ubicaciones?guardada=" + parsed.data.slug);
}

export default async function Locations({ searchParams }: PageProps<"/admin/ubicaciones">) {
  await requirePanelRole();
  const params = await searchParams;
  const stories = await getStories();
  const saved = stories.find(story => story.slug === params.guardada);
  return (
    <section className="mt-6 grid gap-4">
      <h1 className="font-headline text-headline-lg">Ubicaciones</h1>
      <p className="text-body-md text-on-surface-variant">Aquí puedes cambiar el punto principal. Para ocultar todo el mapa, borra ambas coordenadas y revisa también las de cada foto en «Editar historia completa».</p>
      {params.error && <p role="alert" className="text-error">{params.error === "datos" ? "Revisa el lugar y las dos coordenadas." : "No se han guardado los cambios."}</p>}
      {saved && <p role="status" className="text-secondary">Ubicación guardada en «{saved.title}».</p>}
      {stories.map(story => (
        <details key={story.slug} className="rounded-xl bg-surface-container-lowest border border-outline-variant p-5">
          <summary tabIndex={0} className="cursor-pointer font-headline text-title-lg text-primary [overflow-wrap:anywhere]">{story.title}</summary>
          <form action={update} className="mt-5 grid sm:grid-cols-2 gap-4 text-label-lg">
            <input type="hidden" name="slug" value={story.slug} />
            <div className="grid min-w-0 gap-4 sm:col-span-2">
              <PlaceFields defaults={{
                location: story.location ?? "", region: story.region ?? "",
                latitude: String(story.coordinates?.latitude ?? ""), longitude: String(story.coordinates?.longitude ?? ""),
              }} />
            </div>
            <button tabIndex={0} type="submit" className="justify-self-start cursor-pointer bg-primary text-on-primary hover:bg-primary-container px-6 py-3 rounded-full">Guardar ubicación</button>
          </form>
          <Link tabIndex={0} className="inline-block mt-4 py-2 text-primary underline" prefetch={false}
            href={"/admin/historias?editar=" + story.slug}>Editar historia completa</Link>
        </details>
      ))}
    </section>
  );
}
