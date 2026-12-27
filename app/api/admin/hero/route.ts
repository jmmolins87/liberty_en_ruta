import { type NextRequest, NextResponse } from "next/server";
import { isMember, sameOrigin, sessionCookie } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";
import { saveHeroSelection, saveHeroText, saveHeroUpload, type HeroContent } from "@/lib/hero";
import { getStories } from "@/lib/stories";

function heroContent(form: FormData): HeroContent | undefined | null {
  if (!form.has("title") && !form.has("intro") && !form.has("secondary")) return undefined;
  const title = String(form.get("title") ?? "").trim().slice(0, 160);
  const intro = String(form.get("intro") ?? "").trim().slice(0, 1000);
  const secondary = String(form.get("secondary") ?? "").trim().slice(0, 1000);
  return title && intro ? { title, intro, secondary } : null;
}

function heroError(request: NextRequest, status: number, error: string) {
  // Plain browser form posts land back on the page with a danger toast;
  // fetch callers keep the JSON error.
  if ((request.headers.get("accept") ?? "").includes("text/html")) {
    return NextResponse.redirect(
      new URL("/admin/portada?error=" + encodeURIComponent(error), request.url), 303);
  }
  return adminResponse(status, error);
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return heroError(request, 403, "Origen no permitido.");
  // Demo sessions are not members: nothing is saved from the demo.
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) {
    return heroError(request, 401, "Vuelve a iniciar sesión para cambiar el contenido de portada.");
  }
  const problem = checkForm(request, 4_200_000);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  if (!form) return heroError(request, 400, "Revisa el formulario.");
  const alt = String(form.get("alt") ?? "").trim().slice(0, 300);
  const caption = String(form.get("caption") ?? "").trim().slice(0, 300) || undefined;
  const content = heroContent(form);
  if (content === null) {
    return heroError(request, 400, "El título y el texto principal de portada no pueden quedar vacíos.");
  }
  const file = form.get("photo");
  try {
    if (form.get("action") === "text") {
      if (!content) return heroError(request, 400, "Revisa el texto de portada.");
      await saveHeroText(content, caption ?? "", alt);
    } else if (file instanceof File && file.size > 0) {
      if (!alt) return heroError(request, 400, "Describe la foto de portada.");
      await saveHeroUpload(file, alt, caption, content);
    } else {
      const selected = String(form.get("selected") ?? "");
      const photo = (await getStories()).flatMap(story => story.photos)
        .find(item => item.url === selected);
      if (!photo) return heroError(request, 400, "Elige una foto publicada o sube una nueva.");
      await saveHeroSelection({
        url: photo.url, alt: alt || photo.alt, width: photo.width, height: photo.height,
        caption, content, coordinates: photo.point ?? null, metadata: photo.metadata,
      });
    }
  } catch {
    return heroError(request, 400, "No se ha podido guardar el contenido de portada. Comprueba que la foto sea JPEG, PNG, WebP o HEIC válido.");
  }
  return NextResponse.redirect(new URL("/admin/portada?guardado=1", request.url), 303);
}
