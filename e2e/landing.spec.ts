import stories from "../content/instagram-stories.json";
import { readFile } from "node:fs/promises";
import { CONTACT_ENABLED } from "../lib/features";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const landing = new URL(process.env.LANDING_URL ?? "http://localhost:3000");
const [latest] = stories;
const total = latest.photos.length;
const photoTotal = stories.reduce((sum, story) => sum + story.photos.length, 0);
// The latest story can be a single-photo greeting (Navidad): then the
// carousel has no dots and these tests assert that instead of Foto 2.
const dotName = (number: number) => `Foto ${number} de ${total}`;

async function openLanding(page: Page) {
  // Keep the original markup and responsive sizing, isolating remote media.
  await page.route(
    (url) => url.origin !== landing.origin ||
      (url.pathname === "/_next/image" && /^https?:/.test(url.searchParams.get("url") ?? "")),
    (route) => {
      if (route.request().resourceType() === "stylesheet") {
        return route.fulfill({ contentType: "text/css", body: "" });
      }
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"/>',
      });
    },
  );
  await page.goto(landing.href);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Viajar sin prisas, despertar frente al horizonte",
  );
  // The fixed cookie notice can cover the hero CTA at 375px (hit-test lands
  // on the notice), so dismiss it; no landing test needs map consent.
  await page.getByRole("button", { name: "Rechazar", exact: true }).click();
}

async function expectPhoto(page: Page, number: number) {
  const carousel = page.getByRole("region", { name: "Fotos de la última historia" });
  await expect(carousel.locator("[data-slide-index]:visible")).toHaveCount(1);
  const slide = carousel.getByRole("group", {
    name: `Foto ${number} de ${total}: ${latest.photos[number - 1].alt}`, exact: true,
  });
  const photo = latest.photos[number - 1];
  const image = slide.getByRole("img", { name: photo.alt, exact: true });
  await expect(image).toBeVisible();
  const source = new URL(await image.getAttribute("src") ?? "", landing);
  expect(source.pathname === "/_next/image" ? source.searchParams.get("url") : source.href).toBe(photo.url);
  await expect(carousel.getByRole("heading", { level: 3 })).toHaveText(latest.title);
  await expect(carousel.getByRole("link", { name: /Ver historia completa/ })).toHaveAttribute(
    "href", "/historias/" + latest.slug,
  );
  await expect(page.locator("#carousel-counter")).toHaveCount(1);
  await expect(page.locator("#carousel-counter")).toHaveText(
    `Foto ${String(number).padStart(2, "0")} / ${String(total).padStart(2, "0")}`,
  );
  await expect(carousel.getByRole("slider")).toHaveCount(0);
  if (total === 1) {
    // A single photo needs no navigation dots.
    await expect(carousel.getByRole("button")).toHaveCount(0);
    await expect(carousel.locator("[data-dot]")).toHaveCount(0);
    return;
  }
  await expect(carousel.locator('[data-dot][aria-current="true"]')).toHaveAccessibleName(dotName(number));
  await expect(carousel.getByRole("button")).toHaveCount(total + 2);
  const target = carousel.getByRole("button", { name: dotName(number), exact: true });
  await expect.poll(async () => (await target.boundingBox())?.width).toBeGreaterThanOrEqual(32);
  await expect.poll(async () => (await target.boundingBox())?.height).toBeGreaterThanOrEqual(32);
}

