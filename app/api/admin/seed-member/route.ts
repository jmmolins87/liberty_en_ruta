import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import {
  adminConfigured,
  loginAllowed,
  memberEmail,
  sameOrigin,
  sessionCookie,
  signIn,
} from "@/lib/admin-auth";
import { passwordSnapshot, replacePassword } from "@/lib/admin-password";
import { adminResponse, checkForm } from "@/lib/admin-response";

/**
 * TEMPORAL: siembra el registro miembro (admin@libertyenruta.com) en el
 * almacén privado (Supabase) sin pasar por el correo de activación.
 *
 * Protegido por LIBERTY_MEMBER_SEED_TOKEN (mínimo 32 caracteres), que solo
 * vive en el entorno de Vercel y se escribe en el navegador junto con la
 * contraseña elegida: ni el token ni la contraseña pasan por el chat, el
 * repositorio ni los logs. No envía ningún correo y nunca sobrescribe un
 * registro existente. Tras usarlo hay que borrar la variable de entorno y
 * retirar esta ruta y su página en una PR de limpieza.
 */
function tokenMatches(submitted: unknown) {
  const expected = process.env.LIBERTY_MEMBER_SEED_TOKEN?.trim();
  if (!expected || expected.length < 32 || typeof submitted !== "string") return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(submitted), digest(expected));
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  const problem = checkForm(request, 4_096);
  if (problem) return problem;
  if (!loginAllowed(request.headers, "activate")) {
    return adminResponse(429, "Espera un minuto antes de intentarlo de nuevo.");
  }
  if (!adminConfigured()) return adminResponse(503, "La siembra aún no está configurada.");
  const form = await request.formData().catch(() => null);
  if (!form || !tokenMatches(form.get("token"))) {
    return adminResponse(403, "Token no válido.");
  }
  const rawPassword = form.get("password");
  const rawConfirm = form.get("confirm");
  const password = typeof rawPassword === "string" ? rawPassword.trim() : rawPassword;
  const confirm = typeof rawConfirm === "string" ? rawConfirm.trim() : rawConfirm;
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    return adminResponse(400, "Usa entre 12 y 128 caracteres.");
  }
  if (confirm !== password) return adminResponse(400, "Las contraseñas no coinciden.");
  try {
    const account = await passwordSnapshot(memberEmail);
    if (account.record) {
      return adminResponse(409, "La cuenta ya existe. Inicia sesión o recupera tu contraseña.");
    }
    await replacePassword(account, password);
    const response = adminResponse(200);
    const session = await signIn(memberEmail, password).catch(() => null);
    response.cookies.set({
      ...sessionCookie,
      value: session ?? "",
      maxAge: session ? sessionCookie.maxAge : 0,
    });
    return response;
  } catch {
    return adminResponse(503, "No se pudo crear la cuenta. Vuelve a intentarlo en un minuto.");
  }
}
