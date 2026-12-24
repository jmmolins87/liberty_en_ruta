import type { NextRequest } from "next/server";
import { isMember, loginAllowed, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";
import { requestCode, uploadMailConfig, verifyCode } from "@/lib/upload-approval";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) return adminResponse(401, "Vuelve a iniciar sesión.");
  // Resolved the same way as in requireUploadApproval: the member's
  // activation address via the existing admin-mail helper, with the recovery
  // configuration as fallback.
  const config = uploadMailConfig();
  if (!config) return adminResponse(503, "La aprobación de subidas por correo no está configurada.");
  if (request.headers.get("origin") !== config.origin) return adminResponse(403, "Abre el panel desde la dirección principal de la web.");
  const problem = checkForm(request, 4096);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  const action = form?.get("action");
  if (!form || (action !== "send" && action !== "verify") || Array.from(form.values()).some(entry => entry instanceof File)) {
    return adminResponse(400, "Solicitud no válida.");
  }
  if (!loginAllowed(request.headers, action)) return adminResponse(429, "Espera un minuto antes de volver a intentarlo.");
  try {
    return await (action === "send" ? requestCode(request, config, form) : verifyCode(request, config, form));
  } catch {
    return adminResponse(503, "No se pudo completar la verificación. Vuelve a intentarlo.");
  }
}
