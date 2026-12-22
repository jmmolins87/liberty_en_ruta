import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, unlinkSync } from "node:fs";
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

const hostname = "localhost";
const port = 3199;
const app = next({ dev: false, hostname, port });
await app.prepare();
const handle = app.getRequestHandler();
createServer({ key, cert }, (request, response) => {
  request.headers["x-forwarded-proto"] = "https";
  return handle(request, response);
}).listen(port, hostname);