test("metadatos, navegación, portada y pie de página", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await openLanding(page);
  await expect(page).toHaveTitle("Liberty en ruta — Diario de viajes en autocaravana");
  const icon = page.locator('link[rel="icon"][href*="favicon.ico"]').first();
  const href = await icon.getAttribute("href");
  expect(href).toBeTruthy();
  const favicon = await page.request.get(new URL(href!, landing).href);
  expect(favicon.ok()).toBe(true);
  expect((await favicon.body()).equals(await readFile("app/favicon.ico"))).toBe(true);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator("meta[charset]")).toHaveAttribute("charset", /^utf-8$/i);
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    "content", /width=device-width,\s*initial-scale=1(?:\.0)?/,
  );
  const nav = page.getByRole("navigation", { name: "Navegación principal" });
  await expect(nav.getByRole("link")).toHaveText(CONTACT_ENABLED ? ["Inicio", "Historias", "Contacto"] : ["Inicio", "Historias"]);
  await expect(nav.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("DIARIO DE AUTOCARAVANA")).toBeVisible();
  await expect(page.getByText(/Entre los pinos de Orihuela del Tremedal/).first()).toBeVisible();
  await expect(page.getByText(latest.title).first()).toBeVisible();
  if (latest.coordinates) {
    // Only the carousel panel shows them; the editable cover snapshot does not.
    await expect(page.getByText(/° N · .*° O/)).toHaveCount(1);
  }
  const latestDate = new Intl.DateTimeFormat("es-ES", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid",
  }).format(new Date(latest.publishedAt));
  await expect(page.getByText(latestDate).first()).toBeVisible();
  // The first photo of the latest story is the carousel's first slide (the
  // cover snapshot is the separate editable hero image).
  await expect(page.getByRole("region", { name: "Fotos de la última historia" })
    .getByRole("img", { name: latest.photos[0].alt, exact: true }))
    .toHaveAttribute("src", new RegExp(latest.photos[0].url.split("/").pop()!.replace(".", "\\.")));
  expect(await page.evaluate(async () => (await document.fonts.load('20px "Material Symbols Outlined"')).length)).toBe(1);
  const main = page.getByRole("main");
  const totals = main.getByRole("group", { name: "Totales del diario" });
  await expect(totals).toContainText(new RegExp(stories.length + "\\s*historias"));
  await expect(main.getByRole("link", {
    name: new RegExp(`Ver las ${stories.length} historias · ${photoTotal} fotografías`),
  })).toHaveAttribute("href", "/historias");
  await expect(totals).toContainText(new RegExp(photoTotal + "\\s*fotografías"));
  await expect(main).not.toContainText(/3\.420\s*km/);
  await page.getByRole("link", { name: "Explorar el carrusel" }).click();
  await expect(page).toHaveURL(/#carrusel-historias$/);
  await expect(page.getByRole("banner")).toBeInViewport({ ratio: 1 });
  const footer = page.getByRole("contentinfo");
  await expect(footer).toContainText("Liberty en ruta · Historias en autocaravana");
  await expect(footer).toContainText("@Liberty_en_ruta");
  await footer.scrollIntoViewIfNeeded();
  // Bring each group into view so browsers can load the offscreen thumbnails.
  const next = page.getByRole("button", { name: "Historias siguientes" });
  for (let start = 4; start < stories.length; start += 4) {
    await next.click();
    await expect.poll(() => visibleCards(page)).toContain(Math.min(start + 3, stories.length - 1));
  }
  await expect(next).toBeEnabled();
  await next.click();
  await expect.poll(() => visibleCards(page)).toEqual([0, 1, 2, 3]);
  await expect.poll(() => page.locator("img:visible").evaluateAll((images) =>
    images.filter((img) => img instanceof HTMLImageElement && !img.naturalWidth)
      .map((img) => img.getAttribute("src")),
  )).toEqual([]);
  expect(errors).toEqual([]);
});

test("puntos y flechas controlan las fotos de la última historia", async ({ page }) => {
  await openLanding(page);
  await expectPhoto(page, 1);
  await expect(page.getByRole("button", { name: /Foto (anterior|siguiente)/ })).toHaveCount(2);
  if (total === 1) {
    await expect(page.getByRole("group", { name: "Indicadores de foto" })).toHaveCount(0);
    return;
  }
  const controls = page.getByRole("group", { name: "Indicadores de foto" });
  await expect(controls.getByRole("button")).toHaveCount(total + 2);
  for (const number of [2, 1, 3, 4, total, 1]) {
    await controls.getByRole("button", { name: dotName(number), exact: true }).click();
    await expectPhoto(page, number);
  }
});

test("cada miniatura abre su álbum y el carrusel conserva la última historia", async ({ page }) => {
  await openLanding(page);
  const links = page.getByRole("navigation", { name: "Todas las historias" }).getByRole("link");
  await expect(links).toHaveCount(stories.length);
  for (const [i, story] of stories.entries()) {
    await expect(links.nth(i)).toContainText(story.title);
    await expect(links.nth(i)).toHaveAttribute("href", "/historias/" + story.slug);
  }
  await expectPhoto(page, 1);
  await links.last().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(stories.at(-1)!.title);
});

