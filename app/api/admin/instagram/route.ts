import { type NextRequest, NextResponse } from "next/server";
import { isMember, sameOrigin, sessionCookie, sessionRole } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";
import {
  getInstagramAccessToken, instagramConnectConfigured,
} from "@/lib/instagram-connection";
import {
  importPublicSelection, importSelection, instagramPreview,
  publicInstagramPreview,
} from "@/lib/instagram-import";
import { instagramProfileUrl } from "@/lib/instagram-public";
import { requireUploadApproval } from "@/lib/upload-approval";

export const maxDuration = 300;

// OAuth keys are "<media id>.<version hash>"; public-check keys are
// "<shortcode>.<version hash>". Nothing else (URLs, captions, account ids)
// is ever accepted from the browser.
const selectionKey = /^(?:\d{1,32}|[\w-]{5,30})\.[a-f0-9]{64}$/;
const publicKey = /^[\w-]{5,30}\.[a-f0-9]{64}$/;
const numericKey = /^\d{1,32}\.[a-f0-9]{64}$/;

function reply(body: Record<string, unknown>) {
  return NextResponse.json(body, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

/**
 * Entering the membership panel checks @liberty_en_ruta every time. The
 * connected OAuth token is tried first (it also sees active Stories); with
 * no token, or if that check fails, the public profile check runs instead
 * so detection does not depend on the Meta app. The demo session may read
 * the same preview; importing is member-only. A blocked or rate-limited
 * public check (Instagram answers 429 to this endpoint readily) degrades to
 * `disabled + publicCheckFailed` with the profile link, never to a broken
 * panel.
 */
export async function GET(request: NextRequest) {
  const role = await sessionRole(request.cookies.get(sessionCookie.name)?.value)
    .catch(() => null);
  if (!role) return adminResponse(401, "Vuelve a iniciar sesión.");
  const connectAvailable = instagramConnectConfigured();
  if (process.env.INSTAGRAM_IMPORT_ENABLED === "false") {
    return reply({ disabled: true, importDisabled: true, connectAvailable: false });
  }
  const token = await getInstagramAccessToken().catch(() => null);
  if (token) {
    try {
      const preview = await instagramPreview(token);
      return reply({ ...preview, source: "oauth", connectAvailable });
    } catch {
      // Fall through to the public check: a stale token or a Meta outage
      // must not hide new posts that the public profile can still show.
      console.warn("La comprobación de Instagram con token falló; se prueba la pública.");
    }
  }
  try {
    const preview = await publicInstagramPreview();
    return reply({ ...preview, source: "public", connectAvailable });
  } catch {
    console.warn("La comprobación pública de Instagram no fue posible.");
    return reply({
      disabled: true, publicCheckFailed: true, connectAvailable,
      profileUrl: instagramProfileUrl,
    });
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) {
    return adminResponse(401, "Vuelve a iniciar sesión para importar.");
  }
  const problem = checkForm(request, 16_384);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  const keys = form?.getAll("selection");
  if (!form || !keys?.length || keys.length > 10 ||
      keys.some(key => typeof key !== "string" || !selectionKey.test(key)) ||
      new Set(keys).size !== keys.length) {
    return adminResponse(400, "Revisa la selección de Instagram.");
  }
  const selection = keys as string[];

  const denied = await requireUploadApproval(request, form, "import");
  if (denied) return denied;

  // Each key is revalidated against a fresh server-side preview (OAuth for
  // media-id keys, public for shortcode keys); a selection that changed
  // since the review no longer matches and must be reviewed again.
  const saved: string[] = [];
  let stale = false;
  try {
    const oauthKeys = selection.filter(key => numericKey.test(key));
    const publicKeys = selection.filter(key => publicKey.test(key) && !numericKey.test(key));
    if (oauthKeys.length) {
      const token = await getInstagramAccessToken().catch(() => null);
      const result = token ? await importSelection(token, oauthKeys) : null;
      if (result) saved.push(...result); else stale = true;
    }
    if (publicKeys.length) {
      const result = await importPublicSelection(publicKeys);
      if (result) saved.push(...result); else stale = true;
    }
  } catch {
    if (!saved.length) {
      return adminResponse(502,
        "Instagram no permitió completar la importación. Comprueba las novedades y vuelve a intentarlo.");
    }
  }
  if (stale && !saved.length) {
    return adminResponse(409,
      "La selección ha cambiado en Instagram. Comprueba las novedades y revísala de nuevo.");
  }
  return reply({ saved });
}
