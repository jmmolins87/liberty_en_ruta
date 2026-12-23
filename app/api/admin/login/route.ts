import type { NextRequest } from "next/server";
import { recaptchaFailureMessage, verifyRecaptchaDetailed } from "@/lib/recaptcha";
import { adminConfigured, clearLoginAttempts, loginAllowed, renewSession, sameOrigin, sessionCookie, sessionRole, signIn } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!adminConfigured()) return adminResponse(503, "El acceso de miembros está desactivado.");
  const problem = checkForm(request, 16_384);
  if (problem) return problem;

  const form = await request.formData().catch(() => null);
  if (!form) return adminResponse(400, "Formulario no válido.");

  // Sliding renewal for an already signed-in member. The session cookie is
  // the proof, so no reCAPTCHA or password is involved; a fresh cookie is
  // only issued once the current session is past half its lifetime.
  if (form.get("action") === "renew") {
    if (!loginAllowed(request.headers, "renew")) return adminResponse(429, "Espera un minuto antes de volver a intentarlo.");
    const token = request.cookies.get(sessionCookie.name)?.value;
    if (!await sessionRole(token).catch(() => null)) return adminResponse(401, "Vuelve a iniciar sesión.");
    const renewed = await renewSession(token).catch(() => null);
    const response = adminResponse(200);
    if (renewed) response.cookies.set({ ...sessionCookie, value: renewed });
    return response;
  }

  if (!loginAllowed(request.headers)) return adminResponse(429, "Espera un minuto antes de volver a intentarlo.");
  const recaptcha = await verifyRecaptchaDetailed(form, "LOGIN");
  if (!recaptcha.ok) return adminResponse(403, recaptchaFailureMessage(recaptcha.reason));
  const username = form.get("username");
  const password = form.get("password");
  const token = typeof username === "string" && typeof password === "string" && await signIn(username, password).catch(() => undefined);
  if (token === undefined) return adminResponse(503, "No se pudo comprobar el acceso. Inténtalo más tarde.");
  if (!token) return adminResponse(401, "Usuario o contraseña incorrectos.");

  clearLoginAttempts(request.headers);
  const response = adminResponse(200);
  response.cookies.set({ ...sessionCookie, value: token });
  return response;
}
