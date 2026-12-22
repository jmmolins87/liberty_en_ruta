import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, list, put } from "@vercel/blob";

// Files in this directory are runtime data and must never enter a deployment trace.
export function localData() {
  if (process.env.VERCEL) throw new Error("Falta configurar el almacenamiento en Vercel");
  return process.env.LIBERTY_DATA_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".data");
}

function privateToken() {
  const token = process.env.INBOX_READ_WRITE_TOKEN;
  if (token && token === process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Se requiere un almacén privado separado");
  return token;
}

// Private data must never fall back to the public store, including on misconfiguration.
export async function savePrivate(key: string, data: Buffer | string, contentType: string) {
  const token = privateToken();
  if (token) {
    await put(key, data, { access: "private", token, addRandomSuffix: false, allowOverwrite: false, contentType });
  } else {
    const file = path.join(/* turbopackIgnore: true */ localData(), key);
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(file, data, { flag: "wx", mode: 0o600 });
  }
}

export async function privateFile(key: string) {
  const token = privateToken();
  if (!token) return readFile(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ localData(), key));
  const result = await get(key, { access: "private", token, useCache: false });
  if (!result?.stream) throw new Error("Archivo no disponible");
  return Buffer.from(await new Response(result.stream).arrayBuffer());
}

export async function privateRecords(folder: string) {
  const token = privateToken();
  const keys: string[] = [];
  if (token) {
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: folder + "/", token, cursor });
      keys.push(...page.blobs.map(item => item.pathname));
      cursor = page.cursor;
    } while (cursor);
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
  const token = privateToken();
  if (token) await del(key, { token });
  else await unlink(path.join(/* turbopackIgnore: true */ localData(), key));
}
