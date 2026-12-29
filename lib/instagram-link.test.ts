import { expect, it } from "vitest";
import { parseInstagramEmbed, parseInstagramPostLink } from "@/lib/instagram-link";

const embed = (owner = "liberty_en_ruta", extra = "") => `
<html><body><script>
{\\"owner\\":{\\"id\\":\\"80280768706\\",\\"username\\":\\"${owner}\\"},
\\"edge_media_to_caption\\":{\\"edges\\":[{\\"node\\":{\\"text\\":\\"Ruta de hoy\\\\nSegunda línea\\"}}]},
\\"edge_sidecar_to_children\\":{\\"edges\\":[
{\\"node\\":{\\"id\\":\\"1\\",\\"is_video\\":false,\\"display_url\\":\\"https:\\\\/\\\\/scontent.cdninstagram.com\\\\/v\\\\/foto1.jpg?stp=dst-jpegr_e35_tt6&oh=a\\"}},
{\\"node\\":{\\"id\\":\\"2\\",\\"is_video\\":false,\\"display_url\\":\\"https:\\\\/\\\\/scontent.cdninstagram.com\\\\/v\\\\/foto2.jpg?stp=dst-jpegr_e35_tt6&oh=b\\"}}
]}${extra}}
</script></body></html>`;

it("acepta enlaces de publicación de Instagram y rechaza otros", () => {
  expect(parseInstagramPostLink("https://www.instagram.com/p/DhhxHhWgDhz/"))
    .toBe("DhhxHhWgDhz");
  expect(parseInstagramPostLink("https://instagram.com/liberty_en_ruta/p/DhhxHhWgDhz/?igsh=x"))
    .toBe("DhhxHhWgDhz");
  expect(parseInstagramPostLink("https://www.instagram.com/reel/DhhxHhWgDhz/")).toBeNull();
  expect(parseInstagramPostLink("https://example.com/p/DhhxHhWgDhz/")).toBeNull();
  expect(parseInstagramPostLink("")).toBeNull();
});

it("convierte el embed público en candidato sin credenciales", () => {
  const item = parseInstagramEmbed(embed(), "DhhxHhWgDhz", new Date("2026-12-29T12:00:00Z"));
  expect(item).toMatchObject({
    kind: "Publicación",
    title: "Ruta de hoy",
    source: "https://www.instagram.com/p/DhhxHhWgDhz/",
  });
  expect(item?.images).toHaveLength(2);
  expect(item?.key).toMatch(/^DhhxHhWgDhz\.[a-f0-9]{64}$/);
  // Same content on another day keeps the approval key.
  const later = parseInstagramEmbed(embed(), "DhhxHhWgDhz", new Date("2026-12-30T12:00:00Z"));
  expect(later?.key).toBe(item?.key);
});

it("rechaza otra cuenta y vídeos", () => {
  expect(parseInstagramEmbed(embed("otra_cuenta"), "DhhxHhWgDhz")).toBeNull();
  expect(parseInstagramEmbed(embed("liberty_en_ruta", ',\\"is_video\\":true'), "DhhxHhWgDhz"))
    .toBeNull();
});
