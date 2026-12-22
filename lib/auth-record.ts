import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { get, put } from "@vercel/blob";
import { localData } from "@/lib/storage";

export type AuthRecord = { key: string; version: string | null; data: string | null };

async function localVersion(file: string) {
  try {
    return await readFile(/* turbopackIgnore: true */ file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function readAuthRecord(key: string): Promise<AuthRecord> {
  const empty = { key, version: null, data: null };
  if (process.env.VERCEL) {
    const token = process.env.INBOX_READ_WRITE_TOKEN;
    if (!token || token === process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Falta el almacén privado");
    const result = await get(key, { access: "private", token, useCache: false });
    if (!result) return empty;
    if (!result.stream || !result.blob.etag) throw new Error("Credencial no disponible");
    return { key, version: result.blob.etag, data: await new Response(result.stream).text() };
  }
  const version = await localVersion(path.join(/* turbopackIgnore: true */ localData(), key));
  return { key, version, data: version };
}

// Compare and swap so concurrent requests cannot consume the same approval twice.
export async function writeAuthRecord(snapshot: AuthRecord, data: string) {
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
    if (await localVersion(file) !== snapshot.version) throw new Error("El registro ha cambiado");
    await rename(pending, file);
  } catch (error) {
    await unlink(pending);
    throw error;
  }
}
