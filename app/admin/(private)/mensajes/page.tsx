import Link from "next/link";
import { getInbox } from "@/lib/inbox";
import { formatDate } from "@/content/instagram";
import { requireMember } from "../session";

export const metadata = { title: "Mensajes — Liberty en ruta" };

export default async function Inbox({ searchParams }: PageProps<"/admin/mensajes">) {
  await requireMember();
  const number = Number((await searchParams).pagina);
  const page = Number.isSafeInteger(number) && number > 0 ? number : 1;
  const inbox = await getInbox(page).catch(() => null);
  if (!inbox) return <p role="alert" className="mt-6">No se ha podido abrir la bandeja privada. Comprueba el almacenamiento.</p>;

  return (
    <section className="mt-6 grid gap-5">
      <h1 className="font-headline text-headline-lg">Mensajes</h1>
      {!inbox.messages.length && <p>No hay mensajes en esta página.</p>}
      {inbox.messages.map(message => (
        <article className="grid gap-3 rounded-xl bg-surface-container-lowest border border-outline-variant p-6 [overflow-wrap:anywhere]" key={message.id}>
          <div className="text-mono-sm font-mono text-primary">{message.tipo} · {formatDate(message.createdAt)}</div>
          <h2 className="font-headline text-headline-md">{message.ruta}</h2>
          <p className="whitespace-pre-wrap">{message.mensaje}</p>
          <p>{message.nombre} · <a className="underline text-primary" href={"mailto:" + encodeURIComponent(message.email).replace("%40", "@")}>{message.email}</a> {message.instagram}</p>
          {message.attached && <a className="text-primary underline" href={"/api/admin/adjuntos/" + message.id}>Ver foto adjunta</a>}
        </article>
      ))}
      <div className="flex gap-4 text-primary underline">
        {page > 1 && <Link href={"?pagina=" + (page - 1)}>Anterior</Link>}
        {inbox.more && <Link href={"?pagina=" + (page + 1)}>Siguiente</Link>}
      </div>
    </section>
  );
}
