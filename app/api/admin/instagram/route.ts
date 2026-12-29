import { type NextRequest, NextResponse } from "next/server";
import { isMember, sameOrigin, sessionCookie, sessionRole } from "@/lib/admin-auth";
import { adminResponse, checkForm } from "@/lib/admin-response";
import {
  disconnectInstagram, getInstagramAccessToken, instagramConnectConfigured,
} from "@/lib/instagram-connection";
import {
  importLinkSelection, importPublicSelection, importSelection,
  instagramLinkPreview, instagramPreview, publicInstagramPreview,
} from "@/lib/instagram-import";
import { parseInstagramPostLink } from "@/lib/instagram-link";
import { instagramDestination } from "@/lib/instagram-publish";
import { instagramProfileUrl } from "@/lib/instagram-public";
import {
  clearStoryInstagramDirty, outgoingInstagramReview, publishExistingHero, publishExistingStory,
} from "@/lib/instagram-sync";
import { getStories } from "@/lib/stories";
import { requireUploadApproval } from "@/lib/upload-approval";

export const maxDuration = 300;

// OAuth keys are "<media id>.<version hash>"; public-check keys are
// "<shortcode>.<version hash>". Nothing else (URLs, captions, account ids)
// is ever accepted from the browser.
const selectionKey = /^(?:\d{1,32}|[\w-]{5,30})\.[a-f0-9]{64}$/;
const publicKey = /^[\w-]{5,30}\.[a-f0-9]{64}$/;
const numericKey = /^\d{1,32}\.[a-f0-9]{64}$/;
const storySlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function reply(body: Record<string, unknown>) {
  return NextResponse.json(body, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

/**
 * Outgoing half of the review: web stories Instagram does not have yet,
 * plus whether publishing there is currently possible. A failure here is
 * reported as `outgoingError` and never hides the incoming check, and the
 * panel explains it without blocking the rest of the private area.
 */
async function syncState(token: string | null) {
  const destination = await instagramDestination().catch(() => "disabled" as const);
  try {
    return {
      connected: Boolean(token),
      destination,
      outgoing: await outgoingInstagramReview(),
      outgoingError: false,
    };
  } catch {
    console.warn("No se pudo revisar qué historias web faltan en Instagram.");
    return { connected: Boolean(token), destination, outgoing: [], outgoingError: true };
  }
}

/**
 * Entering any private page checks synchronization in both directions,
 * every time: Instagram -> web (the connected OAuth token first, since it
 * also sees active Stories; with no token, or if that check fails, the
 * public profile check, so detection does not depend on the Meta app) and
 * web -> Instagram (stories created on the web with no confirmed
 * publication recorded). The demo session may read the same review;
 * importing and publishing are member-only and always need the member's
 * explicit confirmation in the panel. A blocked or rate-limited public
 * check (Instagram answers 429 to this endpoint readily) degrades to
 * `disabled + publicCheckFailed` with the profile link, never to a broken
 * panel, and the outgoing review still rides along.
 */
export async function GET(request: NextRequest) {
  const role = await sessionRole(request.cookies.get(sessionCookie.name)?.value)
    .catch(() => null);
  if (!role) return adminResponse(401, "Vuelve a iniciar sesión.");
  const connectAvailable = instagramConnectConfigured();
  const token = await getInstagramAccessToken().catch(() => null);
  const sync = await syncState(token);
  if (process.env.INSTAGRAM_IMPORT_ENABLED === "false") {
    return reply({ disabled: true, importDisabled: true, connectAvailable, ...sync });
  }
  if (token) {
    try {
      const preview = await instagramPreview(token);
      return reply({ ...preview, source: "oauth", connectAvailable, ...sync });
    } catch {
      // Fall through to the public check: a stale token or a Meta outage
      // must not hide new posts that the public profile can still show.
      console.warn("La comprobación de Instagram con token falló; se prueba la pública.");
    }
  }
  try {
    const preview = await publicInstagramPreview(request.nextUrl.searchParams.get("force") === "1");
    return reply({ ...preview, source: "public", connectAvailable, ...sync });
  } catch {
    console.warn("La comprobación pública de Instagram no fue posible.");
    return reply({
      disabled: true, publicCheckFailed: true, connectAvailable,
      profileUrl: instagramProfileUrl, ...sync,
    });
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return adminResponse(403, "Origen no permitido.");
  if (!await isMember(request.cookies.get(sessionCookie.name)?.value)) {
    return adminResponse(401, "Vuelve a iniciar sesión para sincronizar Instagram.");
  }
  const problem = checkForm(request, 16_384);
  if (problem) return problem;
  const form = await request.formData().catch(() => null);
  if (form?.get("action") === "disconnect") {
    await disconnectInstagram();
    return reply({ connected: false });
  }
  if (form?.get("action") === "link-preview") {
    // Simple path with no Instagram credentials: the member pastes the
    // post link, the server reads its public embed page and returns a
    // preview. Nothing is imported until she confirms the selection.
    const link = form.get("link");
    const shortcode = typeof link === "string" ? parseInstagramPostLink(link) : null;
    if (!shortcode) {
      return adminResponse(400,
        "Pega el enlace de una publicación de Instagram, por ejemplo https://www.instagram.com/p/…/");
    }
    const item = await instagramLinkPreview(shortcode).catch(() => null);
    if (!item) {
      return adminResponse(502,
        "No se pudo leer esa publicación de @liberty_en_ruta, es un vídeo o ya está en la web. Revisa el enlace e inténtalo de nuevo.");
    }
    return reply({ items: [item], skipped: 0, truncated: false, source: "link" });
  }
  const keys = form?.getAll("selection") ?? [];
  const publish = form?.getAll("publish") ?? [];
  if (!form || Boolean(keys.length) === Boolean(publish.length)) {
    return adminResponse(400, "Revisa la selección de Instagram.");
  }
  if (publish.length) return publishSelection(publish);
  if (keys.length > 10 ||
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
      // The public profile check is often rate-limited in production; the
      // per-post embed page is not, so link selections import through it.
      const result = await importPublicSelection(publicKeys)
        .catch(() => null) ?? await importLinkSelection(publicKeys);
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

/**
 * Web -> Instagram, only after the member selected the stories and pressed
 * publish in the sync review. No upload-approval code is requested: no new
 * photos enter the web, and the explicit panel confirmation is the OK.
 * Each slug is revalidated against a fresh pending review, so a story
 * already synchronized (or one that came from Instagram) is reported as
 * already-synced instead of being published again.
 */
async function publishSelection(publish: FormDataEntryValue[]) {
  if (publish.length > 3 ||
      publish.some(slug => typeof slug !== "string" || slug.length > 100 || !storySlug.test(slug)) ||
      new Set(publish).size !== publish.length) {
    return adminResponse(400, "Revisa las historias elegidas para Instagram (máximo tres por envío).");
  }
  const destination = await instagramDestination().catch(() => "disabled" as const);
  if (destination === "disabled") {
    return adminResponse(409,
      "Instagram no está conectado o la publicación está desactivada. No se ha publicado nada; conecta @liberty_en_ruta y vuelve a comprobar la sincronización.");
  }
  let pending: Set<string>;
  let catalog;
  try {
    const [review, stories] = await Promise.all([outgoingInstagramReview(), getStories()]);
    pending = new Set(review.map(story => story.slug));
    catalog = new Map(stories.map(story => [story.slug, story]));
  } catch {
    return adminResponse(502,
      "No se pudo comprobar qué historias faltan en Instagram. No se ha publicado nada; vuelve a comprobar la sincronización.");
  }
  const results: { slug: string; result: string }[] = [];
  for (const slug of publish as string[]) {
    const story = catalog.get(slug);
    if (!pending.has(slug) || (!story && !slug.startsWith("portada-"))) {
      results.push({ slug, result: "already-synced" });
      continue;
    }
    const result = await (story
      ? publishExistingStory(story, destination)
      : publishExistingHero(slug, destination)).catch(() => "failed" as const);
    if (result === "stories" || result === "published" || result === "already-synced") {
      await clearStoryInstagramDirty(slug);
    }
    results.push({ slug, result });
    // A wrong account will not fix itself for the next story either.
    if (result === "wrong-account" || result === "disabled") break;
  }
  return reply({ results });
}
