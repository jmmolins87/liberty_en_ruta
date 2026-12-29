import { memberEmail } from "@/lib/admin-auth";
import { provision, testPassword } from "@/test-support/member";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/admin/instagram/route";
import publications from "@/content/instagram-stories.json";
import { sessionCookie, signIn } from "@/lib/admin-auth";
import { getStories } from "@/lib/stories";
import { approve } from "@/test-support/upload";

vi.mock("next/server", async original => ({
  ...await original<typeof import("next/server")>(), connection: async () => {},
}));
import type { FakeObjectStorage } from "@/test-support/fake-object-storage";
const fake = vi.hoisted(() => ({ current: null as unknown as FakeObjectStorage }));
vi.mock("@/lib/object-storage", async () => {
  const { createFakeObjectStorage } = await import("@/test-support/fake-object-storage");
  fake.current = createFakeObjectStorage();
  return fake.current;
});
const blob = { get put() { return fake.current.putObject; },
  get list() { return fake.current.listObjects; } };

const url = "https://viaje.test/api/admin/instagram";
const origin = new URL(url).origin;
const store = "https://test.supabase.co/storage/v1/object/public/liberty-public/";

const photos: string[] = [];
const photo = await sharp({ create: { width: 40, height: 45, channels: 3, background: "green" } }).png().toBuffer();
// Fixtures must sit after the import baseline (the 2026-12-22 Navidad hero
// photo, which is not a story) or the preview correctly filters them out.
const fixtureDate = new Date(Math.max(
  Date.parse("2026-12-22T04:18:45.000Z"),
  ...publications.map(post => Date.parse(post.publishedAt)),
) + 24 * 60 * 60_000);
const timestamp = fixtureDate.toISOString().replace(".000Z", "+0000");
const image = (id: string) => ({ id, timestamp, media_type: "IMAGE", media_url: "https://scontent.cdninstagram.com/" + id });
let cookie: string;
let caption: string;
let album: ReturnType<typeof image>[];
let username: string;

beforeEach(async () => {
  fake.current.__reset();
  photos.length = 0;
  username = "Liberty_en_ruta";
  caption = "Pasamos por el puerto.";
  album = [image("23"), image("24")];
  const user = memberEmail;
  const password = testPassword;
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("LIBERTY_DATA_DIR", undefined);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  vi.stubEnv("ADMIN_SITE_URL", origin);
  vi.stubEnv("ADMIN_MAIL_FROM", "sender@example.test");
  vi.stubEnv("ADMIN_RECOVERY_EMAIL", memberEmail);
  vi.stubEnv("RESEND_API_KEY", randomUUID());
vi.stubEnv("LIBERTY_SUPABASE_URL", "https://test.supabase.co");
  vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "sb_secret_test");
  vi.stubEnv("INSTAGRAM_ACCESS_TOKEN", randomUUID());
  vi.stubEnv("INSTAGRAM_IMPORT_ENABLED", "true");
  vi.clearAllMocks();
  fake.current.__buckets.private.set("instagram-sent/15.json", JSON.stringify({ slug: "ya-enviada-desde-la-web" }));
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const target = new URL(input);
    if (input.startsWith(store)) return new Response(fake.current.__buckets.public.get(input.slice(store.length)) as string);
    if (target.hostname === "scontent.cdninstagram.com") {
      expect(init?.redirect).toBe("error");
      expect(init?.headers).toBeUndefined();
      photos.push(target.pathname);
      return new Response(new Uint8Array(photo), { headers: { "content-type": "image/png" } });
    }
    if (target.hostname === "www.instagram.com") {
      // Public-profile fallback, used when the OAuth check fails: it must
      // not carry cookies and here it simply has nothing new to offer.
      expect(target.pathname).toBe("/api/v1/users/web_profile_info/");
      expect(JSON.stringify(init?.headers)).not.toContain("cookie");
      return Response.json({ data: { user: {
        username: "liberty_en_ruta", is_private: false,
        edge_owner_to_timeline_media: { page_info: { has_next_page: false }, edges: [] },
      } } });
    }
    expect(target.hostname).toBe("graph.instagram.com");
    expect(init?.method).toBe("GET");
    if (target.pathname.endsWith("/me")) return Response.json({ user_id: "55", username });
    if (target.pathname.endsWith("/55/stories")) return Response.json({ data: [
      image("11"), { ...image("12"), media_type: "VIDEO" }, { ...image("13"), media_url: "http://localhost/internal" },
      image("15"),
    ] });
    if (!target.searchParams.has("after")) return Response.json({ data: [
      { ...image("17"), permalink: "https://www.instagram.com/p/DhB0a7ngH1n/" },
    ], paging: { next: "https://other.test/", cursors: { after: "more" } } });
    return Response.json({ data: [
      { id: "22", timestamp, caption, media_type: "CAROUSEL_ALBUM", permalink: "https://www.instagram.com/p/Nueva/",
        children: { data: album } },
    ] });
  });
  await provision();
  vi.clearAllMocks();
  cookie = sessionCookie.name + "=" + await signIn(user, password);
});

