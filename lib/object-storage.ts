// Object storage on Supabase Storage (free tier), replacing Vercel Blob.
//
// Two buckets in a dedicated Supabase project:
//   - public  (default "liberty-public"): story records, photos, hero and
//     the temporary Instagram upload copies. Anyone can read an object by
//     URL, but listing/writing needs the secret key, which only ever lives
//     in server environment variables.
//   - private (default "liberty-private"): contact messages, attachments,
//     Instagram token/dirty/sent records. No public URL works for these.
//
// The secret key (sb_secret_... or a legacy service_role JWT) bypasses RLS,
// so it must never reach the browser, logs or the repository. New-style
// secret keys are not JWTs and are sent only as `apikey`; legacy JWTs are
// sent as both `apikey` and `Authorization: Bearer`, as Supabase expects.

export type BucketKind = "public" | "private";

type Config = { url: string; key: string; publicBucket: string; privateBucket: string };

function config(): Config | null {
  const url = process.env.LIBERTY_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.LIBERTY_SUPABASE_SECRET_KEY?.trim();
  const publicBucket = process.env.LIBERTY_PUBLIC_BUCKET?.trim() || "liberty-public";
  const privateBucket = process.env.LIBERTY_PRIVATE_BUCKET?.trim() || "liberty-private";
  if (!url || !key || publicBucket === privateBucket) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
      parsed.pathname !== "/" && parsed.pathname !== "") return null;
  if (!/^[a-z0-9][a-z0-9-_]*$/i.test(publicBucket) ||
      !/^[a-z0-9][a-z0-9-_]*$/i.test(privateBucket)) return null;
  return { url, key, publicBucket, privateBucket };
}

export function storageConfigured(): boolean {
  return config() !== null;
}

function requireConfig(): Config {
  const found = config();
  if (!found) throw new Error("Falta configurar el almacenamiento");
  return found;
}

function bucketName(cfg: Config, kind: BucketKind) {
  return kind === "public" ? cfg.publicBucket : cfg.privateBucket;
}

function headers(cfg: Config, extra: Record<string, string> = {}) {
  return {
    apikey: cfg.key,
    ...(cfg.key.startsWith("sb_secret_") ? {} : { Authorization: "Bearer " + cfg.key }),
    ...extra,
  };
}

// Keys are app-generated (slugs, UUIDs, fixed folder names); reject anything
// that could escape the bucket prefix or smuggle a query string.
function checkKey(key: string) {
  if (!key || key.startsWith("/") || key.includes("..") || /[?#\\]/.test(key) ||
      key.split("/").some(part => !part)) {
    throw new Error("Clave de almacenamiento no válida");
  }
  return key.split("/").map(encodeURIComponent).join("/");
}

async function request(cfg: Config, path: string, init: RequestInit = {}) {
  const response = await fetch(cfg.url + path, {
    ...init,
    redirect: "error",
    signal: init.signal ?? AbortSignal.timeout(20_000),
    headers: headers(cfg, init.headers as Record<string, string> | undefined),
  });
  return response;
}

export class StorageConflictError extends Error {
  constructor() { super("El objeto ya existe"); this.name = "StorageConflictError"; }
}

export function publicObjectUrl(key: string): string {
  const cfg = requireConfig();
  return `${cfg.url}/storage/v1/object/public/${cfg.publicBucket}/${checkKey(key)}`;
}

/** True for photo URLs this app stored itself (Supabase or legacy Blob). */
export function isOwnPublicUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (/^[a-z\d-]+(?:\.public\.blob)?\.vercel-storage\.com$/.test(parsed.hostname)) return true;
    return /^[a-z\d-]+\.supabase\.co$/.test(parsed.hostname) &&
      parsed.pathname.startsWith("/storage/v1/object/public/");
  } catch {
    return false;
  }
}

/**
 * Same object, new home: a legacy Vercel Blob public URL becomes the
 * Supabase public URL for the identical bucket key once storage is
 * configured. This lets the repository catalogue and already-stored story
 * and hero records keep their old URLs while the bytes live in Supabase.
 * Foreign URLs and the unconfigured (local) case pass through unchanged.
 */
export function rewriteLegacyPublicUrl(url: string): string {
  if (!storageConfigured()) return url;
  try {
    const parsed = new URL(url);
    if (!/^[a-z\d-]+(?:\.public\.blob)?\.vercel-storage\.com$/.test(parsed.hostname)) return url;
    const key = decodeURIComponent(parsed.pathname.slice(1));
    return key ? publicObjectUrl(key) : url;
  } catch {
    return url;
  }
}

/** Bucket key behind one of our public URLs, or null for foreign URLs. */
export function publicKeyFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (/^[a-z\d-]+(?:\.public\.blob)?\.vercel-storage\.com$/.test(parsed.hostname)) {
      return decodeURIComponent(parsed.pathname.slice(1)) || null;
    }
    const match = parsed.pathname.match(/^\/storage\/v1\/object\/public\/[^/]+\/(.+)$/);
    if (/^[a-z\d-]+\.supabase\.co$/.test(parsed.hostname) && match) {
      return decodeURIComponent(match[1]);
    }
    return null;
  } catch {
    return null;
  }
}

