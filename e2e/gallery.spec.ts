import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import stories from "../content/instagram-stories.json";

const origin = new URL(process.env.LANDING_URL ?? "http://localhost:3000").origin;
const gallery = `${origin}/historias`;
const [first, second] = stories;
// The first story can be a single-photo greeting without a place (Navidad);
// map and album-viewer journeys need a story with coordinates and photos.
const albumStory = stories.find(story => story.coordinates && story.photos.length > 2) ?? second;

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

test("el mapa abre un diálogo e Instagram otra pestaña sin perder la historia", async ({ page, context }) => {
  const story = `${gallery}/${albumStory.slug}`;
  await context.route(url => ["www.openstreetmap.org", "www.instagram.com"].includes(url.hostname),
    route => route.fulfill({ contentType: "text/html", body: "<title>Destino externo</title>" }));
  await page.goto(story);
  await page.getByRole("button", { name: "Aceptar", exact: true }).click();
  const map = page.getByRole("link", { name: "Ver en el mapa" });
  await expect(page.locator("iframe")).toHaveCount(0);
  await map.click();
  const dialog = page.getByRole("dialog", { name: /Mapa de/ });
  await expect(dialog).toBeVisible();
  expect(context.pages()).toHaveLength(1);
  expect(await dialog.evaluate(node => {
    const backdrop = getComputedStyle(node, "::backdrop");
    return backdrop.getPropertyValue("backdrop-filter") || backdrop.getPropertyValue("-webkit-backdrop-filter");
  })).toContain("blur(");
  const viewport = page.viewportSize()!;
  const bounds = await dialog.locator("iframe").boundingBox();
  expect(bounds!.width).toBeGreaterThan(viewport.width * 0.9);
  expect(bounds!.height).toBeGreaterThan(viewport.height * 0.7);
  const frame = await dialog.locator("iframe").getAttribute("src");
  expect(new URL(frame!).searchParams.get("marker")).toBe(albumStory.coordinates!.latitude + "," + albumStory.coordinates!.longitude);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(map).toBeFocused();
  await map.click();
  await dialog.getByRole("button", { name: "Cerrar mapa" }).click();
  await expect(page.locator("iframe")).toHaveCount(0);
  const link = page.getByRole("tabpanel").getByRole("link", { name: /Ver publicación en Instagram/ });
  await expect(link).toHaveAttribute("target", "_blank");
  const [external] = await Promise.all([context.waitForEvent("page"), link.click()]);
  await expect(external).toHaveURL(albumStory.source);
  expect(await external.evaluate(() => window.opener === null && !document.referrer)).toBe(true);
  await external.close();
  await expect(page).toHaveURL(story);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(albumStory.title);
});

