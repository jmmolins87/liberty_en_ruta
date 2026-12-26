import { z } from "zod";
import { publicPath, recordAnalytics } from "@/lib/analytics";
import { sameOrigin, sessionCookie, sessionRole } from "@/lib/admin-auth";

const body = z.object({
  type: z.enum(["pageview", "click"]),
  path: z.string().regex(publicPath),
  visit: z.boolean().optional(),
  kind: z.enum(["historia", "historias", "instagram", "contacto", "correo", "explorar", "como-llegar", "externo"]).optional(),
  target: z.string().regex(/^[a-z0-9-]{1,120}$/).optional(),
  referrer: z.enum(["directo", "instagram", "google", "otro"]).optional(),
  device: z.enum(["movil", "ordenador"]).optional(),
});

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const headers = request.headers;
  if (headers.get("dnt") === "1" || headers.get("sec-gpc") === "1") {
    return new Response(null, { status: 204 });
  }
  if (/bot|crawl|spider|preview|headless/i.test(headers.get("user-agent") ?? "")) {
    return new Response(null, { status: 204 });
  }
  // The member/demo browsing their own panel is never counted.
  const cookie = headers.get("cookie")?.split("; ")
    .find((part) => part.startsWith(sessionCookie.name + "="))?.slice(sessionCookie.name.length + 1);
  if (cookie && await sessionRole(decodeURIComponent(cookie)).catch(() => null)) {
    return new Response(null, { status: 204 });
  }
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  await recordAnalytics(parsed.data).catch(() => undefined);
  return new Response(null, { status: 204 });
}
