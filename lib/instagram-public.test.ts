import { afterEach, expect, it, vi } from "vitest";
import publications from "@/content/instagram-stories.json";
import {
  fetchPublicProfile, publicCandidates, publicSlug,
  resetPublicInstagramCache, type PublicProfile,
} from "@/lib/instagram-public";

const baseline = Date.parse("2026-12-01T00:00:00Z");
const empty = { existing: new Set<string>(), links: new Set<string>(), known: new Set<string>() };

function profile(edges: unknown[], hasNext = false): PublicProfile {
  return {
    data: {
      user: {
        username: "liberty_en_ruta",
        is_private: false,
        edge_owner_to_timeline_media: {
          page_info: { has_next_page: hasNext },
          edges: edges as PublicProfile["data"]["user"]["edge_owner_to_timeline_media"]["edges"],
        },
      },
    },
  };
}

function post(overrides: Record<string, unknown> = {}) {
  return {
    node: {
      id: "17900000000000001",
      shortcode: "DhQCTPSDlBe",
      taken_at_timestamp: Date.parse("2026-12-22T12:00:00Z") / 1000,
      display_url: "https://scontent.cdninstagram.com/v/t51/foto.jpg?oh=abc",
      is_video: false,
      edge_media_to_caption: {
        edges: [{ node: { text: "Atardecer en la ruta\nSegunda línea" } }],
      },
      ...overrides,
    },
  };
}

afterEach(() => {
  resetPublicInstagramCache();
  vi.unstubAllGlobals();
});

it("detecta la publicación del 2026-12-22 que no está en la web", () => {
  const { items, skipped, truncated } = publicCandidates(profile([post()]), empty, baseline);
  expect(skipped).toBe(0);
  expect(truncated).toBe(false);
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({
    kind: "Publicación",
    title: "Atardecer en la ruta",
    publishedAt: "2026-12-22T12:00:00.000Z",
    source: "https://www.instagram.com/p/DhQCTPSDlBe/",
    images: ["https://scontent.cdninstagram.com/v/t51/foto.jpg?oh=abc"],
  });
  expect(items[0].key).toMatch(/^DhQCTPSDlBe\.[a-f0-9]{64}$/);
  // The slug is stable per shortcode and keeps the imported-record shape.
  expect(publicSlug("DhQCTPSDlBe")).toMatch(/^instagram-\d+-[a-f0-9]{8}$/);
  expect(publicSlug("DhQCTPSDlBe")).toBe(publicSlug("DhQCTPSDlBe"));
});

it("no ofrece publicaciones ya importadas, anteriores al catálogo o enviadas desde la web", () => {
  const linked = publicCandidates(profile([post()]), {
    ...empty, links: new Set(["https://www.instagram.com/p/DhQCTPSDlBe/"]),
  }, baseline);
  expect(linked.items).toEqual([]);
  const slugged = publicCandidates(profile([post()]), {
    ...empty, existing: new Set([publicSlug("DhQCTPSDlBe")]),
  }, baseline);
  expect(slugged.items).toEqual([]);
  const sent = publicCandidates(profile([post()]), {
    ...empty, known: new Set(["17900000000000001"]),
  }, baseline);
  expect(sent.items).toEqual([]);
  const old = publicCandidates(
    profile([post()]), empty, Date.parse("2026-12-23T00:00:00Z"));
  expect(old.items).toEqual([]);
});

it("no reofrece la foto de Navidad del 2026-12-22: es la portada, no una historia", () => {
  expect(publications.some(post => post.slug === "feliz-navidad-y-feliz-2027")).toBe(false);
  expect(publications[0].slug).toBe("orihuela-del-tremedal");
  const { items } = publicCandidates(profile([post()]), {
    ...empty, links: new Set(["https://www.instagram.com/p/DhQCTPSDlBe/"]),
  }, Date.parse("2026-12-22T04:18:45.000Z"));
  expect(items).toEqual([]);
});

it("importa carruseles completos y omite vídeos, CDN no válidos y álbumes de más de 20", () => {
  const carousel = post({
    shortcode: "Carrusel1A",
    edge_sidecar_to_children: {
      edges: [1, 2].map(n => ({
        node: {
          id: "1790000000000000" + n,
          display_url: "https://scontent.fbcdn.net/v/foto" + n + ".jpg",
          is_video: false,
        },
      })),
    },
  });
  const video = post({ shortcode: "Video12345", is_video: true });
  const foreign = post({
    shortcode: "Externa123",
    display_url: "https://example.com/foto.jpg",
  });
  const withPort = post({
    shortcode: "Puerto1234",
    display_url: "https://scontent.cdninstagram.com:8443/foto.jpg",
  });
  const huge = post({
    shortcode: "Grande1234",
    edge_sidecar_to_children: {
      edges: Array.from({ length: 21 }, (_, n) => ({
        node: {
          id: "179000000000001" + String(n).padStart(2, "0"),
          display_url: "https://scontent.cdninstagram.com/v/f" + n + ".jpg",
          is_video: false,
        },
      })),
    },
  });
  const { items, skipped } = publicCandidates(
    profile([carousel, video, foreign, withPort, huge]), empty, baseline);
  expect(items).toHaveLength(1);
  expect(items[0].images).toHaveLength(2);
  expect(skipped).toBe(4);
});

