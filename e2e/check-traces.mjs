import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const traces = (await readdir(".next", { recursive: true }))
  .filter(name => !name.startsWith("dev/") && name.endsWith(".nft.json"));
if (!traces.length) throw new Error("Falta la compilación");
for (const name of traces) {
  const { files } = JSON.parse(await readFile(path.join(".next", name), "utf8"));
  if (files.some(file => /(?:^|[/\\])(?:\.data[/\\]|\.env\.local$)/.test(file))) {
    throw new Error("Datos locales incluidos en " + name);
  }
}
console.log("Manifiestos sin datos privados locales:", traces.length);
