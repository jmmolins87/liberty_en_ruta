import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { readAuthRecord, writeAuthRecord, type AuthRecord } from "@/lib/auth-record";

type PasswordRecord = { salt: string; hash: string };
type Snapshot = AuthRecord & { record: PasswordRecord | null };

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, result) => error ? reject(error) : resolve(result));
  });
}

export async function matchesPassword(password: string, record: PasswordRecord) {
  return timingSafeEqual(await derive(password, record.salt), Buffer.from(record.hash, "hex"));
}

function parse(data: string): PasswordRecord {
  const { salt, hash } = JSON.parse(data);
  if (typeof salt !== "string" || !/^[a-f0-9]{32}$/.test(salt) ||
      typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) throw new Error("Credencial no válida");
  return { salt, hash };
}

export async function passwordSnapshot(username: string): Promise<Snapshot> {
  const key = "auth/member-" + createHash("sha256").update(username).digest("hex") + ".json";
  const snapshot = await readAuthRecord(key);
  return { ...snapshot, record: snapshot.data === null ? null : parse(snapshot.data) };
}

// Concurrent submissions of the same link must never overwrite the winning password.
async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = (await derive(password, salt)).toString("hex");
  return { salt, hash };
}

export async function replacePassword(snapshot: Snapshot, password: string) {
  await writeAuthRecord(snapshot, JSON.stringify(await hashPassword(password)));
}
