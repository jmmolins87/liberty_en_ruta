import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext } from "@playwright/test";
import stories from "../content/instagram-stories.json";

// The first story can be a greeting without a place (Navidad, no map link).
const mapStory = stories.find(story => story.coordinates)!;

// Deterministic geolocation in every tab: counts calls so the story page can
// prove it never asks, and only /como-llegar resolves (after a delay, so its
// visible status can be asserted before the Google Maps redirect).
async function stubGeolocation(context: BrowserContext, mode: "ok" | "error") {
  await context.addInitScript((result: string) => {
    const host = window as unknown as { __geoCalls: number };
    host.__geoCalls = 0;
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (success: PositionCallback, error?: PositionErrorCallback) => {
          host.__geoCalls++;
          window.setTimeout(() => {
            if (result === "ok") {
              success({ coords: { latitude: 40.4168, longitude: -3.7038 } } as GeolocationPosition);
            } else {
              error?.({ code: 1 } as GeolocationPositionError);
            }
          }, 500);
        },
      },
    });
  }, mode);
  await context.route(url => url.hostname !== "localhost" ||
    (url.pathname === "/_next/image" && /^https?:/.test(url.searchParams.get("url") ?? "")),
    route => route.fulfill({
      contentType: new URL(route.request().url()).hostname === "www.google.com"
        ? "text/html" : "image/svg+xml",
      body: new URL(route.request().url()).hostname === "www.google.com"
        ? "<title>Ruta simulada</title>"
        : '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"/>',
    }));
}

test("«Cómo llegar» abre /como-llegar en otra pestaña y de ahí la ruta con origen", async ({ page, context }) => {
  await stubGeolocation(context, "ok");
  await page.goto("/historias/" + mapStory.slug);
  await page.getByRole("button", { name: "Aceptar", exact: true }).click();
  await page.getByRole("link", { name: "Ver en el mapa" }).click();
  const dialog = page.getByRole("dialog", { name: /Mapa de/ });
  const link = dialog.getByRole("link", { name: /Cómo llegar a/ }).first();
  await expect(link).toHaveAttribute("target", "_blank");
  const href = new URL((await link.getAttribute("href"))!, "http://localhost:3000");
  expect(href.pathname).toBe("/como-llegar");
  expect(href.searchParams.get("nombre")).toBeTruthy();
  // The story page itself never requested the location.
  expect(await page.evaluate(() => (window as unknown as { __geoCalls: number }).__geoCalls)).toBe(0);
  const [route] = await Promise.all([context.waitForEvent("page"), link.click()]);
  await expect(route.getByRole("heading", { level: 1 })).toContainText("Cómo llegar a");
  await expect(route.getByRole("status")).toContainText("Buscando tu ubicación…");
  // While the route is being searched, only this page's own spinner shows:
  // the global centred brand overlay stays hidden on /como-llegar.
  await expect(route.locator(".brand-loader")).toBeHidden();
  await expect(route.locator("[data-no-brand-overlay] img")).toBeVisible();
  await route.waitForURL(url => url.hostname === "www.google.com");
  const google = new URL(route.url());
  expect(google.pathname).toBe("/maps/dir/");
  expect(google.searchParams.get("origin")).toBe("40.4168,-3.7038");
  expect(google.searchParams.get("destination"))
    .toBe(href.searchParams.get("lat") + "," + href.searchParams.get("lng"));
  // The story tab is untouched behind it.
  await expect(page).toHaveURL("/historias/" + mapStory.slug);
  await route.close();
});

test("si se deniega la ubicación, /como-llegar explica y permite reintentar", async ({ page, context }) => {
  await stubGeolocation(context, "error");
  await page.goto("/como-llegar?lat=40.55&lng=-1.65&nombre=Orihuela%20del%20Tremedal");
  await expect(page.getByRole("heading", { level: 1 }))
    .toContainText("Cómo llegar a Orihuela del Tremedal");
  await expect(page.getByRole("status")).toContainText("Buscando tu ubicación…");
  await expect(page.getByRole("alert").filter({ hasText: "No hemos podido obtener tu ubicación" }))
    .toContainText("No hemos podido obtener tu ubicación");
  await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible();
  await expect(page.getByRole("link", { name: /solo con el destino/ })).toHaveCount(0);
  // No cookie notice competing with the permission flow on this page.
  await expect(page.getByRole("complementary", { name: "Uso de cookies" })).toHaveCount(0);
  await expect(page.locator(".brand-loader")).toBeHidden();
  const audit = await new AxeBuilder({ page }).analyze();
  expect(audit.violations.filter(item => ["serious", "critical"].includes(item.impact ?? ""))).toEqual([]);
});

test("un destino inválido no pide ubicación y enlaza a las historias", async ({ page, context }) => {
  await stubGeolocation(context, "ok");
  await page.goto("/como-llegar?lat=400&lng=-1.65&nombre=Orihuela");
  await expect(page.getByRole("alert").filter({ hasText: "El destino de este enlace no es válido" }))
    .toContainText("El destino de este enlace no es válido");
  await expect(page.getByRole("link", { name: "Ver las historias" })).toHaveAttribute("href", "/historias");
  expect(await page.evaluate(() => (window as unknown as { __geoCalls: number }).__geoCalls)).toBe(0);
});
