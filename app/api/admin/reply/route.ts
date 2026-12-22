import { NextResponse, type NextRequest } from "next/server";
import { isMember, loginAllowed, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";
import { replySchema, replyToMessage } from "@/lib/contact-mail";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) return adminResponse(401, "Vuelve a iniciar sesión.");
  const problem = checkForm(request, 24_000);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  const result = replySchema.safeParse(form && Object.fromEntries(form));
  if (!result.success) return adminResponse(400, "Revisa la respuesta y el mensaje original.");
  if (!loginAllowed(request.headers, "reply")) return adminResponse(429, "Espera un minuto antes de responder.");
  try {
    return NextResponse.json(await replyToMessage(result.data), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return adminResponse(502, "No se pudo confirmar el envío. Comprueba el buzón antes de repetir.");
  }
}
