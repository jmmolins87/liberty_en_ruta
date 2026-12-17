import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const landing = new URL(process.env.LANDING_URL ?? "http://localhost:3000");
const stories = [
  { title: "Costa da Morte y sus faros", slug: "costa-da-morte" },
  { title: "Pirineos Aragoneses en otoño", slug: "pirineos-aragoneses" },
  { title: "Acantilados del Algarve", slug: "algarve-atlantico" },
  { title: "Picos de Europa entre niebla", slug: "picos-de-europa" },
];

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
}

async function expectStory(page: Page, number: number) {
  const carousel = page.getByRole("region", { name: "Carrusel de historias de viaje" });
  await expect(carousel.locator("[data-slide-index]:visible")).toHaveCount(1);
  const slide = carousel.getByRole("group", { name: number + " de 4" });
  const story = stories[number - 1];
  await expect(slide.getByRole("heading", { level: 3 })).toHaveText(story.title);
  await expect(slide.getByRole("link", { name: /Ver historia completa/ })).toHaveAttribute(
    "href", "/historias/" + story.slug,
  );
  await expect(page.locator("#carousel-counter")).toHaveCount(1);
  await expect(page.locator("#carousel-counter")).toHaveText("Historia 0" + number + " / 04");
  await expect(carousel.locator('[data-dot][aria-current="true"]')).toHaveAccessibleName(
    "Historia " + number,
  );
  const thumbnails = page.locator("[data-jump]");
  await expect(thumbnails).toHaveCount(4);
  await expect(page.locator('[data-jump][aria-current="true"]')).toHaveCount(1);
  await expect(thumbnails.nth(number - 1)).toHaveAttribute("aria-current", "true");
  await expect(thumbnails.nth(number - 1)).toHaveCSS("border-color", "rgb(0, 82, 132)");
  await expect.poll(() => thumbnails.evaluateAll((items) =>
    items.filter((item) => getComputedStyle(item).borderColor === "rgb(0, 82, 132)").length,
  )).toBe(1);
}

test("metadatos, navegación, portada y pie de página", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await openLanding(page);
  await expect(page).toHaveTitle("Liberty en ruta — Diario de viajes en autocaravana");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator("meta[charset]")).toHaveAttribute("charset", /^utf-8$/i);
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    "content", /width=device-width,\s*initial-scale=1(?:\.0)?/,
  );
  const nav = page.getByRole("navigation");
  await expect(nav.getByRole("link")).toHaveText(["Inicio", "Historias", "Contacto"]);
  await expect(nav.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("DIARIO DE AUTOCARAVANA")).toBeVisible();
  await expect(page.getByText("Última salida · Galicia")).toBeVisible();
  await expect(page.getByText("43°07'N · 9°13'O")).toBeVisible();
  const main = page.getByRole("main");
  await expect(main).toContainText(/4\s*historias/);
  await expect(main).toContainText(/24\s*fotografías/);
  await expect(main).toContainText(/3\.420\s*km/);
  await page.getByRole("link", { name: "Explorar el carrusel" }).click();
  await expect(page).toHaveURL(/#carrusel-historias$/);
  await expect(page.getByRole("banner")).toBeInViewport({ ratio: 1 });
  const footer = page.getByRole("contentinfo");
  await expect(footer).toContainText("Liberty en ruta · Historias en autocaravana");
  await expect(footer).toContainText("@Liberty_en_ruta");
  await footer.scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator("img:visible").evaluateAll((images) =>
    images.filter((img) => img instanceof HTMLImageElement && !img.naturalWidth)
      .map((img) => img.getAttribute("src")),
  )).toEqual([]);
  expect(errors).toEqual([]);
});

