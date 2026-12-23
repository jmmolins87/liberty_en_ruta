import { verifyRecaptcha } from "@/lib/recaptcha";
import { adminConfigured, clearLoginAttempts, loginAllowed, sameOrigin, sessionCookie, signIn } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!adminConfigured()) return adminResponse(503, "El acceso de miembros está desactivado.");
  if (!loginAllowed(request.headers)) return adminResponse(429, "Espera un minuto antes de volver a intentarlo.");
  const problem = checkForm(request, 16_384);
  if (problem) return problem;

  const form = await request.formData().catch(() => null);
  if (!form) return adminResponse(400, "Formulario no válido.");
  if (!await verifyRecaptcha(form, "LOGIN")) {
    return adminResponse(403, "No se pudo verificar el acceso con reCAPTCHA. Inténtalo de nuevo.");
  }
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
