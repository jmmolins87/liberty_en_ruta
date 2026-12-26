import Link from "next/link";
import { loadAnalytics, sampleAnalytics, summarizeAnalytics } from "@/lib/analytics";
import { requirePanelRole } from "../session";

export const instant = false;
export const metadata = { title: "Estadísticas — Liberty en ruta" };

const labels: Record<string, string> = {
  historia: "Historias abiertas", historias: "Listado de historias", instagram: "Instagram",
  contacto: "Contacto", correo: "Correo", explorar: "Explorar el carrusel",
  "como-llegar": "Cómo llegar", externo: "Enlaces externos",
  directo: "Directo / sin origen", google: "Google", otro: "Otras webs",
  movil: "Móvil", ordenador: "Ordenador", "/": "Inicio", "/historias": "Historias",
  "/contacto": "Contacto", "/privacidad": "Privacidad", "/cookies": "Cookies",
  "/aviso-legal": "Aviso legal",
};
const card = "rounded-xl border border-outline-variant bg-surface-container-lowest p-5";
const ranges = [7, 30, 90];

function Ranking({ title, rows }: { title: string; rows: { name: string; count: number }[] }) {
  const max = rows[0]?.count ?? 1;
  return (
    <section className={card} aria-label={title}>
      <h2 className="font-headline text-title-lg">{title}</h2>
      {rows.length ? (
        <ul className="mt-3 grid gap-2">
          {rows.map((row) => (
            <li key={row.name} className="grid gap-1">
              <span className="flex justify-between gap-3 text-body-md">
                <span className="min-w-0 [overflow-wrap:anywhere]">{labels[row.name] ?? row.name}</span>
                <strong className="tabular-nums">{row.count}</strong>
              </span>
              <span aria-hidden="true" className="h-2 rounded-full bg-surface-container">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(4, (row.count / max) * 100)}%` }} />
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-body-md text-on-surface-variant">Todavía sin datos en este periodo.</p>}
    </section>
  );
}

export default async function StatisticsPage({ searchParams }: PageProps<"/admin/estadisticas">) {
  const role = await requirePanelRole();
  const requested = Number((await searchParams).dias);
  const days = ranges.includes(requested) ? requested : 30;
  const demo = role === "demo";
  const events = demo ? sampleAnalytics(days) : await loadAnalytics(days).catch(() => []);
  const stats = summarizeAnalytics(events, days);
  const maxViews = Math.max(1, ...stats.series.map((point) => point.views));
  const kpis = [
    ["Visitas", stats.visits], ["Páginas vistas", stats.pageviews],
    ["Clics", stats.clicks], ["Clics por cada 100 páginas", stats.clickRate],
  ] as const;

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg">Estadísticas</h1>
        <p className="mt-2 text-body-md text-on-surface-variant">
          Recuento propio y agregado de quienes aceptan las estadísticas en las cookies:
          sin IP, sin identificadores y sin terceros. Tu propia navegación con sesión no cuenta.
        </p>
        {demo && <p className="mt-2 text-label-lg text-secondary">Ejemplo de la demo: datos ficticios, no son visitas reales.</p>}
      </div>

      <nav aria-label="Periodo" className="flex flex-wrap gap-2">
        {ranges.map((range) => (
          <Link key={range} tabIndex={0} prefetch={false} href={`/admin/estadisticas?dias=${range}`}
            aria-current={range === days ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 text-label-lg ${range === days ? "border-primary bg-primary text-on-primary" : "border-outline-variant text-primary hover:border-primary"}`}>
            {range} días
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(([label, value]) => (
          <section key={label} className={card} aria-label={label}>
            <p className="font-headline text-headline-lg tabular-nums">{value}</p>
            <p className="text-label-lg text-on-surface-variant">{label}</p>
          </section>
        ))}
      </div>

      <section className={card} aria-label="Páginas vistas por día">
        <h2 className="font-headline text-title-lg">Páginas vistas por día</h2>
        <div className="mt-4 flex h-36 items-end gap-1" role="img"
          aria-label={`Serie de ${days} días, máximo ${maxViews} páginas en un día`}>
          {stats.series.map((point) => (
            <span key={point.day} title={`${point.day}: ${point.views} páginas, ${point.clicks} clics`}
              className="min-w-0 flex-1 rounded-t bg-primary/80"
              style={{ height: `${Math.max(3, (point.views / maxViews) * 100)}%` }} />
          ))}
        </div>
        <p className="mt-2 flex justify-between text-label-sm text-on-surface-variant">
          <span>{stats.series[0]?.day}</span><span>{stats.series.at(-1)?.day}</span>
        </p>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <Ranking title="Páginas más vistas" rows={stats.topPages} />
        <Ranking title="Historias más abiertas" rows={stats.topStories} />
        <Ranking title="Clics por tipo" rows={stats.clicksByKind} />
        <Ranking title="Origen de las visitas" rows={stats.referrers} />
        <Ranking title="Dispositivo" rows={stats.devices} />
        <section className={card} aria-label="Ideas para controlar">
          <h2 className="font-headline text-title-lg">Ideas para controlar</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-body-md text-on-surface-variant">
            <li>Qué historia se abre más tras compartirla en Instagram y cuál no se abre nunca.</li>
            <li>Si «Cómo llegar» y el contacto reciben clics: son las señales de interés real.</li>
            <li>Comparar 7 días tras cada publicación nueva con los 7 anteriores.</li>
            <li>Propuestas siguientes: exportar CSV, aviso semanal y limpieza automática de recuentos antiguos.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
