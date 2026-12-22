import { readFile } from "node:fs/promises";
import path from "node:path";
import { localData } from "@/lib/storage";

export async function GET(_request: Request, { params }: RouteContext<"/api/photos/[name]">) {
  const { name } = await params;
  if (!process.env.VERCEL && /^[a-f\d-]{36}\.webp$/.test(name)) {
    const bytes = await readFile(path.join(localData(), "photos", name)).catch(() => null);
    if (bytes) return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    } });
  }
  return new Response(null, { status: 404 });
}
