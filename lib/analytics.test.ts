import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { loadAnalytics, madridDay, publicPath, recordAnalytics, sampleAnalytics, summarizeAnalytics, type AnalyticsEvent } from "@/lib/analytics";

const events: AnalyticsEvent[] = [
  { day: "2026-12-26", type: "pageview", path: "/", visit: true, referrer: "instagram", device: "movil" },
  { day: "2026-12-26", type: "pageview", path: "/historias/ori-huela", device: "movil" },
  { day: "2026-12-25", type: "pageview", path: "/", visit: true, referrer: "directo", device: "ordenador" },
  { day: "2026-12-26", type: "click", path: "/", kind: "historia", target: "ori-huela" },
  { day: "2026-12-26", type: "click", path: "/", kind: "instagram" },
];

describe("estadísticas agregadas", () => {
  it("resume visitas, páginas y clics sin identificadores", () => {
    const summary = summarizeAnalytics(events, 7, "2026-12-26");
    expect(summary).toMatchObject({ visits: 2, pageviews: 3, clicks: 2, clickRate: 67 });
    expect(summary.topPages[0]).toEqual({ name: "/", count: 2 });
    expect(summary.topStories).toEqual([{ name: "ori-huela", count: 1 }]);
    expect(summary.series).toHaveLength(7);
    expect(summary.series.at(-1)).toEqual({ day: "2026-12-26", views: 2, clicks: 2 });
  });
  it("registra y lee recuentos agregados en el almacén privado local", async () => {
    vi.stubEnv("LIBERTY_DATA_DIR", await mkdtemp(path.join(tmpdir(), "liberty-analytics-")));
    vi.stubEnv("INBOX_READ_WRITE_TOKEN", "");
    await recordAnalytics({ type: "pageview", path: "/", visit: true, referrer: "instagram", device: "movil" });
    await recordAnalytics({ type: "click", path: "/", kind: "historia", target: "ori-huela" });
    const loaded = await loadAnalytics(7);
    expect(loaded).toHaveLength(2);
    expect(loaded.every((event) => event.day === madridDay())).toBe(true);
    expect(summarizeAnalytics(loaded, 7)).toMatchObject({ visits: 1, pageviews: 1, clicks: 1 });
  });
  it("la muestra de la demo es ficticia y completa", () => {
    const sample = sampleAnalytics(7);
    expect(sample.length).toBeGreaterThan(20);
    expect(summarizeAnalytics(sample, 7).visits).toBeGreaterThan(0);
  });
  it("solo acepta rutas públicas conocidas", () => {
    expect(publicPath.test("/")).toBe(true);
    expect(publicPath.test("/historias/una-historia")).toBe(true);
    expect(publicPath.test("/admin")).toBe(false);
    expect(publicPath.test("/historias/../admin")).toBe(false);
  });
});
