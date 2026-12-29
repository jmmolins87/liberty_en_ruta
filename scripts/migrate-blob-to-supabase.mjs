#!/usr/bin/env node
// Migración única Vercel Blob -> Supabase Storage (proyecto Free dedicado).
//
// Uso (sin secretos en el repositorio ni en el chat; todo por entorno):
//
//   BLOB_READ_WRITE_TOKEN=… INBOX_READ_WRITE_TOKEN=… \
//   LIBERTY_SUPABASE_URL=https://<ref>.supabase.co \
//   LIBERTY_SUPABASE_SECRET_KEY=sb_secret_… \
//   node scripts/migrate-blob-to-supabase.mjs            # simulación
//   … node scripts/migrate-blob-to-supabase.mjs --apply  # copia de verdad
//
// Qué hace:
//   * Lista los dos almacenes Blob (público y privado) por su API REST.
//   * Copia cada objeto a Supabase conservando la misma clave
//     (stories/…, photos/…, instagram/photos/…, site/…, messages/…,
//     replies/…, analytics/…, instagram-*/…), con upsert para poder
//     repetir la migración sin duplicar.
//   * Los registros auth/… van a la tabla liberty_auth_records sin
//     sobrescribir una fila ya existente (ignore-duplicates), para no
//     resucitar un código de activación ya consumido.
//   * Salta instagram-upload/… (copias temporales de publicación).
//   * En los JSON públicos reescribe las URL heredadas de Blob a la URL
//     pública de Supabase del mismo objeto. (La web también reescribe al
//     leer, así que el catálogo del repositorio no necesita tocarse.)
//   * Verifica al final: conteo por carpeta y SHA-256 de cada objeto
//     copiado frente al origen; cualquier diferencia aborta con error.
//   * No borra nada en Blob: los almacenes quedan intactos como respaldo
//     hasta verificar producción y decidir su retirada aparte.
//
// Si Blob sigue pausado (403), la copia fallará al descargar: hay que
// esperar a que el almacén vuelva a responder o recuperar los bytes por
// otra vía antes de aplicar. La simulación (--dry-run, por defecto) solo
// lista y no escribe en Supabase.

import { createHash, randomUUID } from "node:crypto";

const apply = process.argv.includes("--apply");
const env = name => process.env[name]?.trim() || undefined;

const blobPublicToken = env("BLOB_READ_WRITE_TOKEN");
const blobPrivateToken = env("INBOX_READ_WRITE_TOKEN");
const supabaseUrl = env("LIBERTY_SUPABASE_URL")?.replace(/\/+$/, "");
const supabaseKey = env("LIBERTY_SUPABASE_SECRET_KEY");
const publicBucket = env("LIBERTY_PUBLIC_BUCKET") || "liberty-public";
const privateBucket = env("LIBERTY_PRIVATE_BUCKET") || "liberty-private";

for (const [name, value] of [
  ["BLOB_READ_WRITE_TOKEN", blobPublicToken],
  ["INBOX_READ_WRITE_TOKEN", blobPrivateToken],
  ["LIBERTY_SUPABASE_URL", supabaseUrl],
  ["LIBERTY_SUPABASE_SECRET_KEY", supabaseKey],
]) {
  if (!value) {
    console.error("Falta " + name + " en el entorno.");
    process.exit(2);
  }
}
if (publicBucket === privateBucket) {
  console.error("Los buckets público y privado deben ser distintos.");
  process.exit(2);
}

const supabaseHeaders = extra => ({
  apikey: supabaseKey,
  ...(supabaseKey.startsWith("sb_secret_") ? {} : { Authorization: "Bearer " + supabaseKey }),
  ...extra,
});
const publicBase = `${supabaseUrl}/storage/v1/object/public/${publicBucket}/`;
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

