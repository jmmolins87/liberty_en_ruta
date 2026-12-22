import type { NextRequest } from "next/server";
import { isMember, sessionCookie } from "@/lib/admin-auth";
import { privateFile } from "@/lib/storage";

export async function GET(request: NextRequest, { params }: RouteContext<"/api/admin/adjuntos/[id]">) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) return new Response(null, { status: 401, headers });
  const { id } = await params;
  if (/^[a-f\d-]{36}$/.test(id)) {
    const data = await privateFile("attachments/" + id + ".webp").catch(() => null);
    if (data) return new Response(new Uint8Array(data), { headers: { ...headers, "Content-Type": "image/webp" } });
  }
  return new Response(null, { status: 404, headers });
}
