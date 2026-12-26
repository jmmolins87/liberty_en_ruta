import { randomUUID } from "node:crypto";
import { z } from "zod";
import { privateFile, privateRecords, savePrivate } from "@/lib/storage";

// Own, consent-gated, aggregated analytics (same approach as the portfolio):
// one small private record per event with day, path/kind and coarse
// categories only. No IP, no user agent, no identifiers, no third parties.
export const analyticsEvent = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  type: z.enum(["pageview", "click"]),
  path: z.string().max(120),
  visit: z.boolean().optional(),
  kind: z.string().max(40).optional(),
  target: z.string().max(120).optional(),
  referrer: z.enum(["directo", "instagram", "google", "otro"]).optional(),
  device: z.enum(["movil", "ordenador"]).optional(),
});
export type AnalyticsEvent = z.infer<typeof analyticsEvent>;

export const publicPath = /^\/(?:historias(?:\/[a-z0-9-]+)?|contacto|aviso-legal|privacidad|cookies)?$/;

export function madridDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(date);
}

export async function recordAnalytics(event: Omit<AnalyticsEvent, "day">) {
  const parsed = analyticsEvent.parse({ ...event, day: madridDay() });
  await savePrivate(
    `analytics/${parsed.day}-${randomUUID()}.json`,
    JSON.stringify(parsed),
    "application/json",
  );
}

export async function loadAnalytics(days: number): Promise<AnalyticsEvent[]> {
  const cutoff = madridDay(new Date(Date.now() - (days - 1) * 86_400_000));
  const keys = (await privateRecords("analytics"))
    .filter((key) => key.slice("analytics/".length, "analytics/".length + 10) >= cutoff)
    .slice(0, 5000);
  const events = await Promise.all(keys.map(async (key) => {
    try {
      return analyticsEvent.parse(JSON.parse((await privateFile(key)).toString("utf8")));
    } catch {
      return null;
    }
  }));
  return events.filter((event): event is AnalyticsEvent => event !== null);
}

function ranking(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function summarizeAnalytics(events: AnalyticsEvent[], days: number, today = madridDay()) {
  const views = events.filter((event) => event.type === "pageview");
  const clicks = events.filter((event) => event.type === "click");
  const series = Array.from({ length: days }, (_, index) => {
    const day = madridDay(new Date(Date.parse(today) - (days - 1 - index) * 86_400_000));
    return {
      day,
      views: views.filter((event) => event.day === day).length,
      clicks: clicks.filter((event) => event.day === day).length,
    };
  });
  return {
    visits: views.filter((event) => event.visit).length,
    pageviews: views.length,
    clicks: clicks.length,
    clickRate: views.length ? Math.round((clicks.length / views.length) * 100) : 0,
    series,
    topPages: ranking(views.map((event) => event.path)).slice(0, 8),
    topStories: ranking(clicks.filter((e) => e.kind === "historia" && e.target)
      .map((event) => event.target!)).slice(0, 8),
    clicksByKind: ranking(clicks.map((event) => event.kind ?? "otro")),
    referrers: ranking(views.filter((e) => e.visit).map((e) => e.referrer ?? "directo")),
    devices: ranking(views.map((event) => event.device ?? "ordenador")),
  };
}

export function sampleAnalytics(days: number): AnalyticsEvent[] {
  const paths = ["/", "/historias", "/historias/entre-los-pinos-de-orihuela-del-tremedal", "/contacto"];
  const events: AnalyticsEvent[] = [];
  for (let offset = 0; offset < days; offset++) {
    const day = madridDay(new Date(Date.now() - offset * 86_400_000));
    const views = 4 + ((offset * 7) % 11);
    for (let i = 0; i < views; i++) {
      events.push({
        day, type: "pageview", path: paths[(i + offset) % paths.length],
        visit: i % 3 === 0, referrer: i % 4 === 0 ? "instagram" : "directo",
        device: i % 2 ? "movil" : "ordenador",
      });
      if (i % 2 === 0) events.push({
        day, type: "click", path: paths[(i + offset) % paths.length],
        kind: i % 4 === 0 ? "instagram" : "historia",
        target: i % 4 === 0 ? undefined : "entre-los-pinos-de-orihuela-del-tremedal",
      });
    }
  }
  return events;
}
