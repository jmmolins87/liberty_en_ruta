import { NextResponse, type NextRequest } from "next/server";
import { isMember, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";
import { instagramPreview, importSelection } from "@/lib/instagram-import";
import { requireUploadApproval } from "@/lib/upload-approval";

export const maxDuration = 300;
const headers = { "Cache-Control": "private, no-store" };

function token() {
  if (process.env.NODE_ENV !== "production" || process.env.VERCEL_ENV !== "production" ||
      process.env.VERCEL !== "1" || process.env.LIBERTY_DATA_DIR || !process.env.BLOB_READ_WRITE_TOKEN ||
      !process.env.INBOX_READ_WRITE_TOKEN || process.env.INBOX_READ_WRITE_TOKEN === process.env.BLOB_READ_WRITE_TOKEN ||
      process.env.INSTAGRAM_IMPORT_ENABLED === "false") return null;
  return process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
}

export async function GET(request: NextRequest) {
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) return adminResponse(401, "Vuelve a iniciar sesión.");
  const access = token();
  if (!access) return NextResponse.json({ disabled: true }, { headers });
  try {
    return NextResponse.json(await instagramPreview(access), { headers });
  } catch {
    return adminResponse(502, "No se pudo consultar @liberty_en_ruta. Comprueba la cuenta y sus permisos.");
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) return adminResponse(401, "Vuelve a iniciar sesión.");
  const access = token();
  if (!access) return adminResponse(503, "Instagram no está conectado.");
  const problem = checkForm(request, 4096);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  const keys = form?.getAll("selection");
  if (!form || !keys?.length || keys.length > 10 || new Set(keys).size !== keys.length ||
      !keys.every((key): key is string => typeof key === "string" && /^\d{1,32}\.[a-f0-9]{64}$/.test(key))) {
    return adminResponse(400, "Revisa las historias seleccionadas.");
  }
  const denied = await requireUploadApproval(request, form, "import");
  if (denied) return denied;
  try {
    const saved = await importSelection(access, keys);
    if (!saved) return adminResponse(409, "La selección ha cambiado en Instagram. Vuelve a revisar las novedades.");
    return NextResponse.json({ saved }, { headers });
  } catch {
    return adminResponse(502, "No se pudo actualizar la web. Revisa las novedades antes de repetir.");
  }
}
