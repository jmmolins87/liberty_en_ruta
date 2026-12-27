import { contactEmail } from "@/lib/features";
import { legalDetails } from "@/lib/legal";

export const metadata = {
  title: "Aviso legal · Liberty en ruta",
  description: "Información sobre el sitio, contacto, uso de las rutas, fotografías y mapas de Liberty en ruta.",
  alternates: { canonical: "/aviso-legal" },
  openGraph: {
    type: "website" as const,
    locale: "es_ES",
    siteName: "Liberty en ruta",
    title: "Aviso legal · Liberty en ruta",
    description: "Información sobre el sitio, contacto, uso de las rutas, fotografías y mapas de Liberty en ruta.",
    url: "/aviso-legal",
  },
};

export default function LegalNotice() {
  return (
    <>
      <h1>Aviso legal</h1>
      <p>Liberty en ruta es un diario de viajes en autocaravana. En esta web compartimos relatos, fotografías y mapas de las paradas del viaje.</p>
      <h2>Información del sitio y contacto</h2>
      <dl className="divide-y divide-outline-variant rounded-lg bg-surface-container-low px-4 text-body-md [&_div]:grid [&_div]:gap-1 [&_div]:py-3 sm:[&_div]:grid-cols-[11rem_1fr] [&_dt]:font-semibold">
        <div><dt>Sitio web</dt><dd>www.libertyenruta.com</dd></div>
        {legalDetails.map(([label, value]) => value && (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
        <div><dt>Correo de contacto</dt><dd><a tabIndex={0} href={"mailto:" + contactEmail}>{contactEmail}</a></dd></div>
      </dl>
      <p>También puedes usar el <a tabIndex={0} href="/contacto">formulario de contacto</a> para comunicar un error, solicitar una corrección o preguntar por el uso de una fotografía.</p>

      <h2>Rutas y ubicaciones</h2>
      <p>Las historias describen experiencias personales en las fechas indicadas. Los marcadores pueden señalar el lugar de una fotografía o un punto de referencia elegido para la historia. No indican necesariamente dónde aparcar o pernoctar.</p>
      <p>Antes de viajar, comprueba los accesos, la señalización y las normas locales. Las condiciones del terreno y las restricciones pueden cambiar.</p>

      <h2>Fotografías, textos y logotipo</h2>
      <p>Puedes compartir los enlaces a las historias. Para reproducir, adaptar o distribuir fotografías, textos o el logotipo, pide permiso a sus titulares salvo que una licencia o la ley permita ese uso.</p>
      <p>Si apareces en una imagen y quieres que la revisemos o retiremos, envíanos el enlace de la historia y el número de la foto. Así podremos localizarla sin que tengas que enviarnos una copia.</p>

      <h2>Mapas y enlaces externos</h2>
      <p>Los mapas utilizan datos de <a tabIndex={0} href="https://www.openstreetmap.org/copyright" rel="noreferrer">© colaboradores de OpenStreetMap</a>.
        Las sugerencias de sitios utilizan el buscador Photon con datos de OpenStreetMap. Las sugerencias de localidades se basan en <a tabIndex={0} href="https://www.geonames.org/" rel="noreferrer">GeoNames</a>,
        con licencia <a tabIndex={0} href="https://creativecommons.org/licenses/by/4.0/deed.es" rel="noreferrer">CC BY 4.0</a>.</p>
      <p>Al visitar Instagram u otros sitios enlazados se aplican las condiciones de cada servicio. Puedes leer las historias sin activar los mapas.</p>
      <p>«Cómo llegar» abre en otra pestaña una página de esta web que solo entonces solicita tu ubicación para preparar la ruta; la historia que estás leyendo no la pide. Si das permiso, esa pestaña continúa a Google Maps, que recibe tu punto de partida y el destino. Si lo deniegas, esa pestaña te explicará cómo activarlo y reintentar. No guardamos tu ubicación.</p>

      <h2>Privacidad y cookies</h2>
      <p>La <a tabIndex={0} href="/privacidad">política de privacidad</a> explica cómo usamos tus datos y cómo ejercer tus derechos.
        En la <a tabIndex={0} href="/cookies">política de cookies</a> puedes cambiar tu decisión sobre los mapas externos.</p>
    </>
  );
}
