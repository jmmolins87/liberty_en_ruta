import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { readAuthRow, storageConfigured, writeAuthRow } from "@/lib/object-storage";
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
  if (storageConfigured()) {
    const row = await readAuthRow(key);
    return row
      ? { key, version: row.version, data: row.data }
      : { key, version: null, data: null };
  }
  if (process.env.VERCEL) throw new Error("Falta el almacén privado");
  const version = await localVersion(path.join(/* turbopackIgnore: true */ localData(), key));
  return { key, version, data: version };
}

// Compare and swap so concurrent requests cannot consume the same approval twice.
export async function writeAuthRecord(snapshot: AuthRecord, data: string) {
  if (storageConfigured()) {
    await writeAuthRow(snapshot, data);
    return;
  }
  if (process.env.VERCEL) throw new Error("Falta el almacén privado");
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
