import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { deletePrivate, privateFile, privateRecords, savePrivate } from "@/lib/storage";

export const instagramScopes = ["instagram_business_basic", "instagram_business_content_publish"] as const;
const folder = "instagram-connection";
const recordSchema = z.object({
  version: z.literal(1),
  username: z.literal("liberty_en_ruta"),
  userId: z.string().regex(/^\d+$/),
  issuedAt: z.number().int().positive(),
  expiresAt: z.number().int().positive(),
  iv: z.string().min(1),
  tag: z.string().min(1),
  data: z.string().min(1),
});
type StoredToken = z.infer<typeof recordSchema> & { token: string };

const shortTokenSchema = z.object({
  access_token: z.string().min(1),
  user_id: z.union([z.string(), z.number()]).optional(),
  permissions: z.union([z.array(z.string()), z.string()]).optional(),
});
const longTokenSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().optional(),
  expires_in: z.number().positive(),
});
const profileSchema = z.object({
  user_id: z.union([z.string(), z.number()]),
  username: z.string(),
});

export function instagramProductionConfigured() {
  return process.env.NODE_ENV === "production" && process.env.VERCEL === "1" &&
    process.env.VERCEL_ENV === "production" && !process.env.LIBERTY_DATA_DIR &&
    Boolean(process.env.BLOB_READ_WRITE_TOKEN && process.env.INBOX_READ_WRITE_TOKEN &&
      process.env.INBOX_READ_WRITE_TOKEN !== process.env.BLOB_READ_WRITE_TOKEN);
}

function envCredentials() {
  const id = process.env.INSTAGRAM_APP_ID?.trim();
  const secret = process.env.INSTAGRAM_APP_SECRET?.trim();
  return id && secret ? { id, secret } : null;
}

const appFolder = "instagram-app-credentials";
const appRecordSchema = z.object({
  version: z.literal(1),
  savedAt: z.number().int().positive(),
  iv: z.string().min(1),
  tag: z.string().min(1),
  data: z.string().min(1),
});

function appEncryptionKey() {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error("Falta el secreto de sesión.");
  return createHash("sha256").update(secret + ":instagram-app:v1").digest();
}

/**
 * App credentials saved from the setup assistant dialog live encrypted in
 * the private Blob store, exactly like the OAuth token: the dialog posts
 * them once over the member session, they are never returned to the
 * browser, never logged and never travel through chat or email. Vercel
 * environment variables, when present, still take precedence.
 */
export async function saveInstagramAppCredentials(id: string, secret: string) {
  if (!/^\d{5,32}$/.test(id) || secret.length < 16 || secret.length > 256 || /\s/.test(secret)) {
    throw new Error("Revisa el Instagram App ID y el App Secret.");
  }
  if (!instagramProductionConfigured()) throw new Error("La configuración solo está disponible en producción.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", appEncryptionKey(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify({ id, secret }), "utf8"), cipher.final()]);
  const savedAt = Date.now();
  const key = `${appFolder}/${String(savedAt).padStart(13, "0")}-${randomUUID()}.json`;
  await savePrivate(key, JSON.stringify({
    version: 1, savedAt,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    data: data.toString("base64url"),
  }), "application/json");
  try {
    const records = await privateRecords(appFolder);
    await Promise.allSettled(records.slice(2).map(old => deletePrivate(old)));
  } catch {
    console.warn("No se pudieron retirar credenciales antiguas de la app de Instagram.");
  }
}

async function storedCredentials() {
  if (!instagramProductionConfigured()) return null;
  const [latest] = await privateRecords(appFolder).catch(() => []);
  if (!latest) return null;
  try {
    const record = appRecordSchema.parse(JSON.parse((await privateFile(latest)).toString("utf8")));
    const decipher = createDecipheriv("aes-256-gcm", appEncryptionKey(), Buffer.from(record.iv, "base64url"));
    decipher.setAuthTag(Buffer.from(record.tag, "base64url"));
    const parsed = z.object({ id: z.string().regex(/^\d{5,32}$/), secret: z.string().min(16) })
      .parse(JSON.parse(Buffer.concat([
        decipher.update(Buffer.from(record.data, "base64url")),
        decipher.final(),
      ]).toString("utf8")));
    return parsed;
  } catch {
    return null;
  }
}

async function appCredentials() {
  return envCredentials() ?? await storedCredentials();
}

export async function instagramCredentialsSource(): Promise<"env" | "stored" | null> {
  if (envCredentials()) return "env";
  return await storedCredentials() ? "stored" : null;
}

export async function instagramConnectConfigured() {
  return instagramProductionConfigured() && Boolean(await appCredentials()) &&
    Buffer.byteLength(process.env.ADMIN_SESSION_SECRET?.trim() ?? "") >= 32;
}

function encryptionKey() {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error("Falta el secreto de sesión.");
  return createHash("sha256").update(secret + ":instagram-token:v1").digest();
}

export async function saveInstagramToken(
  token: string,
  userId: string,
  expiresInSeconds: number,
  issuedAt = Date.now(),
) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const record = {
    version: 1,
    username: "liberty_en_ruta",
    userId,
    issuedAt,
    expiresAt: issuedAt + expiresInSeconds * 1000,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    data: data.toString("base64url"),
  } as const;
  const key = `${folder}/${String(issuedAt).padStart(13, "0")}-${randomUUID()}.json`;
  await savePrivate(key, JSON.stringify(record), "application/json");
  // Retention: every refresh used to leave another encrypted token behind.
  // Keep the two newest records (the current one and a fallback for a
  // concurrent refresh) and remove the rest best-effort; a cleanup failure
  // must not break the connection that was just saved.
  try {
    const records = await privateRecords(folder);
    await Promise.allSettled(records.slice(2).map(old => deletePrivate(old)));
  } catch {
    console.warn("No se pudieron retirar registros antiguos de conexión de Instagram.");
  }
}

