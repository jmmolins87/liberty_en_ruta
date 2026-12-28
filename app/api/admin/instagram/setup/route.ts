import { type NextRequest, NextResponse } from "next/server";
import { isMember, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";
import {
  exchangeInstagramCode,
  extractInstagramCode,
  instagramConnectConfigured,
  instagramCredentialsSource,
  instagramRedirectUri,
  saveInstagramAppCredentials,
} from "@/lib/instagram-connection";

function reply(body: Record<string, unknown>) {
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
}

/**
 * Setup assistant backend. Member-only (the demo session cannot read or
 * write credentials), same-origin, and the App Secret / OAuth code are
 * write-only: responses carry only status, never any secret value.
 * Connecting here publishes nothing; publishing still asks in the review.
 */
export async function GET(request: NextRequest) {
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) {
    return adminResponse(401, "Vuelve a iniciar sesión.");
  }
  return reply({
    configured: await instagramConnectConfigured(),
    source: await instagramCredentialsSource(),
    redirectUri: instagramRedirectUri(request),
  });
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) {
    return adminResponse(401, "Vuelve a iniciar sesión para configurar Instagram.");
  }
  const problem = checkForm(request, 4_096);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  const action = form?.get("action");
  try {
    if (action === "save-credentials") {
      const appId = form?.get("appId");
      const appSecret = form?.get("appSecret");
      if (typeof appId !== "string" || typeof appSecret !== "string") {
        return adminResponse(400, "Revisa el Instagram App ID y el App Secret.");
      }
      await saveInstagramAppCredentials(appId.trim(), appSecret.trim());
      return reply({ configured: await instagramConnectConfigured(), source: "stored" });
    }
    if (action === "exchange-code") {
      const raw = form?.get("code");
      const code = typeof raw === "string" ? extractInstagramCode(raw) : null;
      if (!code) return adminResponse(400, "Pega el código de autorización o la URL completa de vuelta.");
      await exchangeInstagramCode(code, request);
      return reply({ connected: true });
    }
  } catch {
    return adminResponse(502, action === "exchange-code"
      ? "Instagram no aceptó ese código (caduca en minutos y es de un solo uso). Autoriza de nuevo y pega el código nuevo."
      : "No se pudieron guardar las credenciales. Revisa los valores e inténtalo de nuevo.");
  }
  return adminResponse(400, "Acción no válida.");
}
