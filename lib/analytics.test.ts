import { describe, expect, it } from "vitest";
import { publicPath, summarizeAnalytics, type AnalyticsEvent } from "@/lib/analytics";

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
  it("solo acepta rutas públicas conocidas", () => {
    expect(publicPath.test("/")).toBe(true);
    expect(publicPath.test("/historias/una-historia")).toBe(true);
    expect(publicPath.test("/admin")).toBe(false);
    expect(publicPath.test("/historias/../admin")).toBe(false);
  });
});