afterEach(() => vi.unstubAllGlobals());

async function preview() {
  const result = await GET(new NextRequest(url, { headers: { cookie } }));
  expect(result.headers.get("cache-control")).toContain("no-store");
  return result.json();
}

async function submit(keys: string[], confirmed = true, source = origin) {
  const body = new FormData();
  for (const key of keys) body.append("selection", key);
  const request = new NextRequest(url, { method: "POST", headers: { origin: source, cookie }, body });
  request.headers.set("content-length", String((await request.clone().arrayBuffer()).byteLength));
  if (confirmed) await approve(request, body, "import");
  return POST(request);
}

it("importa todas las imágenes de un álbum completo de más de diez fotos", async () => {
  album = Array.from({ length: 12 }, (_, i) => image(String(30 + i)));
  const { items } = await preview();
  const post = items.find((item: { kind: string }) => item.kind === "Publicación");
  expect(post?.images).toEqual(album.map(item => item.media_url));
  expect(await (await submit([post.key])).json()).toEqual({ saved: [post.key] });
  const saved = (await getStories()).find(item => item.source === "https://www.instagram.com/p/Nueva/");
  expect(saved?.photos).toHaveLength(album.length);
  expect(photos).toEqual(album.map(item => "/" + item.id));
});

it("revisa sin escribir y solo importa las imágenes confirmadas, una vez y en orden", async () => {
  const { items, skipped } = await preview();
  expect(items.map((item: { kind: string }) => item.kind)).toEqual(["Story", "Publicación"]);
  expect(skipped).toBe(2);
  expect(blob.put).not.toHaveBeenCalled();
  expect(photos).toEqual([]);
  const keys = [items[1].key];
  expect((await submit(keys, false)).status).toBe(403);
  expect((await submit(keys, false, "https://otra.test")).status).toBe(403);
  expect(photos).toEqual([]);
  expect(await (await submit(keys)).json()).toEqual({ saved: keys });
  expect(photos).toEqual(["/23", "/24"]);
  const story = (await getStories()).find(item => item.source === "https://www.instagram.com/p/Nueva/");
  expect(story).toMatchObject({ summary: caption, location: null, coordinates: null });
  expect(story?.photos).toHaveLength(2);
  expect((await preview()).items).toEqual([items[0]]);
  expect((await submit(keys)).status).toBe(409);
  expect(photos).toEqual(["/23", "/24"]);
});

it("rechaza toda la selección cuando ha cambiado el texto desde la revisión", async () => {
  const { items } = await preview();
  caption = "Relato modificado";
  expect((await submit([items[0].key, items[1].key])).status).toBe(409);
  expect(photos).toEqual([]);
});

it("exige sesión y cuenta correcta y no consulta Instagram en Preview", async () => {
  expect((await GET(new NextRequest(url))).status).toBe(401);
  vi.stubEnv("VERCEL_ENV", "preview");
  expect((await GET(new NextRequest(url, { headers: { cookie } }))).status).toBe(401);
  expect(blob.list).not.toHaveBeenCalled();
  vi.stubEnv("VERCEL_ENV", "production");
  username = "otro";
  // A token for the wrong account offers nothing from that account: the
  // route degrades to the public check instead of failing the panel.
  const wrongAccount = await GET(new NextRequest(url, { headers: { cookie } }));
  expect(wrongAccount.status).toBe(200);
  await expect(wrongAccount.json()).resolves.toMatchObject({ source: "public", items: [] });
  expect(blob.put).not.toHaveBeenCalled();
});

it("conserva una Story activa como historia editable sin inventar ubicación ni enlace permanente", async () => {
  const { items } = await preview();
  const keys = [items[0].key];
  expect(await (await submit(keys)).json()).toEqual({ saved: keys });
  const story = (await getStories()).find(item => item.slug.startsWith("instagram-11-"));
  expect(story).toMatchObject({
    source: "", publishedAt: fixtureDate.toISOString(),
    location: null, region: null, coordinates: null,
    photos: [{ width: 40, height: 45 }],
  });
  expect(photos).toEqual(["/11"]);
  expect((await preview()).items).toEqual([items[1]]);
});
