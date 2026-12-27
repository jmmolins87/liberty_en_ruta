import { contactEmail } from "@/lib/features";
import { publisher } from "@/lib/legal";

export const metadata = {
  title: "Política de privacidad · Liberty en ruta",
  description: "Cómo trata Liberty en ruta tus datos de contacto, los mapas y tu ubicación, y cómo ejercer tus derechos.",
  alternates: { canonical: "/privacidad" },
  openGraph: {
    type: "website" as const,
    locale: "es_ES",
    siteName: "Liberty en ruta",
    title: "Política de privacidad · Liberty en ruta",
    description: "Cómo trata Liberty en ruta tus datos de contacto, los mapas y tu ubicación, y cómo ejercer tus derechos.",
    url: "/privacidad",
  },
};

export default function Privacy() {
  return (
    <>
      <h1>Política de privacidad</h1>
      <p>{publisher ? publisher + " es responsable del tratamiento de los datos en www.libertyenruta.com." : "Esta política explica el tratamiento de datos en www.libertyenruta.com."}
        Puedes escribir a <a tabIndex={0} href={"mailto:" + contactEmail}>{contactEmail}</a> o consultar el <a tabIndex={0} href="/aviso-legal">aviso legal</a>.</p>
      <h2>Cuando nos escribes</h2>
      <p>Con tu consentimiento usamos el nombre, correo, asunto y mensaje del formulario para gestionar tu consulta y responderte. Necesitamos esos campos para tramitar el envío. El mensaje queda en un buzón privado. No se publica ni se utiliza para enviarte publicidad.</p>
      <p>Si escribes directamente por correo, tratamos tu dirección y lo que decidas compartir para atender tu petición. Evita incluir datos sensibles o información de otras personas.</p>
      <h2>Acceso y seguridad</h2>
      <p>Para proteger la cuenta privada y evitar abusos, tratamos identificadores de sesión, dirección IP, correo de activación o acceso y códigos temporales. La contraseña se guarda mediante una huella de verificación. La base es el interés legítimo en mantener seguro el diario y prevenir accesos indebidos.</p>
      <h2 id="recaptcha" className="scroll-mt-24">Protección de formularios</h2>
      <p>Para evitar envíos automáticos y proteger el acceso, al enviar el formulario de contacto o iniciar sesión utilizamos Google reCAPTCHA. Google puede recibir tu IP, información del navegador y señales de interacción para evaluar el riesgo. La comprobación no incluye el texto de tu mensaje ni tu contraseña.</p>
      <p>La base es el interés legítimo de prevenir abusos. Si la verificación falla, el envío se bloquea. Puedes volver a intentarlo o escribirnos directamente por correo. Consulta la <a tabIndex={0} href="https://policies.google.com/privacy" rel="noreferrer">privacidad de Google</a> y sus <a tabIndex={0} href="https://policies.google.com/terms" rel="noreferrer">condiciones</a>.</p>
      <h2>Estadísticas de lectura</h2>
      <p>Solo con tu consentimiento en las preferencias de cookies contamos visitas, páginas y clics de forma agregada por día, con categorías generales de origen y dispositivo. No guardamos IP ni identificadores, no elaboramos perfiles y los recuentos solo se consultan en el área privada. Puedes retirar el consentimiento en cualquier momento.</p>
      <h2>Información de las rutas</h2>
      <p>El editor puede publicar fotos, fechas, relatos y ubicaciones en la web y compartirlos en Instagram. El mapa público puede incluir el punto de la historia y las coordenadas de cada foto, extraídas del GPS o introducidas por el editor. Los archivos publicados en la web se procesan para retirar los metadatos originales. No pedimos al lector su ubicación.</p>
      <p>Solo si autorizas los mapas y abres uno se establece una conexión con OpenStreetMap. Puedes cambiar esa decisión en la <a tabIndex={0} href="/cookies">política de cookies</a>.</p>
      <h2>Tu ubicación y Google Maps</h2>
      <p>No pedimos ni guardamos tu ubicación al leer las historias. Solo si pulsas «Cómo llegar» se abre en otra pestaña una página de esta web que te pedirá permiso para usarla como punto de partida; si lo das, esa pestaña continúa a Google Maps, que recibe las coordenadas de tu punto de partida y el destino y las trata según su <a tabIndex={0} href="https://policies.google.com/privacy" rel="noreferrer">política de privacidad</a>. Si no das permiso, esa pestaña te explicará cómo activarlo y reintentar.</p>
      <h2>Quién puede recibir datos</h2>
      <p>Usamos Vercel para alojar el sitio y almacenar información, y Resend para gestionar el correo. OpenStreetMap y Google Maps solo reciben datos en los casos descritos arriba, cuando activas un mapa o abres un enlace de ruta. En el área privada, al buscar un lugar o sitio el texto escrito se consulta en el buscador Photon, con datos de OpenStreetMap, para sugerir coincidencias y coordenadas.</p>
      <p> Estos proveedores pueden tratar datos fuera del Espacio Económico Europeo. Puedes pedirnos información sobre las garantías aplicables y consultar las políticas de <a tabIndex={0} href="https://vercel.com/legal/privacy-policy" rel="noreferrer">Vercel</a> y <a tabIndex={0} href="https://resend.com/legal/privacy-policy" rel="noreferrer">Resend</a>.</p>
      <h2>Conservación</h2>
      <p>El criterio para conservar consultas y respuestas es el tiempo necesario para resolverlas y atender posibles responsabilidades. El buzón requiere revisión y borrado manual. Los datos de acceso se mantienen mientras la cuenta esté activa. Las historias permanecen publicadas hasta su retirada.</p>
      <h2>Tus derechos</h2>
      <p>Puedes pedir acceso, rectificación, supresión, limitación, oposición o portabilidad cuando corresponda. Para hacerlo o retirar tu consentimiento, escribe a <a tabIndex={0} href={"mailto:" + contactEmail}>{contactEmail}</a>. La retirada no afecta al tratamiento anterior.</p>
      <p>También puedes presentar una reclamación ante la <a tabIndex={0} href="https://www.aepd.es/" rel="noreferrer">Agencia Española de Protección de Datos</a>.</p>
    </>
  );
}
