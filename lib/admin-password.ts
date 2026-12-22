import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { get, put } from "@vercel/blob";
import { localData } from "@/lib/storage";

type PasswordRecord = { salt: string; hash: string };
type Snapshot = { key: string; version: string | null; record: PasswordRecord | null };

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

async function localVersion(file: string) {
  try {
    return await readFile(/* turbopackIgnore: true */ file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function passwordSnapshot(username: string): Promise<Snapshot> {
  const key = "auth/" + createHash("sha256").update(username).digest("hex") + ".json";
  const empty = { key, version: null, record: null };
  if (process.env.VERCEL) {
    const token = process.env.INBOX_READ_WRITE_TOKEN;
    if (!token && !process.env.ADMIN_RECOVERY_EMAIL) return empty;
    if (!token || token === process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Falta el almacén privado");
    const result = await get(key, { access: "private", token, useCache: false });
    if (!result) return empty;
    if (!result.stream || !result.blob.etag) throw new Error("Credencial no disponible");
    return { key, version: result.blob.etag, record: parse(await new Response(result.stream).text()) };
  }
  const version = await localVersion(path.join(/* turbopackIgnore: true */ localData(), key));
  return version === null ? empty : { key, version, record: parse(version) };
}

// Concurrent submissions of the same link must never overwrite the winning password.
export async function replacePassword(snapshot: Snapshot, password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = (await derive(password, salt)).toString("hex");
  const data = JSON.stringify({ salt, hash });
  if (process.env.VERCEL) {
    const token = process.env.INBOX_READ_WRITE_TOKEN;
    if (!token || token === process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Falta el almacén privado");
    await put(snapshot.key, data, {
      access: "private", token, addRandomSuffix: false, contentType: "application/json",
      allowOverwrite: snapshot.version !== null, ifMatch: snapshot.version ?? undefined,
    });
    return;
  }
  const file = path.join(/* turbopackIgnore: true */ localData(), snapshot.key);
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const pending = file + ".pending";
  await writeFile(pending, data, { mode: 0o600, flag: "wx" });
  try {
    if (await localVersion(file) !== snapshot.version) throw new Error("El enlace ha caducado");
    await rename(pending, file);
  } catch (error) {
    await unlink(pending);
    throw error;
  }
}
