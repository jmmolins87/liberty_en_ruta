import { memberEmail } from "@/lib/features";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { matchesPassword, passwordSnapshot } from "@/lib/admin-password";

const secure = process.env.NODE_ENV === "production";
const lifetime = 8 * 60 * 60;

export const sessionCookie = {
  name: secure ? "__Host-liberty-member" : "liberty-member",
  httpOnly: true,
  secure,
  // Lax still withholds the cookie from cross-site POSTs (and every admin
  // POST also checks the origin), but sends it on top-level returns such as
  // coming back from Instagram or opening /admin from a mail link.
  sameSite: "lax",
  path: "/",
  maxAge: lifetime,
} as const;

function digest(secret: string | Buffer, data: string) {
  return createHmac("sha256", secret).update(data).digest();
}

export { memberEmail };

export function adminConfigured() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret.trim()) < 32) return false;
  if (!process.env.VERCEL && !process.env.VERCEL_ENV) return true;
  return process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production" &&
    Boolean(process.env.INBOX_READ_WRITE_TOKEN && process.env.INBOX_READ_WRITE_TOKEN !== process.env.BLOB_READ_WRITE_TOKEN);
}

function demoEnabled() {
  return process.env.ADMIN_LOCAL_DEMO === "true" && !process.env.VERCEL && process.env.NODE_ENV === "development";
}

export async function currentAccount() {
  if (!adminConfigured()) return null;
  const snapshot = await passwordSnapshot(memberEmail);
  const secret = process.env.ADMIN_SESSION_SECRET!;
  if (snapshot.record) {
    return { username: memberEmail, snapshot, key: digest(secret, "member:" + memberEmail + ":" + snapshot.record.hash) };
  }
  if (!demoEnabled() && process.env.ADMIN_DEMO_ENABLED !== "true") return null;
  return { username: "demo", snapshot, key: digest(secret, "demo:preview") };
}

type Account = NonNullable<Awaited<ReturnType<typeof currentAccount>>>;

function issueSession(config: Account) {
  const payload = `${Date.now() + lifetime * 1000}.${randomBytes(24).toString("base64url")}`;
  return `${payload}.${digest(config.key, payload).toString("base64url")}`;
}

export async function signIn(username: string, password: string) {
  const config = await currentAccount();
  if (!config || username.trim().toLowerCase() !== config.username) return null;
  // Passwords are set trimmed (activation and recovery), so login trims too.
  // The raw value is still tried once as a fallback for any credential that
  // was stored with surrounding spaces before trimming was coherent.
  const trimmed = password.trim();
  if (config.snapshot.record) {
    if (!await matchesPassword(trimmed, config.snapshot.record) &&
        (trimmed === password || !await matchesPassword(password, config.snapshot.record))) return null;
  } else if (trimmed !== "demo") return null;
  return issueSession(config);
}

export async function sessionRole(token: string | undefined) {
  if (!token || !/^\d{13}\.[\w-]{32}\.[\w-]{43}$/.test(token)) return null;
  const [expires, nonce, signature] = token.split(".");
  if (Number(expires) <= Date.now()) return null;
  const config = await currentAccount().catch(() => null);
  if (!config) return null;
  const expected = digest(config.key, `${expires}.${nonce}`).toString("base64url");
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  return config.snapshot.record ? "member" : "demo";
}

export async function isMember(token: string | undefined) {
  return await sessionRole(token) === "member";
}

/**
 * Sliding renewal: returns a fresh token only when the current one is valid
 * and past half its lifetime, so an active member is not logged out mid-task
 * while idle sessions still expire on schedule. The old token stays valid
 * until its own expiry, so parallel tabs never invalidate each other.
 */
export async function renewSession(token: string | undefined) {
  if (!token || !/^\d{13}\.[\w-]{32}\.[\w-]{43}$/.test(token)) return null;
  const expires = Number(token.split(".")[0]);
  const remaining = expires - Date.now();
  if (remaining <= 0 || remaining > lifetime * 500) return null;
  if (!await sessionRole(token)) return null;
  const config = await currentAccount().catch(() => null);
  return config ? issueSession(config) : null;
}

// Per-instance throttling. Trust the edge-supplied address only on Vercel.
const attempts = new Map<string, { count: number; until: number }>();

function loginKey(headers: Headers) {
  return (process.env.VERCEL === "1" && headers.get("x-vercel-forwarded-for")) || "local";
}

export function clearLoginAttempts(headers: Headers) {
  attempts.delete("login:" + loginKey(headers));
}

export function loginAllowed(headers: Headers, scope: "reply" | "activate" | "login" | "request" | "reset" | "send" | "verify" | "renew" = "login") {
  const key = scope + ":" + loginKey(headers);
  const now = Date.now();
  const current = attempts.get(key);
  if (current && current.until > now) return ++current.count <= 8;
  if (attempts.size >= 1000) {
    for (const [id, attempt] of attempts) if (attempt.until <= now) attempts.delete(id);
    if (attempts.size >= 1000) return false;
  }
  attempts.set(key, { count: 1, until: now + 60_000 });
  return true;
}

export function sameOrigin(request: Request) {
  const { headers } = request;
  const url = new URL(request.url);
  const host = headers.get("host") || url.host;
  if (demoEnabled() && !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)) return false;
  const protocol = process.env.VERCEL === "1" ? "https:" : url.protocol;
  const site = headers.get("sec-fetch-site");
  return (!site || site === "same-origin") && headers.get("origin") === `${protocol}//${host}`;
}
