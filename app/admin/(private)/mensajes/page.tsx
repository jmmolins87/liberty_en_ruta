import Link from "next/link";
import ReplyForm from "@/components/ReplyForm";
import { canReceive, readReceived, receivedList, sentReplies } from "@/lib/contact-mail";
import { contactEmail } from "@/lib/features";
import { getInbox } from "@/lib/inbox";
import { formatDate } from "@/content/instagram";
import { requirePanelRole } from "../session";

export const metadata = { title: "Mensajes — Liberty en ruta" };
const link = "py-3 text-primary underline";
const card = "grid min-w-0 gap-3 rounded-xl bg-surface-container-lowest border border-outline-variant p-5 [overflow-wrap:anywhere]";

const sample = {
  id: "ejemplo", nombre: "Elena", email: "elena@example.org", createdAt: "2026-12-17T10:00:00Z",
  tipo: "Consulta", ruta: "Ruta por la Sierra de Albarracín", attached: false, instagram: "",
  mensaje: "¿Qué parada recomendaríais para pasar el primer fin de semana en la sierra?",
};
const sampleMail = {
  ...sample, nombre: "Marcos", email: "marcos@example.org", ruta: "Senderos de Orihuela del Tremedal",
  mensaje: "Me encantó el paseo entre pinos. ¿Se puede hacer la ruta completa en una mañana?",
};

async function Replies({ demo, kind, id, email }: { demo: boolean; kind: "mail" | "web"; id: string; email: string }) {
  const sent = demo ? [] : await sentReplies(kind, id).catch(() => null);
  return (
    <>
      {!sent && <p role="alert">No se pudo consultar el historial de respuestas.</p>}
      {sent?.map(reply => <div key={reply.createdAt} className="rounded-lg bg-surface-container-low p-3">
        <p className="text-label-lg">Tu respuesta · {formatDate(reply.createdAt)}</p>
        <p className="whitespace-pre-wrap">{reply.text}</p>
      </div>)}
      <ReplyForm kind={kind} id={id} email={email} />
    </>
  );
}

async function Mail({ demo, id, after }: { demo: boolean; id?: string; after?: string }) {
  if (!demo && !canReceive()) return <p>La recepción de correo directo aún no está configurada.</p>;
  if (id) {
    const message = demo
      ? (id === sampleMail.id ? sampleMail : null)
      : await readReceived(id).catch(() => null);
    if (!message) return <p role="alert">No se pudo abrir este correo.</p>;
    return <article className={card}>
      <h2 className="font-headline text-headline-md">{message.ruta}</h2>
      <p>{message.nombre} · {formatDate(message.createdAt)}</p>
      <p className="whitespace-pre-wrap">{message.mensaje}</p>
      <Replies demo={demo} kind="mail" id={id} email={message.email} />
    </article>;
  }
  const page = demo
    ? { messages: [{ id: sampleMail.id, from: sampleMail.nombre, subject: sampleMail.ruta, created_at: sampleMail.createdAt }], next: undefined }
    : await receivedList(after).catch(() => null);
  if (!page) return <p role="alert">No se pudo consultar el correo. Comprueba la conexión con Resend.</p>;
  return <>
    {!page.messages.length && <p>No hay correos en esta página.</p>}
    {page.messages.map(item => (
      <Link tabIndex={0} prefetch={false} key={item.id} className={card} href={"/admin/mensajes?correo=" + item.id}>
        <h2 className="font-headline text-title-lg text-primary underline">{item.subject || "Sin asunto"}</h2>
        <p>{item.from} · {formatDate(item.created_at)}</p>
      </Link>
    ))}
    {page.next && <Link tabIndex={0} prefetch={false} className={link} href={"/admin/mensajes?correo=entrada&after=" + page.next}>Siguiente</Link>}
  </>;
}

export default async function Inbox({ searchParams }: PageProps<"/admin/mensajes">) {
  const demo = await requirePanelRole() === "demo";
  const params = await searchParams;
  const number = Number(params.pagina);
  const page = Number.isSafeInteger(number) && number > 0 ? number : 1;
  const mail = typeof params.correo === "string" ? params.correo : "";
  const inbox = mail ? null : demo
    ? { messages: page === 1 ? [sample] : [], more: false }
    : await getInbox(page).catch(() => null);

  return (
    <section className="mt-6 grid min-w-0 gap-4">
      <h1 className="font-headline text-headline-lg">Mensajes</h1>
      <nav aria-label="Buzón" className="flex flex-wrap gap-x-5 text-label-lg">
        <Link tabIndex={0} prefetch={false} href="/admin/mensajes" aria-current={!mail ? "page" : undefined} className={link}>Formulario web</Link>
        <Link tabIndex={0} prefetch={false} href="/admin/mensajes?correo=entrada" aria-current={mail ? "page" : undefined} className={link}>{contactEmail}</Link>
      </nav>
      {mail ? <Mail demo={demo} id={mail === "entrada" ? undefined : mail} after={typeof params.after === "string" ? params.after : undefined} />
        : !inbox ? <p role="alert">No se ha podido abrir la bandeja privada. Comprueba el almacenamiento.</p> : <>
          {!inbox.messages.length && <p>No hay mensajes en esta página.</p>}
          {inbox.messages.map(message => (
            <article className={card} key={message.id}>
              <p className="font-mono text-mono-sm text-primary">{message.tipo} · {formatDate(message.createdAt)}</p>
              <h2 className="font-headline text-headline-md">{message.ruta}</h2>
              <p>{message.nombre} · {message.email} {message.instagram}</p>
              <p className="whitespace-pre-wrap">{message.mensaje}</p>
              {message.attached && <a tabIndex={0} className="text-primary underline" href={"/api/admin/adjuntos/" + message.id}>Ver foto adjunta</a>}
              <Replies demo={demo} kind="web" id={message.id} email={message.email} />
            </article>
          ))}
          <div className="flex gap-4 text-primary underline">
            {page > 1 && <Link tabIndex={0} href={"?pagina=" + (page - 1)}>Anterior</Link>}
            {inbox.more && <Link tabIndex={0} href={"?pagina=" + (page + 1)}>Siguiente</Link>}
          </div>
        </>}
    </section>
  );
}
