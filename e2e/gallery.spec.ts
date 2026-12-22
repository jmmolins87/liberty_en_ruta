import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import stories from "../content/instagram-stories.json";

const origin = new URL(process.env.LANDING_URL ?? "http://localhost:3000").origin;
const gallery = `${origin}/historias`;
const [first, second] = stories;

test.beforeEach(async ({ page }) => {
  await page.route(
    (url) => url.hostname.endsWith(".vercel-storage.com") ||
      (url.pathname === "/_next/image" && /^https?:/.test(url.searchParams.get("url") ?? "")),
    (route) => route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"/>',
    }),
  );
});

test("cada publicación conserva su álbum, ubicación, enlace y orden de fotos", async ({ page }) => {
  await page.goto(gallery);
  for (const story of stories) {
    const tab = page.getByRole("tab", { name: story.location || story.title, exact: true });
    await tab.click();
    await expect(page).toHaveURL(`${gallery}/${story.slug}`);
    await expect(tab).toHaveAttribute("aria-selected", "true");
    const panel = page.getByRole("tabpanel");
    await expect(panel.getByRole("heading", { level: 1 })).toHaveText(story.title);
    await expect(panel).toContainText(story.summary);
    await expect(panel.getByRole("link", { name: /Ver publicación/ })).toHaveAttribute("href", story.source);
    const map = panel.getByRole("link", { name: /Ver en el mapa/ });
    if (story.coordinates) {
      const { latitude, longitude } = story.coordinates;
      await expect(map).toHaveAttribute("href", `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=13/${latitude}/${longitude}`);
    } else {
      await expect(map).toHaveCount(0);
    }
    const photos = panel.getByRole("img");
    await expect(photos).toHaveCount(story.photos.length);
    const images = await photos.evaluateAll((elements) => elements.map((image) => {
      const url = new URL((image as HTMLImageElement).src);
      return { alt: image.getAttribute("alt"), url: url.searchParams.get("url") ?? url.href };
    }));
    expect(images).toEqual(story.photos.map(({ alt, url }) => ({ alt, url })));
  }
});

test("mapa e Instagram se abren en otra pestaña y conservan la historia", async ({ page, context }) => {
  const story = `${gallery}/${first.slug}`;
  await context.route(url => ["www.openstreetmap.org", "www.instagram.com"].includes(url.hostname),
    route => route.fulfill({ contentType: "text/html", body: "<title>Destino externo</title>" }));
  await page.goto(story);
  for (const name of [/Ver en el mapa/, /Ver publicación en Instagram/]) {
    const link = page.getByRole("tabpanel").getByRole("link", { name });
    await expect(link).toHaveAttribute("target", "_blank");
    const href = await link.getAttribute("href");
    const [external] = await Promise.all([context.waitForEvent("page"), link.click()]);
    await expect(external).toHaveURL(href!);
    expect(await external.evaluate(() => window.opener === null && !document.referrer)).toBe(true);
    await external.close();
    await expect(page).toHaveURL(story);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(first.title);
  }
});

test("teclado, historial, enlaces directos y accesibilidad", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${gallery}/${second.slug}`);
  const active = page.getByRole("tab", { selected: true });
  await expect(active).toHaveText(second.location!);
  await active.press("ArrowLeft");
  await expect(active).toHaveText(first.location!);
  await expect(active).toBeFocused();
  await page.goBack();
  await expect(active).toHaveText(second.location!);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(second.title);
  await expect(page).toHaveTitle(`${second.title} — Liberty en ruta`);
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
});

test("el visor permite avanzar, volver, saltar y cerrar devolviendo el foco", async ({ page }) => {
  await page.goto(`${gallery}/${first.slug}`);
  const trigger = page.getByRole("button", { name: /^Ampliar foto 1 / });
  await expect(trigger).toHaveCSS("cursor", "pointer");
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Vista ampliada de fotografía" });
  await expect(dialog.getByRole("button", { name: /Cerrar/ })).toBeFocused();
  for (const button of await dialog.getByRole("button").all()) {
    await expect(button).toHaveCSS("cursor", "pointer");
  }
  const image = dialog.getByRole("img");
  await expect(image).toHaveAttribute("src", first.photos[0].url);
  await page.keyboard.press("ArrowLeft");
  await expect(image).toHaveAttribute("src", first.photos.at(-1)!.url);
  await page.keyboard.press("ArrowRight");
  await expect(image).toHaveAttribute("src", first.photos[0].url);
  await dialog.getByRole("button", { name: "Foto siguiente" }).click();
  await expect(image).toHaveAttribute("src", first.photos[1].url);
  await dialog.getByRole("slider").press("End");
  await expect(image).toHaveAttribute("src", first.photos.at(-1)!.url);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(2, 2);
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("una descarga fallida permite volver a cargar la misma foto", async ({ page }) => {
  await page.goto(`${gallery}/${first.slug}`);
  await page.route(first.photos[0].url, (route) => route.abort(), { times: 1 });
  await page.getByRole("button", { name: /^Ampliar foto 1 / }).click();
  const dialog = page.getByRole("dialog", { name: "Vista ampliada de fotografía" });
  await expect(dialog.getByRole("alert")).toHaveText("No se ha podido cargar esta foto.");
  await dialog.getByRole("button", { name: "Reintentar" }).click();
  await expect(dialog.getByRole("img")).toHaveAttribute("src", first.photos[0].url);
  await expect(dialog.getByRole("status")).toHaveCount(0);
});

test.describe("móvil", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, reducedMotion: "reduce" });
  test("deslizar sin animaciones ni desbordamiento de la página", async ({ page }) => {
    await page.goto(`${gallery}/${first.slug}`);
    await page.getByRole("button", { name: /^Ampliar foto 2 / }).tap();
    const dialog = page.getByRole("dialog", { name: "Vista ampliada de fotografía" });
    await expect(dialog).toHaveCSS("animation-name", "none");
    const photo = dialog.getByRole("img");
    await expect(photo).toHaveAttribute("src", first.photos[1].url);
    await photo.dispatchEvent("touchstart", { touches: [{ identifier: 0, clientX: 250, clientY: 400 }] });
    await photo.dispatchEvent("touchend", { changedTouches: [{ identifier: 0, clientX: 50, clientY: 402 }] });
    await expect(photo).toHaveAttribute("src", first.photos[2].url);
    await expect(photo).toHaveCSS("animation-name", "none");
    await dialog.getByRole("button", { name: "Cerrar vista ampliada" }).tap();
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});

test("una historia inexistente muestra una salida a las historias publicadas", async ({ page }) => {
  const response = await page.goto(`${gallery}/esta-historia-no-existe`);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Historia no encontrada" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver las historias publicadas" })).toHaveAttribute("href", "/historias");
  await expect(page.locator("meta[name=robots][content*=noindex]").first()).toBeAttached();
});
