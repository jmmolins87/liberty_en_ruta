import { type NextRequest, NextResponse } from "next/server";
import { isMember, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";
import { saveHeroSelection, saveHeroUpload } from "@/lib/hero";
import { getStories } from "@/lib/stories";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  // Demo sessions are not members: nothing is saved from the demo.
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) {
    return adminResponse(401, "Vuelve a iniciar sesión para cambiar la foto de portada.");
  }
  const problem = checkForm(request, 4_200_000);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  if (!form) return adminResponse(400, "Revisa el formulario.");
  const alt = String(form.get("alt") ?? "").trim().slice(0, 300);
  const caption = String(form.get("caption") ?? "").trim().slice(0, 300) || undefined;
  const file = form.get("photo");
  try {
    if (file instanceof File && file.size > 0) {
      if (!alt) return adminResponse(400, "Describe la foto de portada.");
      await saveHeroUpload(file, alt, caption);
    } else {
      const selected = String(form.get("selected") ?? "");
      const photo = (await getStories()).flatMap(story => story.photos)
        .find(item => item.url === selected);
      if (!photo) return adminResponse(400, "Elige una foto publicada o sube una nueva.");
      await saveHeroSelection({
        url: photo.url, alt: alt || photo.alt, width: photo.width, height: photo.height,
        caption, metadata: photo.metadata,
      });
    }
  } catch {
    return adminResponse(400, "No se ha podido guardar la foto de portada. Comprueba que sea JPEG, PNG, WebP o HEIC válido.");
  }
  return NextResponse.redirect(new URL("/admin/portada?guardado=1", request.url), 303);
}
