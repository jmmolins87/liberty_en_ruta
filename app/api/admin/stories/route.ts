import { type NextRequest, NextResponse } from "next/server";
import { isMember, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { requireUploadApproval } from "@/lib/upload-approval";
import { adminResponse, checkForm } from "@/lib/admin-response";
import { readStory } from "@/lib/admin-story";
import { instagramDestination, publishToInstagram } from "@/lib/instagram-publish";
import { createStory, StoryError } from "@/lib/stories";

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) {
    return adminResponse(401, "Vuelve a iniciar sesión para publicar.");
  }
  const problem = checkForm(request, 4_200_000);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  const input = form && readStory(form);
  if (!form || !input) return adminResponse(400, "Revisa los campos, las coordenadas y las descripciones de las fotos.");

  const denied = await requireUploadApproval(request, form, "create");
  if (denied) return denied;

  try {
    await createStory(input.story, input.photos);
  } catch (error) {
    if (error instanceof StoryError) return adminResponse(error.status, error.message);
    return adminResponse(500, "No se ha podido publicar. Comprueba las fotos y vuelve a intentarlo.");
  }

  const instagram = form.get("publishToInstagram") === await instagramDestination()
    ? await publishToInstagram(input.story, input.photos)
    : "disabled";
  return NextResponse.json({ slug: input.story.slug, instagram }, {
    status: 201, headers: { "Cache-Control": "private, no-store" },
  });
}
