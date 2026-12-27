import { type NextRequest, NextResponse } from "next/server";
import { isMember, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";
import { clearStoryInstagramDirty } from "@/lib/instagram-sync";
import { deleteStory, StoryError } from "@/lib/stories";

/**
 * Deletes a story from the web after the member confirmed it in the panel.
 * Instagram is never deleted here: the Instagram Login API cannot delete
 * media, so the panel asks explicitly and guides the member to remove it
 * in the Instagram app if they choose to.
 */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) {
    return adminResponse(401, "Vuelve a iniciar sesión para borrar historias.");
  }
  const problem = checkForm(request, 16_384);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  const slug = form?.get("slug");
  const version = form?.get("version");
  if (!form || typeof slug !== "string" || typeof version !== "string" ||
      !/^[a-f0-9]{64}$/.test(version)) {
    return adminResponse(400, "Revisa la historia que quieres borrar.");
  }
  try {
    const result = await deleteStory(slug, version);
    await clearStoryInstagramDirty(slug);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof StoryError) return adminResponse(error.status, error.message);
    return adminResponse(500, "No se ha podido borrar la historia. Inténtalo de nuevo.");
  }
}
