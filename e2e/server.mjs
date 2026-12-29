import { createHash, randomBytes, randomUUID, scryptSync } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:https";
import { getCACertificates, setDefaultCACertificates } from "node:tls";
import path from "node:path";
import next from "next";

// The production member cookie requires HTTPS even when testing WebKit locally.
const directory = process.env.LIBERTY_DATA_DIR;
if (!directory || path.dirname(directory) !== path.resolve(".data") ||
    !path.basename(directory).startsWith("e2e-") || process.env.LIBERTY_SUPABASE_URL ||
    process.env.LIBERTY_SUPABASE_SECRET_KEY) throw new Error("Se requiere almacenamiento de pruebas local.");
mkdirSync(directory, { recursive: true, mode: 0o700 });
const activation = process.argv.includes("--activation");
if (!activation) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(process.env.LIBERTY_TEST_RUN, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }).toString("hex");
  const account = "member-" + createHash("sha256").update("admin@libertyenruta.com").digest("hex") + ".json";
  mkdirSync(path.join(directory, "auth"), { recursive: true, mode: 0o700 });
  writeFileSync(path.join(directory, "auth", account), JSON.stringify({ salt, hash }), { mode: 0o600, flag: "wx" });
}
const file = path.join(directory, "localhost.pem");
const cert = execFileSync("openssl", [
  "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
  "-subj", "/CN=localhost", "-keyout", file,
], { stdio: ["ignore", "pipe", "ignore"] });
const key = readFileSync(file);
unlinkSync(file);
setDefaultCACertificates([...getCACertificates(), cert.toString()]);

// Capture transactional mail at the network boundary, only in this isolated test server.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "api.resend.com") return originalFetch(input, init);
  const mail = await new Request(input, init).json();
  if (url.pathname === "/emails" && mail.to?.[0] === "lucia@example.org" &&
      mail.from === "Liberty en ruta <hola@libertyenruta.com>" && mail.reply_to === "hola@libertyenruta.com") {
    return Response.json({ id: randomUUID() });
  }
  if (url.pathname === "/emails" && mail.to?.[0] === "gift@example.test") {
    const code = /^Tu código de activación es (\d{6})\./.exec(mail.text)?.[1];
    if (!code) return new Response(null, { status: 400 });
    writeFileSync(path.join(directory, "activation-code.txt"), code, { mode: 0o600 });
    return Response.json({ id: "local" });
  }
  if (url.pathname !== "/emails") return new Response(null, { status: 400 });
  const code = /^Código para aprobar la subida: (\d{6})\b/.exec(mail.text)?.[1];
  if (code) {
    // Upload-approval codes go only to the shared hola@ mailbox.
    if (mail.to?.length !== 1 || mail.to[0] !== "hola@libertyenruta.com") {
      return new Response(null, { status: 400 });
    }
    writeFileSync(path.join(directory, "upload-code.txt"), code, { mode: 0o600 });
    return Response.json({ id: "local" });
  }
  if (mail.to?.[0] !== "admin@libertyenruta.com") return new Response(null, { status: 400 });
  const link = mail.text.split("\n\n").find(line => line.startsWith("https://localhost:3299/admin/restablecer#"));
  if (!link) return new Response(null, { status: 400 });
  writeFileSync(path.join(directory, "recovery-mail.txt"), link, { mode: 0o600 });
  return Response.json({ id: "local" });
};

const hostname = "localhost";
const port = activation ? 3300 : 3299;
if (activation) process.env.ADMIN_SITE_URL = "https://localhost:" + port;
const app = next({ dev: false, hostname, port });
await app.prepare();
const handle = app.getRequestHandler();
createServer({ key, cert }, (request, response) => {
  request.headers["x-forwarded-proto"] = "https";
  return handle(request, response);
}).listen(port, hostname, () => {
  if (activation) process.send?.("ready");
});
