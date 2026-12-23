// Operates on injected variables only. Never print values or contact live services.
const read = name => process.env[name]?.trim();
const problems = [];
const warnings = [];
for (const name of [
  "ADMIN_SESSION_SECRET", "ADMIN_MAIL_FROM", "ADMIN_RECOVERY_EMAIL", "ADMIN_SITE_URL",
  "INBOX_READ_WRITE_TOKEN", "BLOB_READ_WRITE_TOKEN", "RESEND_API_KEY", "RESEND_RECEIVING_API_KEY",
  "RECAPTCHA_SITE_KEY", "RECAPTCHA_PROJECT_ID", "RECAPTCHA_API_KEY",
]) {
  if (!read(name)) problems.push("Falta " + name);
}
if (read("ADMIN_SESSION_SECRET") && Buffer.byteLength(read("ADMIN_SESSION_SECRET")) < 32) {
  problems.push("ADMIN_SESSION_SECRET debe tener al menos 32 bytes.");
}
if (read("ADMIN_SITE_URL") && read("ADMIN_SITE_URL").replace(/\/$/, "") !== "https://www.libertyenruta.com") {
  problems.push("ADMIN_SITE_URL no coincide con el dominio canónico HTTPS.");
}
if (read("ADMIN_RECOVERY_EMAIL") && read("ADMIN_RECOVERY_EMAIL") !== "admin@libertyenruta.com") {
  problems.push("ADMIN_RECOVERY_EMAIL no coincide con la cuenta de la membresía.");
}
if (read("INBOX_READ_WRITE_TOKEN") && read("INBOX_READ_WRITE_TOKEN") === read("BLOB_READ_WRITE_TOKEN")) {
  problems.push("Los almacenes público y privado deben ser distintos.");
}
if (read("LIBERTY_DATA_DIR") || read("LIBERTY_TEST_RUN") || read("ADMIN_LOCAL_DEMO") === "true") {
  problems.push("Retira la configuración local o de pruebas del entorno de producción.");
}
if (!read("ADMIN_ACTIVATION_EMAIL")) warnings.push("Hace falta ADMIN_ACTIVATION_EMAIL si todavía no se activó la cuenta.");
if (!read("LEGAL_OWNER")) warnings.push("Pendiente el nombre público del titular en LEGAL_OWNER.");
if (Boolean(read("INSTAGRAM_APP_ID")) !== Boolean(read("INSTAGRAM_APP_SECRET"))) {
  problems.push("INSTAGRAM_APP_ID e INSTAGRAM_APP_SECRET deben configurarse juntos.");
}
if (!read("INSTAGRAM_APP_ID") && !read("INSTAGRAM_ACCESS_TOKEN")) {
  warnings.push("Instagram no podrá conectarse hasta configurar la app de Meta.");
}
if (read("INSTAGRAM_PUBLISH_ENABLED") === "false") {
  warnings.push("La publicación automática en Instagram está desactivada.");
} else if (read("INSTAGRAM_PUBLISH_MODE") && read("INSTAGRAM_PUBLISH_MODE") !== "stories") {
  warnings.push("El destino de Instagram no está configurado como Stories.");
}
if (read("INSTAGRAM_IMPORT_ENABLED") === "false") {
  warnings.push("La revisión de Instagram al iniciar sesión está desactivada.");
}
for (const message of warnings) console.warn("Revisar · " + message);
for (const message of problems) console.error("Error · " + message);
if (problems.length) process.exitCode = 1;
else console.log("Configuración básica presente. Falta validar los servicios externos y los datos legales.");
