import { expect, test } from "@playwright/test";
import stories from "../content/instagram-stories.json";

// The first story can be a greeting without a place (Navidad, no map link).
const mapStory = stories.find(story => story.coordinates)!;

test("el logo local cubre el mapa hasta que termina la carga y reaparece al abrirlo de nuevo", async ({ page }) => {
  // Re-armable gate: each map load is held until the test releases it, so
  // the loader state is deterministic on both the first open and re-open
  // (a resolved-once promise lets the second load finish before assertions).
  let resume!: () => void;
  let gate = new Promise<void>(resolve => { resume = resolve; });
  const rearm = () => { gate = new Promise<void>(resolve => { resume = resolve; }); };
  await page.route(url => url.hostname !== "localhost" ||
    (url.pathname === "/_next/image" && /^https?:/.test(url.searchParams.get("url") ?? "")),
    async route => {
      if (new URL(route.request().url()).hostname === "www.openstreetmap.org") {
        await gate;
        return route.fulfill({ contentType: "text/html", body: "<title>Mapa simulado</title>" });
      }
      return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg"/>' });
    });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/historias/" + mapStory.slug);
  await page.getByRole("button", { name: "Aceptar", exact: true }).click();
  const map = page.getByRole("link", { name: "Ver en el mapa" });
  const dialog = page.getByRole("dialog", { name: /Mapa de/ });
  const loader = dialog.getByRole("status", { name: "Cargando mapa" });
  const close = dialog.getByRole("button", { name: "Cerrar mapa" });
  try {
    await map.press("Enter");
    await expect(loader).toBeVisible();
    await expect.poll(() => loader.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator(".brand-loader")).toBeHidden();
    await expect(close).toBeFocused();
    await expect(dialog.locator("iframe")).toHaveAttribute("aria-busy", "true");
    const start = await page.evaluate(() => performance.now());
    await expect.poll(() => page.evaluate(() => performance.now())).toBeGreaterThan(start + 500);
    await expect(loader).toBeVisible();
  } finally {
    resume();
  }
  await expect(loader).toHaveCount(0);
  await expect(dialog.locator("iframe")).toHaveAttribute("aria-busy", "false");
  await page.keyboard.press("Escape");
  await expect(map).toBeFocused();
  rearm();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await map.click();
  await expect(loader).toBeVisible();
  resume();
  await close.click();
  await expect(dialog).toBeHidden();
  await expect(map).toBeFocused();
});
