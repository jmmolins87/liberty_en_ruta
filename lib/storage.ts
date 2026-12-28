import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  deleteObjects, getObject, listObjects, putObject, storageConfigured,
} from "@/lib/object-storage";

// Files in this directory are runtime data and must never enter a deployment trace.
export function localData() {
  if (process.env.VERCEL) throw new Error("Falta configurar el almacenamiento en Vercel");
  return process.env.LIBERTY_DATA_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".data");
}

// Private data lives in the private Supabase bucket (or the local data dir
// in development/tests) and must never fall back to the public bucket,
// including on misconfiguration: on Vercel a missing configuration is an
// error, not a silent downgrade.
function remotePrivate() {
  if (storageConfigured()) return true;
  if (process.env.VERCEL) throw new Error("Falta el almacén privado");
  return false;
}

export async function savePrivate(key: string, data: Buffer | string, contentType: string) {
  if (remotePrivate()) {
    await putObject("private", key, data, contentType);
  } else {
    const file = path.join(/* turbopackIgnore: true */ localData(), key);
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(file, data, { flag: "wx", mode: 0o600 });
  }
}

export async function privateFile(key: string) {
  if (!remotePrivate()) {
    return readFile(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ localData(), key));
  }
  const result = await getObject("private", key);
  if (!result) throw new Error("Archivo no disponible");
  return result.data;
}

export async function privateRecords(folder: string) {
  const keys: string[] = [];
  if (remotePrivate()) {
    keys.push(...(await listObjects("private", folder)).map(item => item.pathname));
  } else {
    const files = await readdir(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ localData(), folder)).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    keys.push(...files.map(file => folder + "/" + file));
  }
  return keys.filter(key => key.endsWith(".json")).sort().reverse();
}

export async function deletePrivate(key: string) {
  if (remotePrivate()) await deleteObjects("private", [key]);
  else await unlink(path.join(/* turbopackIgnore: true */ localData(), key));
}