test("flechas, puntos y miniaturas mantienen una única historia activa", async ({ page }) => {
  await openLanding(page);
  await expectStory(page, 1);
  await page.getByRole("button", { name: "Siguiente historia" }).click();
  await expectStory(page, 2);
  await page.getByRole("button", { name: "Historia anterior" }).click();
  await expectStory(page, 1);
  await page.getByRole("button", { name: "Historia 3" }).click();
  await expectStory(page, 3);
  await page.getByRole("button", { name: /Picos de Europa/ }).click();
  await expectStory(page, 4);
  await page.getByRole("button", { name: "Siguiente historia" }).click();
  await expectStory(page, 1);
});

test("las flechas solo actúan dentro del carrusel y conservan el foco visible", async ({ page, browserName }) => {
  await openLanding(page);
  await page.getByRole("link", { name: "Inicio" }).press("ArrowRight");
  await expectStory(page, 1);
  const previous = page.getByRole("button", { name: "Historia anterior" });
  const next = page.getByRole("button", { name: "Siguiente historia" });
  await previous.focus();
  // WebKit on macOS uses Option+Tab to include buttons in sequential navigation.
  await page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
  await expect(next).toBeFocused();
  await expect(next).toHaveCSS("outline-width", "2px");
  await expect(next).toHaveCSS("outline-offset", "2px");
  await expect(next).toHaveCSS("outline-color", "rgb(0, 82, 132)");
  await page.keyboard.press("ArrowRight");
  await expectStory(page, 2);
  await expect(next).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expectStory(page, 1);
  await expect(next).toBeFocused();
  await page.getByRole("link", { name: /Ver historia completa/ }).press("ArrowRight");
  await expect(page.getByRole("link", { name: /Ver historia completa/ })).toBeFocused();
  await expectStory(page, 2);
});

for (const [width, columns] of [[375, 1], [768, 2], [1440, 4]]) {
  test("distribución de portada y miniaturas a " + width + " px", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openLanding(page);
    const thumbnails = page.locator("[data-jump]");
    await expect(thumbnails).toHaveCount(4);
    const positions = await thumbnails.evaluateAll((buttons) =>
      buttons.map((button) => Math.round(button.getBoundingClientRect().left)),
    );
    expect(new Set(positions).size).toBe(columns);
    const carousel = page.getByRole("region", { name: "Carrusel de historias de viaje" });
    await page.evaluate(() => document.fonts.ready);
    const initialHeight = await carousel.evaluate((element) => element.getBoundingClientRect().height);
    for (let i = 1; i <= 4; i++) {
      await carousel.getByRole("button", { name: "Historia " + i }).click();
      await expect(carousel.getByRole("group", { name: i + " de 4" })).toBeVisible();
      expect(await carousel.evaluate((element) => element.getBoundingClientRect().height)).toBe(initialHeight);
    }
    const snapshot = page.getByRole("main").getByRole("img").first();
    const photo = await snapshot.boundingBox();
    const title = await page.getByRole("heading", { level: 1 }).boundingBox();
    if (!photo || !title) throw new Error("Falta la imagen destacada o el titular");
    expect(photo.width / photo.height).toBeCloseTo(4 / 3, 2);
    if (width >= 1024) expect(photo.x).toBeGreaterThan(title.x + title.width);
    else expect(photo.y).toBeGreaterThan(title.y + title.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("movimiento reducido elimina la transición y la escala de la imagen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openLanding(page);
  await page.getByRole("button", { name: "Siguiente historia" }).click();
  const slide = page.getByRole("group", { name: "2 de 4" });
  await expect(slide).toHaveCSS("transition-duration", "0s");
  const photo = slide.getByRole("img");
  await photo.hover();
  await expect(photo).toHaveCSS("transition-duration", "0s");
  await expect(photo).toHaveCSS("scale", /^(none|1)$/);
  await expect(photo).toHaveCSS("transform", "none");
});

test("axe no detecta infracciones graves o críticas en la landing", async ({ page }) => {
  await openLanding(page);
  await expect(page.getByRole("button", { name: "Siguiente historia" })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter(({ impact }) => impact === "critical" || impact === "serious")).toEqual([]);
});