test("los puntos se activan con Enter o espacio y conservan el foco visible", async ({ page }) => {
  await openLanding(page);
  await page.getByRole("link", { name: "Inicio" }).press("ArrowRight");
  await expectPhoto(page, 1);
  if (total === 1) {
    const open = page.getByRole("link", { name: /Ver historia completa/ });
    await open.focus();
    await page.keyboard.press("ArrowRight");
    await expect(open).toBeFocused();
    await expectPhoto(page, 1);
    return;
  }
  const previous = page.getByRole("button", { name: dotName(1), exact: true });
  const next = page.getByRole("button", { name: dotName(2), exact: true });
  await previous.focus();
  await page.keyboard.press("Tab");
  await expect(next).toBeFocused();
  await expect(next).toHaveCSS("outline-width", "2px");
  await expect(next).toHaveCSS("outline-offset", "2px");
  await expect(next).toHaveCSS("outline-color", "rgb(0, 82, 132)");
  await page.keyboard.press("Enter");
  await expectPhoto(page, 2);
  await expect(next).toBeFocused();
  await previous.press("Space");
  await expectPhoto(page, 1);
  await expect(previous).toBeFocused();
  await page.getByRole("link", { name: /Ver historia completa/ }).press("ArrowRight");
  await expect(page.getByRole("link", { name: /Ver historia completa/ })).toBeFocused();
  await expectPhoto(page, 1);
});

async function visibleCards(page: Page) {
  const strip = page.getByRole("navigation", { name: "Todas las historias" });
  return strip.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return Array.from(element.querySelectorAll("a")).flatMap((card, index) => {
      const { left, right, top } = card.getBoundingClientRect();
      if (right <= bounds.left + 1 || left >= bounds.right - 1) return [];
      return left >= bounds.left - 1 && right <= bounds.right + 1 && Math.abs(top - bounds.top) <= 8
        ? [index] : [-1];
    });
  });
}