async function storedToken(): Promise<StoredToken | null> {
  if (!instagramProductionConfigured()) return null;
  const [latest] = await privateRecords(folder).catch(() => []);
  if (!latest) return null;
  try {
    const record = recordSchema.parse(JSON.parse((await privateFile(latest)).toString("utf8")));
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(record.iv, "base64url"));
    decipher.setAuthTag(Buffer.from(record.tag, "base64url"));
    const token = Buffer.concat([
      decipher.update(Buffer.from(record.data, "base64url")),
      decipher.final(),
    ]).toString("utf8");
    return token ? { ...record, token } : null;
  } catch {
    return null;
  }
}

async function refresh(stored: StoredToken) {
  const url = new URL("https://graph.instagram.com/refresh_access_token");
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", stored.token);
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error("Instagram no renovó el token.");
  const renewed = longTokenSchema.parse(await response.json());
  await saveInstagramToken(renewed.access_token, stored.userId, renewed.expires_in);
  return renewed.access_token;
}

/**
 * The member authorizes Instagram once. The long-lived token is encrypted in
 * the private Blob store (never in the public store or browser) and refreshed
 * opportunistically after Meta's 24-hour minimum age, so sync keeps working
 * without manually copying a new token into Vercel every 60 days.
 */
export async function getInstagramAccessToken() {
  const stored = await storedToken().catch(() => null);
  if (stored && stored.expiresAt > Date.now()) {
    if (Date.now() - stored.issuedAt >= 24 * 60 * 60 * 1000) {
      return refresh(stored).catch(() => stored.token);
    }
    return stored.token;
  }
  return process.env.INSTAGRAM_ACCESS_TOKEN?.trim() || null;
}

export function instagramRedirectUri(request: Request) {
  const configured = process.env.ADMIN_SITE_URL?.trim();
  const base = configured && /^https:\/\//.test(configured) ? configured : request.url;
  return new URL("/api/admin/instagram/connect", base).toString();
}

function stateSignature(value: string) {
  return createHmac("sha256", encryptionKey()).update("instagram-oauth:" + value).digest("base64url");
}

export function createInstagramState(now = Date.now()) {
  const value = `${randomBytes(32).toString("base64url")}.${now + 10 * 60 * 1000}`;
  return `${value}.${stateSignature(value)}`;
}

export function validInstagramState(state: string | null, cookie: string | undefined, now = Date.now()) {
  if (!state || !cookie || state !== cookie) return false;
  const parts = state.split(".");
  if (parts.length !== 3) return false;
  const value = parts[0] + "." + parts[1];
  if (!/^\d+$/.test(parts[1]) || Number(parts[1]) <= now) return false;
  const expected = Buffer.from(stateSignature(value));
  const received = Buffer.from(parts[2]);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function instagramAuthorizationUrl(request: Request, state: string) {
  const credentials = await appCredentials();
  if (!credentials) throw new Error("Falta configurar la app de Instagram.");
  const url = new URL("https://www.instagram.com/oauth/authorize");
  url.searchParams.set("client_id", credentials.id);
  url.searchParams.set("redirect_uri", instagramRedirectUri(request));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", instagramScopes.join(","));
  url.searchParams.set("state", state);
  return url.toString();
}

async function metaJson(response: Response) {
  if (!response.ok) throw new Error("Instagram rechazó la autorización.");
  return response.json() as Promise<unknown>;
}

export async function exchangeInstagramCode(code: string, request: Request) {
  const credentials = await appCredentials();
  if (!credentials || !await instagramConnectConfigured()) throw new Error("Falta configurar la app de Instagram.");

  const short = shortTokenSchema.parse(await metaJson(await fetch("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: credentials.id,
      client_secret: credentials.secret,
      grant_type: "authorization_code",
      redirect_uri: instagramRedirectUri(request),
      code: code.replace(/#_$/, ""),
    }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  })));

  const permissions = Array.isArray(short.permissions)
    ? short.permissions
    : short.permissions?.split(",").map(value => value.trim()).filter(Boolean);
  if (!permissions || !instagramScopes.every(scope => permissions.includes(scope))) {
    throw new Error("Faltan permisos de Instagram.");
  }

  const longUrl = new URL("https://graph.instagram.com/access_token");
  longUrl.searchParams.set("grant_type", "ig_exchange_token");
  longUrl.searchParams.set("client_secret", credentials.secret);
  longUrl.searchParams.set("access_token", short.access_token);
  const long = longTokenSchema.parse(await metaJson(await fetch(longUrl, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  })));

  const profile = profileSchema.parse(await metaJson(await fetch(
    "https://graph.instagram.com/v26.0/me?fields=user_id,username",
    {
      headers: { Authorization: "Bearer " + long.access_token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    },
  )));
  if (profile.username.toLowerCase() !== "liberty_en_ruta") {
    throw new Error("La cuenta autorizada no es @liberty_en_ruta.");
  }

  await saveInstagramToken(long.access_token, String(profile.user_id), long.expires_in);
}

/** Accepts the raw OAuth code or the full redirect URL pasted into the dialog. */
export function extractInstagramCode(value: string) {
  const trimmed = value.trim();
  try {
    const fromUrl = new URL(trimmed).searchParams.get("code");
    if (fromUrl) return fromUrl.replace(/#_$/, "");
  } catch { /* Not a URL: treat the whole value as the code. */ }
  return /^[\w.-]{10,512}$/.test(trimmed) ? trimmed.replace(/#_$/, "") : null;
}