it("marca truncado si la primera página sigue por encima del catálogo inicial", () => {
  expect(publicCandidates(profile([post()], true), empty, baseline).truncated).toBe(true);
  expect(publicCandidates(profile([post()], true), empty,
    Date.parse("2026-12-23T00:00:00Z")).truncated).toBe(false);
});

it("prueba el host móvil si www da 429, cachea el fallo 5 minutos y la respuesta correcta 60 segundos", async () => {
  const now = Date.now();
  const blocked = vi.fn(async () => new Response("rate limited", { status: 429 }));
  await expect(fetchPublicProfile(now, blocked as typeof fetch)).rejects.toThrow(/429/);
  await expect(fetchPublicProfile(now + 30_000, blocked as typeof fetch)).rejects.toThrow(/429/);
  expect(blocked).toHaveBeenCalledTimes(2);

  const ok = vi.fn(async () => Response.json(profile([post()])));
  const payload = await fetchPublicProfile(now + 301_000, ok as typeof fetch);
  expect(payload.data.user.username).toBe("liberty_en_ruta");
  await fetchPublicProfile(now + 330_000, ok as typeof fetch);
  expect(ok).toHaveBeenCalledTimes(1);
  const [url, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toContain("web_profile_info/?username=liberty_en_ruta");
  expect(init.headers).toMatchObject({ "x-ig-app-id": "936619743392459" });
  expect(JSON.stringify(init.headers)).not.toContain("cookie");
});

it("elige la variante completa sin recorte del embed de Instagram", async () => {
  const { uncroppedEmbedCandidate } = await import("@/lib/instagram-public");
  const html = [
    "https://scontent.cdninstagram.com/v/t51/123_n.jpg?stp=c241.0.723.723a_dst-jpg_e35_s640x640&oh=a 640w",
    "https://scontent.cdninstagram.com/v/t51/123_n.jpg?stp=dst-jpg_e35_p1080x1080&oh=b 1080w",
    "https://scontent.cdninstagram.com/v/t51/123_n.jpg?stp=dst-jpg_e35_tt6&oh=c 1206w",
    "https://scontent.cdninstagram.com/v/t51/999_n.jpg?stp=dst-jpg_e35_tt6&oh=d 1206w",
  ].join(",");
  expect(uncroppedEmbedCandidate(html, "123_n.jpg")).toContain("stp=dst-jpg_e35_tt6");
  expect(uncroppedEmbedCandidate(html, "123_n.jpg")).toContain("oh=c");
  expect(uncroppedEmbedCandidate("", "123_n.jpg")).toBeNull();
});

it("resuelve la URL completa desde el embed y degrada a la original si falla", async () => {
  const { uncroppedInstagramUrl } = await import("@/lib/instagram-public");
  const cropped = "https://scontent.cdninstagram.com/v/t51/123_n.jpg?stp=c241.0.723.723a_dst-jpg_e35_s640x640&oh=a";
  const full = "https://scontent.cdninstagram.com/v/t51/123_n.jpg?stp=dst-jpg_e35_tt6&oh=c";
  vi.stubGlobal("fetch", vi.fn(async () => new Response(full, { status: 200 })));
  await expect(uncroppedInstagramUrl(cropped, "DhQCTPSDlBe")).resolves.toBe(full);
  await expect(uncroppedInstagramUrl(full, "DhQCTPSDlBe")).resolves.toBe(full);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 429 })));
  await expect(uncroppedInstagramUrl(cropped, "DhQCTPSDlBe")).resolves.toBe(cropped);
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("red"); }));
  await expect(uncroppedInstagramUrl(cropped, "DhQCTPSDlBe")).resolves.toBe(cropped);
  vi.unstubAllGlobals();
});

it("si www da 429 pero el host móvil responde, trae las historias", async () => {
  const { resetPublicInstagramCache } = await import("@/lib/instagram-public");
  resetPublicInstagramCache();
  const impl = vi.fn(async (url: string) => url.startsWith("https://www.")
    ? new Response("rate limited", { status: 429 })
    : Response.json(profile([post()])));
  const payload = await fetchPublicProfile(Date.now(), impl as unknown as typeof fetch);
  expect(payload.data.user.username).toBe("liberty_en_ruta");
  expect(impl).toHaveBeenCalledTimes(2);
});
