// Comprobación de configuración de producción, alineada con el código.
//
// Uso:
//   node scripts/check-production.mjs        entorno de producción inyectado
//   node scripts/check-production.mjs --ci   CI, sin secretos
//
// Solo lee variables ya inyectadas: nunca imprime valores ni contacta con
// servicios externos. En modo --ci la ausencia de variables de producción
// es un aviso (no hay secretos en CI), pero cualquier valor presente e
// incompatible sigue siendo un error, y se verifican los invariantes
// estáticos del repositorio (Node/pnpm fijados y Dependabot presente).
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
if (args.some(arg => arg !== "--ci")) {
  console.error("Uso: node scripts/check-production.mjs [--ci]");
  process.exitCode = 2;
} else {
  const ci = args.includes("--ci");
  const read = name => process.env[name]?.trim() || undefined;
  const problems = [];
  const warnings = [];
  const notes = [];
  // En CI no se exigen secretos: lo ausente se resume en una nota y
  // lo presente pero inválido sigue fallando.
  const missingNames = [];
  const missing = message => {
    if (ci) missingNames.push(message.replace("Falta ", ""));
    else problems.push(message);
  };

  const canonicalSite = "https://www.libertyenruta.com";
  const memberEmail = "admin@libertyenruta.com";
  const contactEmail = "hola@libertyenruta.com";
  const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

  for (const name of [
    "ADMIN_SESSION_SECRET", "ADMIN_MAIL_FROM", "ADMIN_RECOVERY_EMAIL", "ADMIN_SITE_URL",
    "LIBERTY_SUPABASE_URL", "LIBERTY_SUPABASE_SECRET_KEY", "RESEND_API_KEY", "RESEND_RECEIVING_API_KEY",
    "RECAPTCHA_SITE_KEY", "RECAPTCHA_PROJECT_ID", "RECAPTCHA_API_KEY",
    // El aviso legal muestra el titular desde LEGAL_OWNER (lib/legal.ts):
    // sin él la página sale sin titular, así que en producción es requisito,
    // no un aviso opcional.
    "LEGAL_OWNER",
  ]) {
    if (!read(name)) missing("Falta " + name);
  }

  // Admin opcional de entorno (lib/admin-auth.ts): o están las dos
  // variables y el hash tiene formato sal:hash, o no hay admin.
  const adminUser = read("LIBERTY_ADMIN_USERNAME")?.toLowerCase();
  const adminHash = read("LIBERTY_ADMIN_PASSWORD_HASH");
  if (Boolean(adminUser) !== Boolean(adminHash)) {
    problems.push("LIBERTY_ADMIN_USERNAME y LIBERTY_ADMIN_PASSWORD_HASH deben definirse juntas.");
  }
  if (adminUser && (adminUser === memberEmail || adminUser === "demo")) {
    problems.push("LIBERTY_ADMIN_USERNAME debe ser distinto del buzón de la membresía y de demo.");
  }
  if (adminHash && !/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(adminHash)) {
    problems.push("LIBERTY_ADMIN_PASSWORD_HASH debe tener formato <sal-hex>:<hash-hex> (scrypt), nunca la contraseña en claro.");
  }

  if (read("ADMIN_SESSION_SECRET") && Buffer.byteLength(read("ADMIN_SESSION_SECRET")) < 32) {
    problems.push("ADMIN_SESSION_SECRET debe tener al menos 32 bytes.");
  }

  if (read("ADMIN_SITE_URL") && read("ADMIN_SITE_URL").replace(/\/$/, "") !== canonicalSite) {
    problems.push("ADMIN_SITE_URL no coincide con el dominio canónico HTTPS.");
  }

  // Recuperación y códigos de subida: solo el buzón de la membresía
  // (lib/admin-mail.ts descarta cualquier otro destinatario).
  if (read("ADMIN_RECOVERY_EMAIL") && read("ADMIN_RECOVERY_EMAIL") !== memberEmail) {
    problems.push("ADMIN_RECOVERY_EMAIL debe ser el buzón de la membresía (" + memberEmail + ").");
  }
  const activation = read("ADMIN_ACTIVATION_EMAIL")?.toLowerCase();
  if (!activation) {
    if (!ci) warnings.push("Hace falta ADMIN_ACTIVATION_EMAIL si todavía no se activó la cuenta.");
  } else if (!emailPattern.test(activation) || activation === memberEmail) {
    problems.push("ADMIN_ACTIVATION_EMAIL debe ser una dirección personal válida, distinta del buzón de la membresía.");
  }
  if (read("ADMIN_DEMO_ENABLED") === "true") {
    warnings.push("ADMIN_DEMO_ENABLED=true: la demo sigue activa; retírala tras activar la cuenta.");
  } else if (read("ADMIN_DEMO_ENABLED") && read("ADMIN_DEMO_ENABLED") !== "false") {
    problems.push("ADMIN_DEMO_ENABLED solo admite true o false.");
  }

  // Remitente: debe ser una dirección del dominio verificado en Resend
  // (o un subdominio suyo), nunca la dirección personal de activación.
  const mailFrom = read("ADMIN_MAIL_FROM");
  if (mailFrom) {
    const address = (mailFrom.match(/<([^<>]+)>\s*$/)?.[1] ?? mailFrom).trim().toLowerCase();
    const domain = address.split("@")[1];
    if (!emailPattern.test(address) || !(domain === "libertyenruta.com" || domain?.endsWith(".libertyenruta.com"))) {
      problems.push("ADMIN_MAIL_FROM debe ser un remitente verificado de libertyenruta.com (por ejemplo, Nombre <" + contactEmail + ">).");
    } else if (activation && address === activation) {
      problems.push("ADMIN_MAIL_FROM no puede ser la dirección personal de activación.");
    }
  }
  if (read("CONTACT_NOTIFY_ENABLED") && !["true", "false"].includes(read("CONTACT_NOTIFY_ENABLED"))) {
    problems.push("CONTACT_NOTIFY_ENABLED solo admite true o false.");
  } else if (read("CONTACT_NOTIFY_ENABLED") === "false") {
    warnings.push("El aviso por correo de los mensajes de contacto está desactivado; solo se verán en el panel.");
  }

  // Almacenamiento Supabase (lib/object-storage.ts): URL https del proyecto
  // dedicado y clave secreta de servidor; los buckets público y privado
  // deben ser distintos (por defecto liberty-public y liberty-private).
  const supabaseUrl = read("LIBERTY_SUPABASE_URL");
  if (supabaseUrl) {
    let parsed;
    try { parsed = new URL(supabaseUrl); } catch { parsed = null; }
    if (!parsed || parsed.protocol !== "https:" || parsed.username || parsed.password ||
        (parsed.pathname !== "/" && parsed.pathname !== "")) {
      problems.push("LIBERTY_SUPABASE_URL debe ser la URL https del proyecto Supabase, sin credenciales ni ruta.");
    }
  }
  const publicBucket = read("LIBERTY_PUBLIC_BUCKET") || "liberty-public";
  const privateBucket = read("LIBERTY_PRIVATE_BUCKET") || "liberty-private";
  if (publicBucket === privateBucket) {
    problems.push("Los buckets público y privado de Supabase deben ser distintos.");
  }
  for (const [name, bucket] of [["LIBERTY_PUBLIC_BUCKET", publicBucket], ["LIBERTY_PRIVATE_BUCKET", privateBucket]]) {
    if (!/^[a-z0-9][a-z0-9-_]*$/i.test(bucket)) {
      problems.push(name + " no tiene un nombre de bucket válido.");
    }
  }
  if (read("RESEND_API_KEY") && read("RESEND_API_KEY") === read("RESEND_RECEIVING_API_KEY")) {
    warnings.push("RESEND_API_KEY y RESEND_RECEIVING_API_KEY coinciden; usa claves separadas de envío y lectura.");
  }

  // reCAPTCHA Enterprise: las tres piezas deben estar presentes y el
  // proyecto debe tener el formato que acepta lib/recaptcha.ts.
  if (read("RECAPTCHA_PROJECT_ID") && !/^[a-z0-9-]+$/.test(read("RECAPTCHA_PROJECT_ID"))) {
    problems.push("RECAPTCHA_PROJECT_ID no tiene el formato de identificador de proyecto de Google Cloud.");
  }
  for (const name of ["RECAPTCHA_SITE_KEY", "RECAPTCHA_API_KEY"]) {
    if (read(name) && /^(test|example|changeme|placeholder)/i.test(read(name))) {
      problems.push(name + " parece un valor de ejemplo, no una clave real.");
    }
  }

  // Datos legales complementarios: solo se muestran si existen
  // (lib/legal.ts); avisar para revisar si corresponden, sin afirmar
  // que sean obligatorios en todos los casos.
  if (read("LEGAL_OWNER")) {
    if (read("LEGAL_OWNER").includes("@")) {
      problems.push("LEGAL_OWNER debe ser el nombre público del titular, no un correo ni una credencial.");
    }
    const absent = ["LEGAL_ADDRESS", "LEGAL_TAX_ID", "LEGAL_REGISTRY"].filter(name => !read(name));
    if (absent.length) {
      warnings.push("Revisa si corresponden en el aviso legal: " + absent.join(", ") + " (se muestran solo si están definidos).");
    }
  }

  // Instagram (lib/instagram-connection.ts y lib/instagram-publish.ts):
  // la app de Meta se configura con el par ID/secreto; el token guardado
  // tras la autorización es el camino normal y INSTAGRAM_ACCESS_TOKEN
  // solo es compatibilidad opcional. Publicar está activo por defecto
  // (destino Stories) salvo INSTAGRAM_PUBLISH_ENABLED=false o modo feed.
  const appId = read("INSTAGRAM_APP_ID");
  const appSecret = read("INSTAGRAM_APP_SECRET");
  if (Boolean(appId) !== Boolean(appSecret)) {
    problems.push("INSTAGRAM_APP_ID e INSTAGRAM_APP_SECRET deben configurarse juntos.");
  }
  if (appId && !/^\d+$/.test(appId)) {
    problems.push("INSTAGRAM_APP_ID debe ser el identificador numérico de la app de Meta.");
  }
  if (appSecret && appSecret.length < 16) {
    problems.push("INSTAGRAM_APP_SECRET parece incompleto.");
  }
  if (!appId && !read("INSTAGRAM_ACCESS_TOKEN")) {
    if (!ci) warnings.push("Instagram no podrá conectarse hasta configurar la app de Meta (INSTAGRAM_APP_ID e INSTAGRAM_APP_SECRET).");
  } else if (!appId && read("INSTAGRAM_ACCESS_TOKEN")) {
    warnings.push("Solo hay INSTAGRAM_ACCESS_TOKEN (compatibilidad): sin la app de Meta el token no se renueva solo.");
  }
  const publishEnabled = read("INSTAGRAM_PUBLISH_ENABLED");
  if (publishEnabled && !["true", "false"].includes(publishEnabled)) {
    problems.push("INSTAGRAM_PUBLISH_ENABLED solo admite true o false; sin definir, publicar está activo.");
  } else if (publishEnabled === "false") {
    warnings.push("La publicación automática en Instagram está desactivada (INSTAGRAM_PUBLISH_ENABLED=false).");
  }
  const publishMode = read("INSTAGRAM_PUBLISH_MODE");
  if (publishMode && !["stories", "feed"].includes(publishMode)) {
    problems.push("INSTAGRAM_PUBLISH_MODE solo admite stories o feed; otro valor desactiva la publicación.");
  } else if (publishMode === "feed") {
    warnings.push("El destino de Instagram es el feed (INSTAGRAM_PUBLISH_MODE=feed), no Stories.");
  } else if (publishEnabled !== "false") {
    notes.push("Destino de Instagram por defecto: Stories (salvo INSTAGRAM_PUBLISH_ENABLED=false o INSTAGRAM_PUBLISH_MODE=feed).");
  }
  const importEnabled = read("INSTAGRAM_IMPORT_ENABLED");
  if (importEnabled && !["true", "false"].includes(importEnabled)) {
    problems.push("INSTAGRAM_IMPORT_ENABLED solo admite true o false; sin definir, la revisión está activa.");
  } else if (importEnabled === "false") {
    warnings.push("La revisión de Instagram al iniciar sesión está desactivada.");
  }

  if (read("LIBERTY_DATA_DIR") || read("LIBERTY_TEST_RUN") || read("ADMIN_LOCAL_DEMO") === "true") {
    problems.push("Retira la configuración local o de pruebas del entorno de producción.");
  }
  if (!ci && read("VERCEL") === "1" && read("VERCEL_ENV") && read("VERCEL_ENV") !== "production") {
    problems.push("VERCEL_ENV no es production: esta comprobación es para el entorno de producción.");
  }

  if (ci) {
    // Invariantes estáticos, sin secretos: versiones fijadas y Dependabot.
    try {
      const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
      if (!/^pnpm@12\.18\./.test(pkg.packageManager ?? "")) {
        problems.push("package.json debe fijar packageManager pnpm@12.18.x, como la CI.");
      }
      if (!String(pkg.engines?.node ?? "").includes("24")) {
        problems.push("package.json debe declarar engines.node 24, como la CI.");
      }
    } catch {
      problems.push("No se pudo leer package.json para comprobar Node y pnpm.");
    }
    try {
      const dependabot = readFileSync(new URL("../.github/dependabot.yml", import.meta.url), "utf8");
      for (const ecosystem of ["npm", "github-actions"]) {
        if (!dependabot.includes("package-ecosystem: " + ecosystem)) {
          problems.push(".github/dependabot.yml debe cubrir el ecosistema " + ecosystem + ".");
        }
      }
    } catch {
      problems.push("Falta .github/dependabot.yml.");
    }
  }

  if (ci && missingNames.length) {
    notes.push("Sin secretos en CI: no se exigen " + missingNames.join(", ") + ".");
  }
  for (const message of notes) console.log("Nota · " + message);
  for (const message of warnings) console.warn("Revisar · " + message);
  for (const message of problems) console.error("Error · " + message);
  if (problems.length) process.exitCode = 1;
  else if (ci) console.log("CI: invariantes correctos; las variables de producción no se exigen sin secretos.");
  else console.log("Configuración básica presente. Falta validar los servicios externos y los datos legales.");
}
