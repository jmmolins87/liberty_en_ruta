import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStories, place, saveLocation } from "@/lib/stories";
import { requireMember } from "../session";

export const metadata = { title: "Ubicaciones — Liberty en ruta" };

async function update(form: FormData) {
  "use server";
  await requireMember();
  const value = (name: string) => String(form.get(name) || "").trim();
  const latitude = value("latitude");
  const longitude = value("longitude");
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

const input = "mt-1 block w-full min-w-0 bg-surface border border-outline px-3 py-3 rounded-md text-base";

export default async function Locations({ searchParams }: PageProps<"/admin/ubicaciones">) {
  await requireMember();
  const params = await searchParams;
  const stories = await getStories();
  const saved = stories.find(story => story.slug === params.guardada);
  return (
    <section className="mt-6 grid gap-4">
      <h1 className="font-headline text-headline-lg">Ubicaciones</h1>
      <p className="text-body-md text-on-surface-variant">Elige una historia para cambiar el lugar y el punto del mapa. Deja ambas coordenadas vacías para ocultar el mapa.</p>
      {params.error && <p role="alert" className="text-error">{params.error === "datos" ? "Revisa el lugar y las dos coordenadas." : "No se han guardado los cambios."}</p>}
      {saved && <p role="status" className="text-secondary">Ubicación guardada en «{saved.title}».</p>}
      {stories.map(story => (
        <details key={story.slug} className="rounded-xl bg-surface-container-lowest border border-outline-variant p-5">
          <summary className="cursor-pointer font-headline text-title-lg text-primary [overflow-wrap:anywhere]">{story.title}</summary>
          <form action={update} className="mt-5 grid sm:grid-cols-2 gap-4 text-label-lg">
            <input type="hidden" name="slug" value={story.slug} />
            <label>Lugar<input className={input} name="location" defaultValue={story.location ?? ""} maxLength={120} required /></label>
            <label>Provincia o región<input className={input} name="region" defaultValue={story.region ?? ""} maxLength={120} required /></label>
            <label>Latitud<input className={input} name="latitude" type="number" step="any" min="-90" max="90" defaultValue={story.coordinates?.latitude} /></label>
            <label>Longitud<input className={input} name="longitude" type="number" step="any" min="-180" max="180" defaultValue={story.coordinates?.longitude} /></label>
            <button type="submit" className="justify-self-start cursor-pointer bg-primary text-on-primary hover:bg-primary-container px-6 py-3 rounded-full">Guardar ubicación</button>
          </form>
          <Link className="inline-block mt-4 py-2 text-primary underline" prefetch={false}
            href={"/admin/historias?editar=" + story.slug}>Editar historia completa</Link>
        </details>
      ))}
    </section>
  );
}
