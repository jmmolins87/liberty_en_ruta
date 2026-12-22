import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { matchesPassword, passwordSnapshot } from "@/lib/admin-password";

const secure = process.env.NODE_ENV === "production";
const lifetime = 8 * 60 * 60;

export const sessionCookie = {
  name: secure ? "__Host-liberty-member" : "liberty-member",
  httpOnly: true,
  secure,
  sameSite: "strict",
  path: "/",
  maxAge: lifetime,
} as const;

function digest(secret: string | Buffer, data: string) {
  return createHmac("sha256", secret).update(data).digest();
}

function localDemo() {
  return process.env.NODE_ENV === "development" && process.env.ADMIN_LOCAL_DEMO === "true" &&
    !process.env.VERCEL && !process.env.VERCEL_ENV;
}

function credentials() {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!username || !password || password.trim().length < (localDemo() ? 4 : 12) ||
      !secret || Buffer.byteLength(secret.trim()) < 32) return null;
  // Changing any of the three settings invalidates existing sessions.
  return { username, secret, key: digest(secret, JSON.stringify([username, password])) };
}

export function adminConfigured() {
  return credentials() !== null;
}

export async function currentAccount() {
  const config = credentials();
  if (!config) return null;
  const snapshot = await passwordSnapshot(config.username);
  const key = snapshot.record ? digest(config.key, snapshot.record.hash) : config.key;
  return { ...config, snapshot, key };
}

export async function signIn(username: string, password: string) {
  const config = await currentAccount();
  if (!config) return null;
  if (config.snapshot.record) {
    const valid = await matchesPassword(password, config.snapshot.record);
    if (!valid || username.trim() !== config.username) return null;
  } else {
    const candidate = digest(config.secret, JSON.stringify([username.trim(), password]));
    if (!timingSafeEqual(config.key, candidate)) return null;
  }

  const payload = `${Date.now() + lifetime * 1000}.${randomBytes(24).toString("base64url")}`;
  return `${payload}.${digest(config.key, payload).toString("base64url")}`;
}

export async function isMember(token: string | undefined) {
  if (!token || !/^\d{13}\.[\w-]{32}\.[\w-]{43}$/.test(token)) return false;
  const [expires, nonce, signature] = token.split(".");
  if (Number(expires) <= Date.now()) return false;
  const config = await currentAccount().catch(() => null);
  if (!config) return false;
  const expected = digest(config.key, `${expires}.${nonce}`).toString("base64url");
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

// Per-instance throttling. Trust the edge-supplied address only on Vercel.
const attempts = new Map<string, { count: number; until: number }>();

function loginKey(headers: Headers) {
  return (process.env.VERCEL === "1" && headers.get("x-vercel-forwarded-for")) || "local";
}

export function clearLoginAttempts(headers: Headers) {
  attempts.delete("login:" + loginKey(headers));
}

export function loginAllowed(headers: Headers, scope: "login" | "request" | "reset" = "login") {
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
  if (localDemo() && !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)) return false;
  const protocol = process.env.VERCEL === "1" ? "https:" : url.protocol;
  const site = headers.get("sec-fetch-site");
  return (!site || site === "same-origin") && headers.get("origin") === `${protocol}//${host}`;
}
