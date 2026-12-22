import type { NextRequest } from "next/server";
import { isMember, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { requireUploadApproval } from "@/lib/upload-approval";
import { adminResponse, checkForm } from "@/lib/admin-response";
import { readEdit } from "@/lib/admin-story";
import { saveStoryEdit, StoryError } from "@/lib/stories";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) {
    return adminResponse(401, "Vuelve a iniciar sesión para guardar.");
  }
  const problem = checkForm(request, 4_200_000);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  const input = form && readEdit(form);
  if (!form || !input) return adminResponse(400, "Revisa las fechas, los textos, las coordenadas y las fotos.");

  if (input.photos.length) {
    const denied = await requireUploadApproval(request, form, "edit");
    if (denied) return denied;
  }

  try {
    await saveStoryEdit(input);
    return adminResponse(200);
  } catch (error) {
    if (error instanceof StoryError) return adminResponse(error.status, error.message);
    return adminResponse(500, "No se han podido guardar los cambios. Inténtalo de nuevo.");
  }
}
