import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { memberEmail, sessionCookie } from "@/lib/admin-auth";
import { adminMailConfig, sendAdminMail, type MailConfig } from "@/lib/admin-mail";
import { adminResponse } from "@/lib/admin-response";
import { readAuthRecord, writeAuthRecord } from "@/lib/auth-record";
import { uploadFingerprint, type UploadAction } from "@/lib/upload-fingerprint";

type Approval = {
  id: string;
  session: string;
  fingerprint: string;
  action: UploadAction;
  count: number;
  sentAt: number;
  expires: number;
  attempts: number;
  phase: "pending" | "approved" | "used";
  proof: string;
};

function key() {
  return "auth/upload-" + createHash("sha256").update(memberEmail).digest("hex") + ".json";
}

function mac(...values: string[]) {
  return createHmac("sha256", process.env.ADMIN_SESSION_SECRET!).update(JSON.stringify(values)).digest("hex");
}

function sessionId(request: NextRequest, config: MailConfig) {
  return mac("upload-session", request.cookies.get(sessionCookie.name)!.value, config.email, config.origin);
}

function matches(approval: Approval, value: string) {
  const expected = mac("upload-proof", approval.phase, approval.id, approval.session, approval.fingerprint, value);
  return timingSafeEqual(Buffer.from(expected), Buffer.from(approval.proof));
}

async function current() {
  const snapshot = await readAuthRecord(key());
  const approval: Approval | null = snapshot.data === null ? null : JSON.parse(snapshot.data);
  return { approval, save: (next: Approval) => writeAuthRecord(snapshot, JSON.stringify(next)) };
}

function reply(result: { id: string } | { grant: string }) {
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}

export async function requestCode(request: NextRequest, config: MailConfig, form: FormData) {
  const fingerprint = form.get("fingerprint");
  const count = form.get("count");
  const action = form.get("operation");
  if (typeof fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(fingerprint) ||
      typeof count !== "string" || !/^[1-9]\d*$/.test(count) || !Number.isSafeInteger(Number(count)) ||
      (action === "import" && Number(count) > 10) || (action !== "create" && action !== "edit" && action !== "import")) {
    return adminResponse(400, "Revisa las fotos seleccionadas.");
  }
  const { approval, save } = await current();
  const now = Date.now();
  if (approval && approval.phase !== "used" && now < approval.sentAt + 60_000) {
    return adminResponse(429, "Espera un minuto desde el último envío para pedir otro código.");
  }
  const code = randomInt(1_000_000).toString().padStart(6, "0");
  const id = randomBytes(16).toString("hex");
  const session = sessionId(request, config);
  await save({
    id, session, fingerprint, action, count: Number(count), sentAt: now, expires: now + 10 * 60_000, attempts: 5, phase: "pending",
    proof: mac("upload-proof", "pending", id, session, fingerprint, code),
  });
  const description = action === "create" ? "publicar una historia" : "editar una historia";
  const text = [
    "Código para aprobar la subida: " + code,
    action === "import" ? "Vas a importar " + count + (count === "1" ? " historia de Instagram." : " historias de Instagram.")
      : "Vas a " + description + " con " + count + (count === "1" ? " foto nueva." : " fotos nuevas."),
    "Referencia: " + fingerprint.slice(0, 8) + ". El código caduca en 10 minutos.",
    "Si no has iniciado esta subida, no compartas el código y revisa el acceso a tu cuenta.",
  ].join("\n\n");
  await sendAdminMail(config, "Aprueba la subida de fotos a Liberty en ruta", text, "upload-" + id);
  return reply({ id });
}

export async function verifyCode(request: NextRequest, config: MailConfig, form: FormData) {
  const code = form.get("code");
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return adminResponse(400, "Introduce las seis cifras.");
  const { approval, save } = await current();
  if (!approval || approval.phase !== "pending" || approval.session !== sessionId(request, config) ||
      approval.id !== form.get("id") || !(approval.expires > Date.now()) || !(approval.attempts > 0)) {
    return adminResponse(403, "Este código ya no es válido. Solicita otro.");
  }
  if (!matches(approval, code)) {
    const attempts = approval.attempts - 1;
    await save({ ...approval, attempts });
    return adminResponse(403, attempts ? "Código incorrecto. Inténtalo otra vez." : "Has agotado los intentos. Solicita otro código.");
  }
  const grant = randomBytes(32).toString("hex");
  await save({ ...approval, phase: "approved", expires: Date.now() + 2 * 60_000,
    proof: mac("upload-proof", "approved", approval.id, approval.session, approval.fingerprint, grant) });
  return reply({ grant });
}

// Both upload routes must consume a one-use grant before writing any file.
export async function requireUploadApproval(request: NextRequest, form: FormData, action: UploadAction) {
  const config = adminMailConfig();
  const grant = request.headers.get("x-upload-approval");
  const rejected = () => adminResponse(403, "La subida necesita una nueva aprobación por correo.");
  if (!config || request.headers.get("origin") !== config.origin || !grant || !/^[a-f0-9]{64}$/.test(grant)) return rejected();
  try {
    const { approval, save } = await current();
    if (!approval || approval.phase !== "approved" || approval.session !== sessionId(request, config) ||
        !(approval.expires > Date.now()) || !matches(approval, grant) ||
        approval.action !== action || approval.count !== form.getAll(action === "import" ? "selection" : "photos").length ||
        approval.fingerprint !== await uploadFingerprint(action, form)) return rejected();
    await save({ ...approval, phase: "used", proof: "" });
    return null;
  } catch {
    return adminResponse(503, "No se pudo validar la subida. Solicita otro código.");
  }
}