export async function putObject(
  kind: BucketKind, key: string, data: Buffer | string, contentType: string,
  options: { upsert?: boolean; cacheControl?: string; signal?: AbortSignal } = {},
): Promise<{ url: string }> {
  const cfg = requireConfig();
  const bucket = bucketName(cfg, kind);
  const response = await request(cfg, `/storage/v1/object/${bucket}/${checkKey(key)}`, {
    method: "POST",
    signal: options.signal,
    headers: {
      "Content-Type": contentType,
      "x-upsert": options.upsert ? "true" : "false",
      // JSON records (stories, hero) must never sit in the CDN: Supabase
      // defaults to an hour, which would serve a stale catalogue after a
      // save. Photos pass their own immutable cacheControl explicitly.
      "cache-control": options.cacheControl ??
        (contentType === "application/json" ? "0" : "3600"),
    },
    body: typeof data === "string" ? data : new Uint8Array(data),
  });
  if (response.status === 409 || response.status === 400 && !options.upsert) {
    // Supabase answers 400 "Duplicate" / 409 for an existing object when
    // x-upsert is false; surface it as a conflict so create-only callers
    // (revisions, tombstones, approvals) can treat it as "already there".
    const text = await response.text().catch(() => "");
    if (/duplicate|already exists/i.test(text)) throw new StorageConflictError();
    throw new Error("No se pudo guardar en el almacenamiento");
  }
  if (!response.ok) throw new Error("No se pudo guardar en el almacenamiento");
  return { url: kind === "public" ? publicObjectUrl(key) : key };
}

export type StoredObject = { pathname: string; url: string };

/**
 * Lists the objects directly inside one folder (all app folders are flat:
 * stories/, photos/, site/, messages/, replies/<id>/, ...). Pagination is
 * offset-based in Supabase; folders come back with a null id and are skipped.
 */
export async function listObjects(kind: BucketKind, folder: string): Promise<StoredObject[]> {
  const cfg = requireConfig();
  const bucket = bucketName(cfg, kind);
  const prefix = folder.replace(/\/+$/, "");
  const found: StoredObject[] = [];
  for (let offset = 0; ; offset += 1000) {
    const response = await request(cfg, `/storage/v1/object/list/${bucket}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prefix, limit: 1000, offset,
        sortBy: { column: "name", order: "asc" },
      }),
    });
    if (!response.ok) throw new Error("No se pudo listar el almacenamiento");
    const page = await response.json() as { name: string; id: string | null }[];
    for (const item of page) {
      if (!item.id || !item.name) continue;
      const pathname = prefix ? prefix + "/" + item.name : item.name;
      found.push({
        pathname,
        url: kind === "public" ? publicObjectUrl(pathname) : pathname,
      });
    }
    if (page.length < 1000) return found;
  }
}

export async function getObject(
  kind: BucketKind, key: string,
): Promise<{ data: Buffer; etag: string | null } | null> {
  const cfg = requireConfig();
  const bucket = bucketName(cfg, kind);
  const response = await request(cfg, `/storage/v1/object/${bucket}/${checkKey(key)}`);
  if (response.status === 404 || response.status === 400) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  if (!response.ok) throw new Error("Archivo no disponible");
  return {
    data: Buffer.from(await response.arrayBuffer()),
    etag: response.headers.get("etag"),
  };
}

export async function objectExists(kind: BucketKind, key: string): Promise<boolean> {
  const folder = key.split("/").slice(0, -1).join("/");
  const name = key.split("/").at(-1);
  const found = await listObjects(kind, folder);
  return found.some(item => item.pathname.split("/").at(-1) === name);
}

export async function deleteObjects(kind: BucketKind, keys: string[]): Promise<void> {
  if (!keys.length) return;
  const cfg = requireConfig();
  const bucket = bucketName(cfg, kind);
  for (const key of keys) checkKey(key);
  const response = await request(cfg, `/storage/v1/object/${bucket}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: keys }),
  });
  if (!response.ok) throw new Error("No se pudo borrar del almacenamiento");
}

// --- Auth records (compare-and-swap) -------------------------------------
// Activation codes, the member password record and upload approvals need
// atomic compare-and-swap so a code cannot be consumed twice by concurrent
// requests. Object storage has no conditional write, so these live in a
// Postgres table (see docs/supabase-liberty.sql) reached through PostgREST
// with the same secret key: an update filtered by the version read only
// lands for the first writer.

export type AuthRow = { key: string; version: string; data: string };

async function rest(cfg: Config, path: string, init: RequestInit = {}) {
  return request(cfg, "/rest/v1/" + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers as object) },
  });
}

export async function readAuthRow(key: string): Promise<AuthRow | null> {
  const cfg = requireConfig();
  const response = await rest(cfg,
    `liberty_auth_records?key=eq.${encodeURIComponent(key)}&select=key,version,data`);
  if (!response.ok) throw new Error("Credencial no disponible");
  const rows = await response.json() as AuthRow[];
  return rows[0] ?? null;
}

export async function writeAuthRow(
  snapshot: { key: string; version: string | null }, data: string,
): Promise<void> {
  const cfg = requireConfig();
  const version = crypto.randomUUID();
  if (snapshot.version === null) {
    const response = await rest(cfg, "liberty_auth_records", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ key: snapshot.key, version, data }),
    });
    if (response.status === 409) throw new Error("El registro ha cambiado");
    if (!response.ok) throw new Error("No se pudo guardar la credencial");
    return;
  }
  const response = await rest(cfg,
    `liberty_auth_records?key=eq.${encodeURIComponent(snapshot.key)}` +
    `&version=eq.${encodeURIComponent(snapshot.version)}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ version, data, updated_at: new Date().toISOString() }),
    });
  if (!response.ok) throw new Error("No se pudo guardar la credencial");
  const rows = await response.json() as AuthRow[];
  if (!rows.length) throw new Error("El registro ha cambiado");
}
