import { loginAllowed, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { recoveryConfig, resetPassword, sendRecovery } from "@/lib/admin-recovery";
import { adminResponse, checkForm } from "@/lib/admin-response";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  const config = recoveryConfig();
  if (!config) return adminResponse(503, "La recuperación por correo no está disponible.");
  if (request.headers.get("origin") !== config.origin) return adminResponse(403, "Origen no permitido.");
  const problem = checkForm(request, 8_192);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  const action = form?.get("action");
  if (!form || (action !== "request" && action !== "reset")) return adminResponse(400, "Solicitud no válida.");
  if (!loginAllowed(request.headers, action)) return adminResponse(429, "Espera un minuto antes de volver a intentarlo.");

  try {
    if (action === "request") {
      await sendRecovery(config);
      return adminResponse(200);
    }
    const password = form.get("password");
    const token = form.get("token");
    if (typeof password !== "string" || password.trim().length < 12 || password.length > 128) {
      return adminResponse(400, "Usa entre 12 y 128 caracteres.");
    }
    if (form.get("confirm") !== password) return adminResponse(400, "Las contraseñas no coinciden.");
    if (typeof token !== "string" || !await resetPassword(config, token, password)) {
      return adminResponse(400, "El enlace ha caducado o ya no es válido. Solicita otro desde el acceso.");
    }
    const response = adminResponse(200);
    response.cookies.set({ ...sessionCookie, value: "", maxAge: 0 });
    return response;
  } catch {
    return adminResponse(503, "No se pudo completar la solicitud. Inténtalo más tarde.");
  }
}
