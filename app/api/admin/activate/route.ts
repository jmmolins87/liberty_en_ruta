import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { loginAllowed, memberEmail, sameOrigin, sessionCookie, signIn } from "@/lib/admin-auth";
import { mailFor, sendAdminMail } from "@/lib/admin-mail";
import { passwordSnapshot, replacePassword } from "@/lib/admin-password";
import { adminResponse, checkForm } from "@/lib/admin-response";
import { readAuthRecord, writeAuthRecord } from "@/lib/auth-record";
import { recaptchaFailureMessage, verifyRecaptchaDetailed } from "@/lib/recaptcha";

const cookie = { ...sessionCookie, name: sessionCookie.name + "-activation", maxAge: 600 };
const hex = z.string().regex(/^[a-f0-9]{64}$/);
const challenges = z.array(z.object({
  browser: hex, proof: hex, sentAt: z.number(), attempts: z.number().int().min(0).max(5),
})).max(10);

function browserId(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function proof(email: string, browser: string, code: string) {
  return createHmac("sha256", process.env.ADMIN_SESSION_SECRET!)
    .update(JSON.stringify(["member-activation", memberEmail, email, browser, code])).digest("hex");
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  // Room for a reCAPTCHA token alongside the code and password.
  const problem = checkForm(request, 16_384);
  if (problem) return problem;
  if (!loginAllowed(request.headers, "activate")) return adminResponse(429, "Espera un minuto antes de intentarlo de nuevo.");
  const form = await request.formData().catch(() => null);
  const action = form?.get("action");
  if (!form || (action !== "request" && action !== "activate")) return adminResponse(400, "Solicitud no válida.");
  const recaptcha = await verifyRecaptchaDetailed(form, "ACTIVATE");
  if (!recaptcha.ok) return adminResponse(403, recaptchaFailureMessage(recaptcha.reason));
  try {
    const account = await passwordSnapshot(memberEmail);
    if (account.record) return adminResponse(409, "La cuenta ya está activada. Inicia sesión o recupera tu contraseña.");
    const mail = mailFor(process.env.ADMIN_ACTIVATION_EMAIL?.trim().toLowerCase());
    if (!mail || mail.email === memberEmail) return adminResponse(503, "La activación por correo aún no está configurada.");
    if (request.headers.get("origin") !== mail.origin) return adminResponse(403, "Abre la web desde su dirección principal.");
    const snapshot = await readAuthRecord("auth/activation-codes.json");
    const now = Date.now();
    const active = challenges.parse(JSON.parse(snapshot.data ?? "[]"))
      .filter(item => item.sentAt + cookie.maxAge * 1000 > now);
    const browser = request.cookies.get(cookie.name)?.value;
    const current = browser && active.find(item => item.browser === browserId(browser));

    if (action === "request") {
      const email = form.get("email");
      if (typeof email !== "string" || !z.email().max(254).safeParse(email.trim()).success) {
        return adminResponse(400, "Escribe un correo válido.");
      }
      // The resend cooldown is per browser, not global: another device (or
      // a stranger) asking for a code cannot block hers, and her own recent
      // code stays valid instead of being silently replaced. Answering 200
      // either way also avoids revealing whether the address was invited.
      if (current && now - current.sentAt < 60_000) return adminResponse(200);
      // Hard cap from the stored schema, checked before the address match
      // so it reveals nothing. A browser with a live code can always
      // replace its own entry.
      if (!current && active.length >= 10) {
        return adminResponse(429, "Espera unos minutos antes de solicitar otro código.");
      }
      // Never send to an address chosen by the client or reveal which address was invited.
      if (email.trim().toLowerCase() !== mail.email) {
        // Do not rotate the cookie of a browser that already holds a live
        // code: a mistyped resend must not orphan the code in her inbox.
        if (current) return adminResponse(200);
        const response = adminResponse(200);
        response.cookies.set({ ...cookie, value: randomBytes(32).toString("base64url") });
        return response;
      }
      const secret = randomBytes(32).toString("base64url");
      const code = randomInt(1_000_000).toString().padStart(6, "0");
      const entry = { browser: browserId(secret), proof: proof(mail.email, secret, code), sentAt: now, attempts: 5 };
      // A resend replaces only this browser's code. A second device cannot cancel it.
      await writeAuthRecord(snapshot, JSON.stringify([...active.filter(item => item !== current), entry]));
      await sendAdminMail(mail, "Activa tu diario de Liberty en ruta", [
        "Tu código de activación es " + code + ".",
        "Vuelve a la página donde lo pediste, en el mismo navegador, y escribe el código junto con tu nueva contraseña.",
        "Caduca en 10 minutos. No lo compartas. Si no has solicitado este código, ignora el mensaje.",
      ].join("\n\n"), "activate-" + entry.browser);
      const response = adminResponse(200);
      response.cookies.set({ ...cookie, value: secret });
      return response;
    }

    const rawCode = form.get("code");
    // Accept the code as copied from the mail, spaces or hyphens included.
    const code = typeof rawCode === "string" ? rawCode.replace(/[\s-]/g, "") : rawCode;
    const rawPassword = form.get("password");
    const rawConfirm = form.get("confirm");
    const password = typeof rawPassword === "string" ? rawPassword.trim() : rawPassword;
    const confirm = typeof rawConfirm === "string" ? rawConfirm.trim() : rawConfirm;
    if (typeof password !== "string" || password.length < 12 || password.length > 128) {
      return adminResponse(400, "Usa entre 12 y 128 caracteres.");
    }
    if (confirm !== password) return adminResponse(400, "Las contraseñas no coinciden.");
    const invalid = () => adminResponse(403, "Código incorrecto o caducado. Comprueba el correo o solicita otro código.");
    if (!browser || !current || !current.attempts || typeof code !== "string" || !/^\d{6}$/.test(code)) return invalid();
    const valid = timingSafeEqual(Buffer.from(current.proof), Buffer.from(proof(mail.email, browser, code)));
    current.attempts = valid ? 0 : current.attempts - 1;
    // Reserve the attempt before creating the account. Both writes use conditional versions.
    await writeAuthRecord(snapshot, JSON.stringify(active));
    if (!valid) return invalid();
    await replacePassword(account, password);
    const response = adminResponse(200);
    response.cookies.set({ ...cookie, value: "", maxAge: 0 });
    // She has just proved the invited mailbox and chosen the password in
    // this browser, so sign her straight in instead of asking her to type
    // the new credentials again. This also replaces any demo session.
    const session = await signIn(memberEmail, password).catch(() => null);
    response.cookies.set({ ...sessionCookie, value: session ?? "", maxAge: session ? sessionCookie.maxAge : 0 });
    return response;
  } catch {
    return adminResponse(503, "No se pudo completar la activación. Vuelve a intentarlo en un minuto.");
  }
}