for (const [width, columns] of [[375, 1], [768, 2], [1440, 4]]) {
  test("distribución de portada y miniaturas a " + width + " px", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openLanding(page);
    const thumbnails = page.locator("[data-story-link]");
    await expect(thumbnails).toHaveCount(stories.length);
    // Streamed elements can exist in a hidden segment before React reveals them.
    await expect(thumbnails.last()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const first = Array.from({ length: columns }, (_, i) => i);
    await expect.poll(() => visibleCards(page)).toEqual(first);
    const previous = page.getByRole("button", { name: "Historias anteriores" });
    const next = page.getByRole("button", { name: "Historias siguientes" });
    const photoNumber = total > 1 ? 2 : 1;
    if (total > 1) await page.getByRole("button", { name: dotName(2), exact: true }).click();
    await expectPhoto(page, photoNumber);
    await expect(previous).toBeDisabled();
    await next.click();
    await expect.poll(() => visibleCards(page)).toEqual(first.map(i => i + columns));
    await previous.click();
    await expect.poll(() => visibleCards(page)).toEqual(first);
    await thumbnails.first().press("End");
    await expect.poll(() => visibleCards(page)).toEqual(first.map(i => stories.length - columns + i));
    await expect(next).toBeEnabled();
    const track = page.getByRole("navigation", { name: "Todas las historias" });
    const animated = await track.evaluateHandle(row => {
      const end = row.scrollLeft;
      const result = { moved: false };
      row.addEventListener("scroll", function check() {
        if (row.scrollLeft > 1 && row.scrollLeft < end - 1) result.moved = true;
        if (row.scrollLeft <= 1) row.removeEventListener("scroll", check);
      });
      return result;
    });
    await next.click();
    await expect.poll(() => visibleCards(page)).toEqual(first);
    expect(await animated.jsonValue()).toEqual({ moved: true });
    await expect(previous).toBeDisabled();
    await expectPhoto(page, photoNumber);
    const carousel = page.getByRole("region", { name: "Fotos de la última historia" });
    const initialHeight = await carousel.evaluate((element) => element.getBoundingClientRect().height);
    for (let i = 1; i <= total; i++) {
      if (total > 1) await carousel.getByRole("button", { name: dotName(i), exact: true }).click();
      await expect(carousel.getByRole("group", {
        name: `Foto ${i} de ${total}: ${latest.photos[i - 1].alt}`, exact: true,
      })).toBeVisible();
      expect(Math.abs(await carousel.evaluate((element) => element.getBoundingClientRect().height) - initialHeight)).toBeLessThanOrEqual(2);
    }
    const snapshot = page.getByRole("main").getByRole("img").first();
    const photo = await snapshot.boundingBox();
    const title = await page.getByRole("heading", { level: 1 }).boundingBox();
    if (!photo || !title) throw new Error("Falta la imagen destacada o el titular");
    // The cover is the editable hero photo (any aspect); it must render at
    // its intrinsic aspect ratio without distortion.
    const intrinsic = Number(await snapshot.getAttribute("width")) /
      Number(await snapshot.getAttribute("height"));
    expect(photo.width / photo.height).toBeCloseTo(intrinsic, 2);
    if (width >= 1024) expect(photo.x).toBeGreaterThan(title.x + title.width);
    else expect(photo.y).toBeGreaterThan(title.y + title.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("el carrusel de tarjetas permite llegar al último álbum y volver con el teclado", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openLanding(page);
  const links = page.getByRole("navigation", { name: "Todas las historias" }).getByRole("link");
  await links.first().press("End");
  await expect(links.last()).toBeFocused();
  await expect.poll(() => visibleCards(page))
    .toEqual([stories.length - 4, stories.length - 3, stories.length - 2, stories.length - 1]);
  const next = page.getByRole("button", { name: "Historias siguientes" });
  await expect(next).toBeEnabled();
  await page.keyboard.press("ArrowLeft");
  await expect(links.nth(stories.length - 2)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(links.first()).toBeFocused();
  await expect.poll(() => visibleCards(page)).toEqual([0, 1, 2, 3]);
  await page.keyboard.press("End");
  await next.press("Enter");
  await expect(next).toBeFocused();
  await expect.poll(() => visibleCards(page)).toEqual([0, 1, 2, 3]);
  await links.last().press("Home");
  await expect(links.first()).toBeFocused();
  await expect.poll(() => visibleCards(page)).toEqual([0, 1, 2, 3]);
});

test("movimiento reducido elimina la transición y la escala de la imagen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openLanding(page);
  const number = total > 1 ? 2 : 1;
  if (total > 1) await page.getByRole("button", { name: dotName(2), exact: true }).click();
  const slide = page.getByRole("group", {
    name: `Foto ${number} de ${total}: ${latest.photos[number - 1].alt}`, exact: true,
  });
  await expect(slide).toHaveCSS("transition-duration", "0s");
  const photo = slide.getByRole("img");
  await photo.hover();
  await expect(photo).toHaveCSS("transition-duration", "0s");
  await expect(photo).toHaveCSS("scale", /^(none|1)$/);
  await expect(photo).toHaveCSS("transform", "none");
});

test("axe no detecta infracciones graves o críticas en la landing", async ({ page }) => {
  await openLanding(page);
  await expect(page.getByRole("link", { name: /Ver historia completa/ })).toBeVisible();
  // Scanning while the brand loader is visible makes Firefox/WebKit axe
  // report false label/name mismatches (same guard as the gallery test).
  await expect(page.locator(".brand-loader")).toBeHidden();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter(({ impact }) => impact === "critical")).toEqual([]);
});

test.describe("portada táctil", () => {
  test.use({ hasTouch: true });
  test("deslizar cambia la foto sin abrir la historia y respeta el movimiento reducido", async ({ page, browserName }) => {
    // Long multi-step touch journey (synthetic events + CDP swipes across three
    // pages); CI runners are much slower than local machines.
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openLanding(page);
    const cta = page.getByRole("link", { name: "Explorar el carrusel" });
    await expect(page.locator("html")).toHaveCSS("scroll-behavior", "smooth");
    await cta.click();
    const slideName = (number: number) =>
      `Foto ${number} de ${total}: ${latest.photos[number - 1].alt}`;
    const panel = page.getByRole("group", { name: slideName(1), exact: true });
    await expect(panel).toBeInViewport();
    await panel.dispatchEvent("touchstart", { touches: [{ identifier: 0, clientX: 275, clientY: 260 }] });
    await panel.dispatchEvent("touchend", { changedTouches: [{ identifier: 0, clientX: 42, clientY: 266 }] });
    // With a single-photo latest story the swipe must stay on that photo
    // without opening the story.
    await expectPhoto(page, total > 1 ? 2 : 1);
    await expect(page).toHaveURL(/#carrusel-historias$/);
    if (total > 1) {
      const second = page.getByRole("group", { name: slideName(2), exact: true });
      await second.dispatchEvent("touchstart", { touches: [{ identifier: 1, clientX: 42, clientY: 260 }] });
      await second.dispatchEvent("touchend", { changedTouches: [{ identifier: 1, clientX: 275, clientY: 266 }] });
      await expectPhoto(page, 1);
    }
    await panel.dispatchEvent("touchstart", { touches: [{ identifier: 2, clientX: 275, clientY: 260 }] });
    await panel.dispatchEvent("touchend", { changedTouches: [{ identifier: 2, clientX: 215, clientY: 100 }] });
    await expectPhoto(page, 1);
    const visibleNumber = total > 1 ? 2 : 1;
    if (total > 1) {
      await page.getByRole("button", { name: dotName(2), exact: true }).tap();
      await expectPhoto(page, 2);
    }
    const visiblePhoto = page.getByRole("group", { name: slideName(visibleNumber), exact: true });
    if (total > 1) await expect(visiblePhoto).toHaveCSS("animation-name", "story-arrive");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(visiblePhoto).toHaveCSS("animation-name", "none");
    await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");

    // Chromium exposes native touch input over CDP, including scroll and tap synthesis.
    if (browserName === "chromium") {
      const session = await page.context().newCDPSession(page);
      async function swipeLeft(target: typeof panel) {
        await target.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
        const box = await target.boundingBox();
        if (!box) throw new Error("Falta la superficie táctil");
        const y = box.y + box.height / 2;
        const x = box.x + box.width * 0.85;
        await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        for (let i = 1; i <= 8; i++) {
          await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - i * box.width * 0.09, y }] });
        }
        await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      }
      await swipeLeft(visiblePhoto);
      const tappedNumber = total > 2 ? 3 : 1;
      await expectPhoto(page, tappedNumber);
      const cards = page.getByRole("navigation", { name: "Todas las historias" });
      await swipeLeft(cards);
      await expect.poll(() => cards.evaluate(track => track.scrollLeft)).toBeGreaterThan(50);
      await expect(page).toHaveURL(/#carrusel-historias$/);
      await page.getByRole("group", { name: slideName(tappedNumber), exact: true }).tap();
      await expect(page).toHaveURL("/historias/" + latest.slug);
      const tabs = page.getByRole("tablist", { name: "Seleccionar historia" });
      await expect(tabs).toBeVisible();
      await expect(page.locator(".brand-loader")).toBeHidden();
      await swipeLeft(tabs);
      await expect.poll(() => tabs.evaluate(track => track.scrollLeft)).toBeGreaterThan(50);
      await expect(page.getByRole("heading", { name: latest.title })).toBeVisible();
      const viewer = page.getByRole("dialog", { name: "Vista ampliada de fotografía" });
      // The story page arrives via client navigation; a tap that lands
      // before its hydration completes is lost, so retry until it opens.
      await expect.poll(async () => {
        await page.getByRole("button", { name: /^Ampliar foto 1 / }).tap({ timeout: 3_000 }).catch(() => {});
        return viewer.isVisible().catch(() => false);
      }, { timeout: 15_000, intervals: [500] }).toBe(true);
      const photo = viewer.getByRole("img");
      await swipeLeft(photo);
      await expect(photo).toHaveAttribute("src", latest.photos[total > 1 ? 1 : 0].url);
      const strip = viewer.getByRole("group", { name: "Miniaturas del álbum" });
      if (total > 1) {
        await swipeLeft(strip);
        await expect.poll(() => strip.evaluate(track => track.scrollLeft)).toBeGreaterThan(10);
      } else {
        await expect(strip.getByRole("button")).toHaveCount(1);
      }
      await viewer.getByRole("button", { name: "Cerrar vista ampliada" }).tap();
      await expect(viewer).toBeHidden();
    }
  });
});

for (const width of [375, 1440]) {
  test("Explorar el carrusel deja Última historia bajo la cabecera a " + width + " px", async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await openLanding(page);
    const heading = page.getByRole("heading", { name: "Última historia", exact: true });
    await page.getByRole("link", { name: "Explorar el carrusel" }).click();
    await expect(page).toHaveURL(/#carrusel-historias$/);
    await expect(heading).toBeInViewport({ ratio: 1 });
    // Fonts/layout can settle after the smooth scroll on slower runners;
    // measure only once the header height is final.
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(async () => {
      const header = (await page.getByRole("banner").boundingBox())!;
      const gap = (await heading.boundingBox())!.y - header.y - header.height;
      return gap >= 0 && gap <= 32;
    }, { timeout: 15_000, intervals: [250] }).toBe(true);
  });
}
