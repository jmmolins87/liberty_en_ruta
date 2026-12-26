import { CookieSettings } from "@/components/CookiePreferences";

export const metadata = {
  title: "Política de cookies · Liberty en ruta",
  description: "Qué cookies usa Liberty en ruta, cómo funcionan los mapas opcionales y cómo cambiar tu elección.",
  alternates: { canonical: "/cookies" },
  openGraph: {
    type: "website" as const,
    locale: "es_ES",
    siteName: "Liberty en ruta",
    title: "Política de cookies · Liberty en ruta",
    description: "Qué cookies usa Liberty en ruta, cómo funcionan los mapas opcionales y cómo cambiar tu elección.",
    url: "/cookies",
  },
};

export default function CookiesPage() {
  return (
    <>
      <h1>Política de cookies</h1>
      <p>Una cookie es un dato que tu navegador guarda para que la web recuerde información entre visitas. En Liberty en ruta puedes leer todas las historias sin aceptar los mapas externos. No utilizamos cookies de publicidad ni servicios de análisis de terceros.</p>
      <CookieSettings label="Cambiar mis preferencias" />
      <h2>Cookies necesarias de este sitio</h2>
      <dl className="space-y-4">
        <div><dt className="font-mono text-label-lg">liberty-consent</dt><dd>Recuerda si has permitido o rechazado los mapas y las estadísticas propias durante 180 días. Se crea al elegir una opción.</dd></div>
        <div><dt className="font-mono text-label-lg">__Host-liberty-member</dt><dd>Identifica la sesión del área privada durante un máximo de ocho horas. Se retira al cerrar sesión.</dd></div>
        <div><dt className="font-mono text-label-lg">__Host-liberty-member-activation</dt><dd>Vincula la activación con el navegador que pidió el código. Dura diez minutos como máximo.</dd></div>
      </dl>
      <h2>Estadísticas propias (solo si las aceptas)</h2>
      <p>Si activas las estadísticas, contamos por día las visitas, las páginas vistas y los clics en historias, Instagram, contacto o «Cómo llegar», junto con categorías generales como móvil u ordenador y si llegaste desde Instagram o Google. No guardamos tu dirección IP, tu navegador ni ningún identificador, no creamos perfiles y no enviamos estos datos a terceros. Solo se ven de forma agregada en el área privada. Puedes desactivarlas en cualquier momento en «Configurar cookies».</p>
      <h2>Seguridad de los formularios</h2>
      <p>Al enviar una consulta o iniciar sesión, Google reCAPTCHA puede establecer la cookie de seguridad <code>_GRECAPTCHA</code> en recaptcha.net para detectar automatismos. Su duración la determina Google. Consulta el <a tabIndex={0} href="/privacidad#recaptcha">uso de reCAPTCHA</a>.</p>
      <h2>Mapas opcionales</h2>
      <p>Si lo permites, al abrir un mapa tu navegador contacta con OpenStreetMap Foundation para mostrar la zona de la historia. Recibe tu IP, información del navegador y la zona consultada. El almacenamiento que pueda usar este proveedor se rige por su <a tabIndex={0} href="https://osmfoundation.org/wiki/Privacy_Policy" rel="noreferrer">política de privacidad</a>.</p>
      <p>Si rechazas los mapas, la web mantiene visibles las coordenadas. Seguir un enlace externo a OpenStreetMap o Instagram te lleva directamente a ese servicio.</p>
      <h2>«Cómo llegar» y Google Maps</h2>
      <p>Esta web no carga Google Maps ni pide tu ubicación al abrir una historia. Solo si pulsas «Cómo llegar» se abre en otra pestaña una página de esta web que te pedirá permiso de ubicación para preparar la ruta; no guardamos esa ubicación. Si das permiso, esa pestaña continúa a Google Maps, que recibe tu punto de partida y el destino y puede usar su propio almacenamiento en su dominio según su <a tabIndex={0} href="https://policies.google.com/technologies/cookies" rel="noreferrer">política de cookies</a>. Si no das permiso, esa pestaña te explicará cómo activarlo y reintentar.</p>
      <h2>Cómo cambiar tu elección</h2>
      <p>En «Configurar cookies», al pie de la página, puedes activar o desactivar los mapas y guardar tu elección. Al desactivarlos se bloquean las siguientes cargas. Puedes borrar los datos ya guardados desde los ajustes del navegador. Si bloqueas todas las cookies, no podrás mantener una sesión privada.</p>
      <p>Consulta cómo ejercer tus derechos en la <a tabIndex={0} href="/privacidad">política de privacidad</a>.</p>
    </>
  );
}
