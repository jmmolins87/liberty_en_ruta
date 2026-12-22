import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:https";
import { getCACertificates, setDefaultCACertificates } from "node:tls";
import path from "node:path";
import next from "next";

// The production member cookie requires HTTPS even when testing WebKit locally.
const directory = process.env.LIBERTY_DATA_DIR;
if (!directory || path.dirname(directory) !== path.resolve(".data") ||
    !path.basename(directory).startsWith("e2e-") || process.env.BLOB_READ_WRITE_TOKEN ||
    process.env.INBOX_READ_WRITE_TOKEN) throw new Error("Se requiere almacenamiento de pruebas local.");
mkdirSync(directory, { recursive: true, mode: 0o700 });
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
  if (url.pathname !== "/emails" || mail.to?.[0] !== "owner@example.test") return new Response(null, { status: 400 });
  const link = mail.text.split("\n\n").find(line => line.startsWith("https://localhost:3199/admin/restablecer#"));
  if (!link) return new Response(null, { status: 400 });
  writeFileSync(path.join(directory, "recovery-mail.txt"), link, { mode: 0o600 });
  return Response.json({ id: "local" });
};

const hostname = "localhost";
const port = 3199;
const app = next({ dev: false, hostname, port });
await app.prepare();
const handle = app.getRequestHandler();
createServer({ key, cert }, (request, response) => {
  request.headers["x-forwarded-proto"] = "https";
  return handle(request, response);
}).listen(port, hostname);
