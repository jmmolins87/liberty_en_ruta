import { memberEmail } from "@/lib/features";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { matchesPassword, passwordSnapshot } from "@/lib/admin-password";
import { storageConfigured } from "@/lib/object-storage";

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
    storageConfigured();
}

function demoEnabled() {
  return process.env.ADMIN_LOCAL_DEMO === "true" && !process.env.VERCEL && process.env.NODE_ENV === "development";
}

export type SessionRole = "member" | "admin" | "demo";

type Account = {
  username: string;
  role: SessionRole;
  record: { salt: string; hash: string } | null;
  snapshot?: Awaited<ReturnType<typeof passwordSnapshot>>;
  key: Buffer;
};

/**
 * Optional operator account ("admin") configured only through the hosting
 * environment: LIBERTY_ADMIN_USERNAME plus LIBERTY_ADMIN_PASSWORD_HASH in
 * "<salt-hex>:<hash-hex>" scrypt format (same parameters as the member
 * record). It can manage stories (full CRUD) before/without consuming the
 * gift activation, and it never replaces the member account or the demo:
 * the gift modal and demo keep depending solely on the member record.
 * The plain password never lives in the repository or the environment.
 */
export function adminAccount(): Account | null {
  if (!adminConfigured()) return null;
  const username = process.env.LIBERTY_ADMIN_USERNAME?.trim().toLowerCase();
  const stored = process.env.LIBERTY_ADMIN_PASSWORD_HASH?.trim();
  if (!username || !stored || username === memberEmail || username === "demo") return null;
  const match = /^([a-f0-9]{32}):([a-f0-9]{64})$/.exec(stored);
  if (!match) return null;
  const record = { salt: match[1], hash: match[2] };
  const secret = process.env.ADMIN_SESSION_SECRET!;
  return {
    username,
    role: "admin",
    record,
    key: digest(secret, "admin:" + username + ":" + record.hash),
  };
}

export async function currentAccount() {
  if (!adminConfigured()) return null;
  const snapshot = await passwordSnapshot(memberEmail);
  const secret = process.env.ADMIN_SESSION_SECRET!;
  if (snapshot.record) {
    return {
      username: memberEmail,
      role: "member" as const,
      record: snapshot.record,
      snapshot,
      key: digest(secret, "member:" + memberEmail + ":" + snapshot.record.hash),
    };
  }
  if (!demoEnabled() && process.env.ADMIN_DEMO_ENABLED !== "true") return null;
  return {
    username: "demo",
    role: "demo" as const,
    record: null,
    snapshot,
    key: digest(secret, "demo:preview"),
  };
}

async function accounts(wanted?: string): Promise<Account[]> {
  const admin = adminAccount();
  // The env admin must keep working while storage is down, but a storage
  // failure for the member/demo lookup must still surface as an error
  // (503), never as "wrong credentials".
  const current = await currentAccount().catch(error => {
    if (admin && wanted === admin.username) return null;
    throw error;
  });
  return [current, admin].filter((account): account is Account => Boolean(account));
}

async function accountForToken(token: string) {
  const [expires, nonce, signature] = token.split(".");
  for (const config of await accounts()) {
    const expected = digest(config.key, `${expires}.${nonce}`).toString("base64url");
    if (timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return config;
  }
  return null;
}

function issueSession(config: Account) {
  const payload = `${Date.now() + lifetime * 1000}.${randomBytes(24).toString("base64url")}`;
  return `${payload}.${digest(config.key, payload).toString("base64url")}`;
}

export async function signIn(username: string, password: string) {
  const wanted = username.trim().toLowerCase();
  const config = (await accounts(wanted)).find(account => account.username === wanted);
  if (!config) return null;
  // Passwords are set trimmed (activation and recovery), so login trims too.
  // The raw value is still tried once as a fallback for any credential that
  // was stored with surrounding spaces before trimming was coherent.
  const trimmed = password.trim();
  if (config.record) {
    if (!await matchesPassword(trimmed, config.record) &&
        (trimmed === password || !await matchesPassword(password, config.record))) return null;
  } else if (trimmed !== "demo") return null;
  return issueSession(config);
}

export async function sessionRole(token: string | undefined): Promise<SessionRole | null> {
  if (!token || !/^\d{13}\.[\w-]{32}\.[\w-]{43}$/.test(token)) return null;
  if (Number(token.split(".")[0]) <= Date.now()) return null;
  return (await accountForToken(token))?.role ?? null;
}

/**
 * Write access to the panel (story CRUD, hero, messages): the member and
 * the optional operator admin. The demo never writes. Instagram actions
 * still ask for explicit confirmation in the panel before importing or
 * publishing, whichever of the two is signed in.
 */
export async function isMember(token: string | undefined) {
  const role = await sessionRole(token);
  return role === "member" || role === "admin";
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
  const config = await accountForToken(token);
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