test("teclado, historial, enlaces directos y accesibilidad", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${gallery}/${second.slug}`);
  const active = page.getByRole("tab", { selected: true });
  await expect(active).toHaveText(second.location!);
  await active.press("ArrowLeft");
  await expect(active).toHaveText(first.location || first.title);
  await expect(active).toBeFocused();
  await page.goBack();
  await expect(active).toHaveText(second.location!);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(second.title);
  await expect(page).toHaveTitle(`${second.title} — Liberty en ruta`);
  // goBack() triggers the navigation loader; scanning while it covers the
  // page makes Firefox/WebKit axe report false label/name mismatches.
  await expect(page.locator(".brand-loader")).toBeHidden();
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
});

test("el visor permite avanzar, volver, saltar y cerrar devolviendo el foco", async ({ page }) => {
  await page.goto(`${gallery}/${albumStory.slug}`);
  const trigger = page.getByRole("button", { name: /^Ampliar foto 1 / });
  await expect(trigger).toHaveCSS("cursor", "pointer");
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Vista ampliada de fotografía" });
  await expect(dialog.getByRole("button", { name: /Cerrar/ })).toBeFocused();
  for (const button of await dialog.getByRole("button").all()) {
    await expect(button).toHaveCSS("cursor", "pointer");
  }
  const image = dialog.getByRole("img");
  await expect(image).toHaveAttribute("src", albumStory.photos[0].url);
  await page.keyboard.press("ArrowLeft");
  await expect(image).toHaveAttribute("src", albumStory.photos.at(-1)!.url);
  await page.keyboard.press("ArrowRight");
  await expect(image).toHaveAttribute("src", albumStory.photos[0].url);
  await dialog.getByRole("button", { name: "Foto siguiente" }).click();
  await expect(image).toHaveAttribute("src", albumStory.photos[1].url);
  await expect(dialog.getByRole("slider")).toHaveCount(0);
  const thumbnails = dialog.getByRole("group", { name: "Miniaturas del álbum" }).getByRole("button");
  await expect(thumbnails).toHaveCount(albumStory.photos.length);
  await expect(thumbnails.nth(1)).toHaveAttribute("aria-current", "true");
  for (const [i, photo] of albumStory.photos.entries()) {
    const source = await thumbnails.nth(i).locator("img").getAttribute("src");
    const url = new URL(source!, origin);
    expect(url.searchParams.get("url") ?? url.href).toBe(photo.url);
  }
  await thumbnails.nth(2).click();
  await expect(image).toHaveAttribute("src", albumStory.photos[2].url);
  await expect(thumbnails.nth(2)).toHaveAttribute("aria-current", "true");
  await thumbnails.nth(2).press("End");
  await expect(thumbnails.last()).toBeFocused();
  await expect(image).toHaveAttribute("src", albumStory.photos.at(-1)!.url);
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
  await page.goto(`${gallery}/${albumStory.slug}`);
  await page.route(albumStory.photos[0].url, (route) => route.abort(), { times: 1 });
  await page.getByRole("button", { name: /^Ampliar foto 1 / }).click();
  const dialog = page.getByRole("dialog", { name: "Vista ampliada de fotografía" });
  await expect(dialog.getByRole("alert")).toHaveText("No se ha podido cargar esta foto.");
  await dialog.getByRole("button", { name: "Reintentar" }).click();
  await expect(dialog.getByRole("img")).toHaveAttribute("src", albumStory.photos[0].url);
  await expect(dialog.getByRole("status")).toHaveCount(0);
});

test.describe("móvil", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, reducedMotion: "reduce" });
  test("deslizar sin animaciones ni desbordamiento de la página", async ({ page }) => {
    await page.goto(`${gallery}/${albumStory.slug}`);
    await page.getByRole("button", { name: /^Ampliar foto 2 / }).tap();
    const dialog = page.getByRole("dialog", { name: "Vista ampliada de fotografía" });
    await expect(dialog).toHaveCSS("animation-name", "none");
    const photo = dialog.getByRole("img");
    await expect(photo).toHaveAttribute("src", albumStory.photos[1].url);
    await photo.dispatchEvent("touchstart", { touches: [{ identifier: 0, clientX: 250, clientY: 400 }] });
    await photo.dispatchEvent("touchend", { changedTouches: [{ identifier: 0, clientX: 50, clientY: 402 }] });
    await expect(photo).toHaveAttribute("src", albumStory.photos[2].url);
    const last = dialog.getByRole("button", { name: /^Ver foto / }).last();
    await last.tap();
    await expect(photo).toHaveAttribute("src", albumStory.photos.at(-1)!.url);
    await expect(last).toBeInViewport({ ratio: 0.99 });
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

test("el loader solo aparece al entrar y salir del carrusel de lugares", async ({ page }) => {
  // No reduced-motion emulation: the loader is hidden entirely then, by design.
  await page.goto("/");
  const overlay = page.locator(".brand-loader");
  await expect(overlay).toBeHidden();
  async function checkNavigation(action: () => Promise<unknown>, target: string) {
    await action();
    await expect(page).toHaveURL(target);
    await expect(overlay).toBeVisible();
    await expect(overlay).toBeHidden();
  }
  await checkNavigation(() => page.getByRole("navigation", { name: "Navegación principal" })
    .getByRole("link", { name: "Historias" }).click(), gallery);
  // Observe every painted frame, including brief flashes that an eventual hidden assertion would miss.
  const monitor = await overlay.evaluateHandle(loader => {
    const state = { visible: false, frames: 0 };
    function frame() {
      state.visible ||= getComputedStyle(loader).visibility === "visible";
      state.frames++;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return state;
  });
  async function checkTab(action: () => Promise<unknown>, target: string, title: string) {
    await action();
    await expect(page).toHaveURL(target);
    await expect(page.getByRole("tabpanel").getByRole("heading", { level: 1 })).toHaveText(title);
    const state = await monitor.evaluate(value => new Promise<typeof value>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(value)))));
    expect(state.frames).toBeGreaterThan(0);
    expect(state.visible).toBe(false);
  }
  await checkTab(() => page.getByRole("button", { name: "Siguiente historia" }).click(), gallery + "/" + second.slug, second.title);
  await checkTab(() => page.goBack(), gallery, first.title);
  await checkTab(() => page.goForward(), gallery + "/" + second.slug, second.title);
  await checkTab(() => page.getByRole("tab").first().click(), gallery + "/" + first.slug, first.title);
  await checkTab(() => page.getByRole("tab", { selected: true }).press("ArrowRight"), gallery + "/" + second.slug, second.title);
  await checkNavigation(() => page.getByRole("link", { name: "Volver al inicio" }).click(), origin + "/");
});

test("una historia muestra el loader desde el primer fotograma sin bloquear ni repetirlo al hidratar", async ({ page }) => {
  // Hold the hydration scripts so that the server-rendered page paints first.
  let resume!: () => void;
  const scriptsReady = new Promise<void>(resolve => { resume = resolve; });
  await page.route("**/_next/static/**/*.js", async route => {
    await scriptsReady;
    await route.continue();
  });
  await page.addInitScript(() => {
    const states: string[] = [];
    Object.assign(window, { storyFrames: states });
    function sample() {
      const loader = document.querySelector(".brand-loader");
      const content = document.querySelector("#story-panel");
      const loaderVisible = Boolean(loader && getComputedStyle(loader).visibility === "visible" &&
        getComputedStyle(loader).display !== "none");
      const state = loaderVisible && content?.getClientRects().length ? "loader+story"
        : loaderVisible ? "loader"
        : content?.getClientRects().length ? "story" : "";
      if (state && states.at(-1) !== state) states.push(state);
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  const frames = () => page.evaluate(() => (window as Window & { storyFrames?: string[] }).storyFrames);
  try {
    await page.goto(gallery + "/" + first.slug, { waitUntil: "commit" });
    // The centred loader shows while the story itself is already painted:
    // it must never block the content (pointer-events stay none).
    await expect.poll(frames).toContain("loader+story");
  } finally {
    resume();
  }
  await page.waitForLoadState("load");
  await expect(page.getByRole("tabpanel").getByRole("heading", { level: 1 })).toHaveText(first.title);
  await expect(page.locator(".brand-loader")).toBeHidden();
  const painted = await frames();
  expect(painted?.at(-1)).toBe("story");
  expect(painted!.lastIndexOf("loader+story")).toBeLessThan(painted!.length - 1);
});

test("el menú móvil cubre la pantalla, se cierra con Escape y permite ir a Historias", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Abrir menú" });
  const menu = page.getByRole("dialog", { name: "Menú principal" });
  await expect(page.getByRole("navigation", { name: "Navegación principal" })).toHaveCount(0);
  await trigger.click();
  await expect(menu).toBeVisible();
  await expect(menu).toHaveCSS("animation-name", "curtain-down");
  await expect(page.locator("html")).toHaveCSS("overflow", "hidden");
  await expect.poll(async () => { const b = await menu.boundingBox(); return b && Math.abs(b.x) <= 2 && Math.abs(b.y) <= 2 && Math.abs(b.width - 375) <= 2 && Math.abs(b.height - 812) <= 2; }).toBe(true);
  const current = menu.getByRole("link", { name: "Inicio" });
  await expect(current).toHaveAttribute("aria-current", "page");
  await expect(current).toHaveCSS("text-decoration-line", "underline");
  await expect(menu.getByRole("link", { name: "Acceder" })).toHaveAttribute("href", "/admin");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await trigger.press("Enter");
  await expect(menu).toHaveCSS("animation-name", "none");
  await menu.getByRole("button", { name: "Cerrar menú" }).click();
  await expect(menu).toBeHidden();
  await trigger.click();
  await menu.getByRole("link", { name: "Historias", exact: true }).click();
  await expect(page).toHaveURL(gallery);
  await expect(menu).toBeHidden();
  await expect(page.locator("html")).not.toHaveCSS("overflow", "hidden");
  await trigger.click();
  await expect(menu).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(menu).toBeHidden();
  await expect(trigger).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Navegación principal" })).toBeVisible();
});

test("el paseo entre murallas muestra el castillo de Sigüenza en el mapa móvil", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route("https://www.openstreetmap.org/**", route => route.fulfill({ contentType: "text/html", body: "<title>Mapa</title>" }));
  await page.goto(gallery + "/murallas-de-noviembre");
  await page.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Un paseo entre murallas y soportales" })).toBeVisible();
  await page.getByRole("link", { name: "Ver en el mapa" }).click();
  const map = page.getByRole("dialog", { name: /Mapa de Sigüenza · Guadalajara/ });
  await expect(map.locator("iframe")).toHaveAttribute("src", /marker=41\.06461%2C-2\.64137/);
  await map.getByRole("button", { name: "Cerrar mapa" }).click();
  await expect(map).toBeHidden();
});
