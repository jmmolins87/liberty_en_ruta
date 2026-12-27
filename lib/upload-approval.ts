import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { sessionCookie } from "@/lib/admin-auth";
import { adminMailConfig, sendAdminMail, type MailConfig } from "@/lib/admin-mail";
import { adminResponse } from "@/lib/admin-response";
import { readAuthRecord, writeAuthRecord } from "@/lib/auth-record";
import { contactEmail } from "@/lib/features";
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
  phase: "sending" | "pending" | "approved" | "used";
  proof: string;
};

const actions: UploadAction[] = ["create", "edit", "import"];

// Story-upload codes go only to the shared hola@ mailbox, which the owner
// reads on phone and Mac. `email` stays the member address so session
// binding and existing recovery links keep working; only the recipient
// list for this mail changes.
export function uploadMailConfig(): MailConfig | null {
  const config = adminMailConfig();
  return config ? { ...config, emails: [contactEmail] } : null;
}

function mac(...values: string[]) {
  return createHmac("sha256", process.env.ADMIN_SESSION_SECRET!).update(JSON.stringify(values)).digest("hex");
}

function sessionId(request: NextRequest, config: MailConfig) {
  return mac("upload-session", request.cookies.get(sessionCookie.name)!.value, config.email, config.origin);
}

// One record per operation and session: requesting a code to edit a story no
// longer invalidates a pending code to create or import one, and another
// session of the same account cannot consume this session's code.
function key(action: UploadAction, session: string) {
  return "auth/upload-" + createHash("sha256").update(action + ":" + session).digest("hex") + ".json";
}

function matches(approval: Approval, value: string) {
  const expected = mac("upload-proof", approval.phase, approval.id, approval.session, approval.fingerprint, value);
  const proof = Buffer.from(approval.proof);
  const candidate = Buffer.from(expected);
  return proof.length === candidate.length && timingSafeEqual(candidate, proof);
}

async function current(action: UploadAction, session: string) {
  const snapshot = await readAuthRecord(key(action, session));
  let approval: Approval | null = null;
  if (snapshot.data !== null) {
    try {
      approval = JSON.parse(snapshot.data) as Approval;
    } catch {
      approval = null;
    }
  }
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
      (action === "import" ? Number(count) > 10 : Number(count) > 20) ||
      (action !== "create" && action !== "edit" && action !== "import")) {
    return adminResponse(400, "Revisa las fotos seleccionadas.");
  }
  const session = sessionId(request, config);
  const { approval, save } = await current(action, session);
  const now = Date.now();
  // Cooldown counts only from a code that was actually sent (sentAt is set
  // after the mail provider accepts it), so a failed send can be retried
  // immediately instead of locking the member out for a minute.
  if (approval && (approval.phase === "pending" || approval.phase === "approved") &&
      approval.sentAt && now < approval.sentAt + 60_000) {
    return adminResponse(429, "Espera un minuto desde el último envío para pedir otro código.");
  }
  const code = randomInt(1_000_000).toString().padStart(6, "0");
  const id = randomBytes(16).toString("hex");
  const pending: Approval = {
    id, session, fingerprint, action, count: Number(count), sentAt: 0,
    expires: now + 10 * 60_000, attempts: 5, phase: "sending",
    proof: mac("upload-proof", "pending", id, session, fingerprint, code),
  };
  await save(pending);
  const description = action === "create" ? "publicar una historia" : "editar una historia";
  const text = [
    "Código para aprobar la subida: " + code,
    action === "import" ? "Vas a importar " + count + (count === "1" ? " historia de Instagram." : " historias de Instagram.")
      : "Vas a " + description + " con " + count + (count === "1" ? " foto nueva." : " fotos nuevas."),
    "Referencia: " + fingerprint.slice(0, 8) + ". El código caduca en 10 minutos.",
    "Si no has iniciado esta subida, no compartas el código y revisa el acceso a tu cuenta.",
  ].join("\n\n");
  try {
    await sendAdminMail(config, "Aprueba la subida de fotos a Liberty en ruta", text, "upload-" + id);
  } catch (error) {
    // Retire the unsent code without starting the cooldown.
    const retry = await current(action, session).catch(() => null);
    if (retry?.approval?.id === id) {
      await retry.save({ ...pending, phase: "used", proof: "", expires: 0 }).catch(() => undefined);
    }
    throw error;
  }
  const sent = await current(action, session);
  if (sent.approval?.id !== id) {
    return adminResponse(503, "No se pudo completar la verificación. Solicita otro código.");
  }
  await sent.save({ ...pending, phase: "pending", sentAt: Date.now() });
  return reply({ id });
}

export async function verifyCode(request: NextRequest, config: MailConfig, form: FormData) {
  const code = form.get("code");
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return adminResponse(400, "Introduce las seis cifras.");
  const session = sessionId(request, config);
  const requested = form.get("operation");
  // The panel sends the operation; older clients that do not are matched
  // against this session's records by id.
  const requestedAction = actions.find(action => action === requested);
  const candidates = requestedAction ? [requestedAction] : actions;
  for (const action of candidates) {
    const { approval, save } = await current(action, session);
    if (!approval || approval.id !== form.get("id")) continue;
    if (approval.phase !== "pending" || approval.session !== session ||
        !(approval.expires > Date.now()) || !(approval.attempts > 0)) {
      return adminResponse(403, "Este código ya no es válido. Solicita otro.");
    }
    // The proof was minted for the pending phase; matches() recomputes with
    // the stored phase, which is "pending" here.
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
  return adminResponse(403, "Este código ya no es válido. Solicita otro.");
}

// Both upload routes must consume a one-use grant before writing any file.
export async function requireUploadApproval(request: NextRequest, form: FormData, action: UploadAction) {
  const config = uploadMailConfig();
  const grant = request.headers.get("x-upload-approval");
  const rejected = () => adminResponse(403, "La subida necesita una nueva aprobación por correo.");
  if (!config || request.headers.get("origin") !== config.origin || !grant || !/^[a-f0-9]{64}$/.test(grant)) return rejected();
  try {
    const session = sessionId(request, config);
    const { approval, save } = await current(action, session);
    if (!approval || approval.phase !== "approved" || approval.session !== session ||
        !(approval.expires > Date.now()) || !matches(approval, grant) ||
        approval.action !== action || approval.count !== form.getAll(action === "import" ? "selection" : "photos").length ||
        approval.fingerprint !== await uploadFingerprint(action, form)) return rejected();
    await save({ ...approval, phase: "used", proof: "" });
    return null;
  } catch {
    return adminResponse(503, "No se pudo validar la subida. Solicita otro código.");
  }
}