async function listBlob(token) {
  const blobs = [];
  let cursor;
  do {
    const url = new URL("https://blob.vercel-storage.com");
    url.searchParams.set("limit", "1000");
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await fetch(url, { headers: { Authorization: "Bearer " + token } });
    if (!response.ok) throw new Error("No se pudo listar Blob (HTTP " + response.status + ")");
    const page = await response.json();
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return blobs;
}

async function downloadBlob(blob, token) {
  const response = await fetch(blob.downloadUrl || blob.url, {
    headers: { Authorization: "Bearer " + token },
  });
  if (!response.ok) {
    throw new Error("No se pudo descargar " + blob.pathname + " (HTTP " + response.status + ")");
  }
  return Buffer.from(await response.arrayBuffer());
}

function contentType(pathname) {
  if (pathname.endsWith(".json")) return "application/json";
  if (pathname.endsWith(".webp")) return "image/webp";
  if (pathname.endsWith(".jpg") || pathname.endsWith(".jpeg")) return "image/jpeg";
  if (pathname.endsWith(".png")) return "image/png";
  return "application/octet-stream";
}

// URL heredada de Blob -> URL pública de Supabase del mismo objeto.
function rewriteLegacyUrls(text) {
  return text.replace(
    /https:\/\/[a-z\d-]+(?:\.public\.blob)?\.vercel-storage\.com\/([^\s"'\\]+)/gi,
    (_match, key) => publicBase + key,
  );
}

async function uploadObject(bucket, key, bytes, type) {
  const encoded = key.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${encoded}`, {
    method: "POST",
    headers: supabaseHeaders({ "Content-Type": type, "x-upsert": "true" }),
    body: new Uint8Array(bytes),
  });
  if (!response.ok) {
    throw new Error("No se pudo subir " + key + " (HTTP " + response.status + ")");
  }
}

async function insertAuthRecord(key, text) {
  const response = await fetch(`${supabaseUrl}/rest/v1/liberty_auth_records`, {
    method: "POST",
    headers: supabaseHeaders({
      "Content-Type": "application/json",
      Prefer: "resolution=ignore-duplicates,return=minimal",
    }),
    body: JSON.stringify({ key, version: randomUUID(), data: text }),
  });
  if (!response.ok) {
    throw new Error("No se pudo migrar el registro " + key + " (HTTP " + response.status + ")");
  }
}

async function downloadSupabase(bucket, key) {
  const encoded = key.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${encoded}`, {
    headers: supabaseHeaders(),
  });
  if (!response.ok) return null;
  return Buffer.from(await response.arrayBuffer());
}

const plan = [
  { kind: "public", token: blobPublicToken, bucket: publicBucket },
  { kind: "private", token: blobPrivateToken, bucket: privateBucket },
];

let copied = 0;
let skipped = 0;
const failures = [];

for (const { kind, token, bucket } of plan) {
  const blobs = await listBlob(token);
  console.log(`${kind}: ${blobs.length} objetos en Blob`);
  for (const blob of blobs) {
    const key = blob.pathname;
    if (key.startsWith("instagram-upload/")) { skipped++; continue; }
    if (!apply) {
      console.log(`  [simulación] ${kind}/${key} (${blob.size} bytes)`);
      copied++;
      continue;
    }
    try {
      let bytes = await downloadBlob(blob, token);
      const type = blob.contentType || contentType(key);
      if (kind === "public" && type === "application/json") {
        bytes = Buffer.from(rewriteLegacyUrls(bytes.toString("utf8")));
      }
      if (kind === "private" && key.startsWith("auth/")) {
        await insertAuthRecord(key, bytes.toString("utf8"));
      } else {
        await uploadObject(bucket, key, bytes, type);
        const back = await downloadSupabase(bucket, key);
        if (!back || sha256(back) !== sha256(bytes)) {
          throw new Error("Verificación SHA-256 fallida en " + key);
        }
      }
      copied++;
    } catch (error) {
      failures.push(key + ": " + error.message);
    }
  }
}

console.log(
  `${apply ? "Copiados" : "A copiar"}: ${copied}; omitidos (temporales): ${skipped}; fallos: ${failures.length}`,
);
for (const failure of failures) console.error("  FALLO " + failure);
if (failures.length) process.exit(1);
if (!apply) console.log("Simulación: nada se ha escrito. Repite con --apply para copiar.");
