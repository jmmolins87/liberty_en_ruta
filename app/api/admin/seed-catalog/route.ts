// TEMPORARY one-shot seeding endpoint for the Supabase migration.
// Inert (404) unless LIBERTY_SEED_TOKEN is set in the environment and the
// caller presents it. Remove this route and the env var after seeding.
import { createHash, timingSafeEqual } from "node:crypto";
import publications from "@/content/instagram-stories.json";
import { fetchPublicProfile } from "@/lib/instagram-public";
import { publicKeyFromUrl, putObject } from "@/lib/object-storage";
import { createStory, deleteStory, getStories, saveStoryEdit, storyVersion } from "@/lib/stories";

export const maxDuration = 300;

function authorized(request: Request) {
  const token = process.env.LIBERTY_SEED_TOKEN?.trim();
  const given = request.headers.get("x-seed-token") ?? "";
  if (!token || token.length < 32 || given.length !== token.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(token));
}

export async function POST(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 404 });
  try { return await seed(); } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) },
      { status: 500 });
  }
}

async function seed() {
  const profile = await fetchPublicProfile();
  const byShortcode = new Map<string, string[]>();
  for (const { node } of profile.data.user.edge_owner_to_timeline_media.edges) {
    const children = node.edge_sidecar_to_children?.edges.map(edge => edge.node);
    const assets = children?.length ? children : [node];
    byShortcode.set(node.shortcode,
      assets.map(asset => asset.display_url ?? ""));
  }
  let uploaded = 0, shaMatch = 0, shaDiff = 0;
  const missing: string[] = [];
  for (const story of publications) {
    const code = /\/p\/([\w-]+)\//.exec(story.source)?.[1] ?? "";
    const urls = byShortcode.get(code);
    if (!urls || urls.length !== story.photos.length) { missing.push(code); continue; }
    for (const [index, photo] of story.photos.entries()) {
      const key = publicKeyFromUrl(photo.url);
      if (!key) { missing.push(code + ":" + index); continue; }
      const response = await fetch(urls[index], { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) { missing.push(code + ":" + index); continue; }
      const bytes = Buffer.from(await response.arrayBuffer());
      const sha = createHash("sha256").update(bytes).digest("hex");
      if (sha === photo.sha256) shaMatch++; else shaDiff++;
      await putObject("public", key, bytes, "image/jpeg",
        { upsert: true, cacheControl: "31536000, immutable" });
      uploaded++;
    }
  }
  // Disposable admin CRUD proof against the real storage.
  const slug = "prueba-crud-desechable-" + Date.now();
  const jpeg = Buffer.from(
    "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==",
    "base64");
  await createStory({
    slug, title: "Prueba CRUD desechable", summary: "Prueba desechable de migración.",
    publishedAt: new Date().toISOString(), location: "Madrid", region: "Madrid",
    coordinates: null,
  }, [{ file: new File([new Uint8Array(jpeg)], "prueba.jpg", { type: "image/jpeg" }), alt: "Prueba" }]);
  const created = (await getStories()).find(story => story.slug === slug);
  if (!created) throw new Error("CRUD create not visible");
  await saveStoryEdit({
    slug, version: storyVersion(created), title: "Prueba CRUD editada",
    summary: created.summary, location: "Madrid", region: "Madrid",
    coordinates: null, photos: [], photoIds: ["0"], descriptions: ["Prueba editada"],
    points: [null], startDate: "", endDate: "",
  } as unknown as Parameters<typeof saveStoryEdit>[0]);
  const edited = (await getStories()).find(story => story.slug === slug);
  await deleteStory(slug, edited ? storyVersion(edited) : undefined);
  const after = await getStories();
  return Response.json({
    stories: publications.length, uploaded, shaMatch, shaDiff, missing,
    crud: { created: true, edited: edited?.title === "Prueba CRUD editada",
      deleted: !after.some(story => story.slug === slug) },
    catalogAfter: after.length,
  });
}
