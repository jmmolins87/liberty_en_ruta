import { expect, test, type Page } from "@playwright/test";
import stories from "../content/instagram-stories.json";

const [first, second] = stories;

// Hold just one photo at the network boundary. All other images load locally.
async function holdPhoto(page: Page, target: string) {
  let resume!: () => void;
  const ready = new Promise<void>(resolve => { resume = resolve; });
  await page.route(url => url.hostname !== "localhost" ||
    (url.pathname === "/_next/image" &&
      (/^https?:/.test(url.searchParams.get("url") ?? "") || url.searchParams.get("url") === target)),
    async route => {
      const url = new URL(route.request().url());
      if ((url.searchParams.get("url") ?? url.href) === target) await ready;
      await route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"/>',
      });
    });
  return resume;
}

test("cambiar de lugar solo muestra un spinner en la foto pendiente", async ({ page }) => {
  const resume = await holdPhoto(page, second.photos[0].url);
  const album = page.getByRole("tabpanel");
  const pending = album.getByRole("button", { name: /^Ampliar foto 1 / });
  try {
    await page.goto("/historias");
    await page.getByRole("tab").nth(1).click();
    await expect(album.getByRole("heading", { level: 1 })).toHaveText(second.title);
    await expect(pending.locator(".photo-spinner")).toBeVisible();
    await expect(page.locator(".brand-loader")).toBeHidden();
    await expect(album.getByRole("button", { name: /^Ampliar foto 2 / }).getByRole("img")).toHaveAttribute("aria-busy", "false");
    await pending.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("status", { name: "Cargando foto" })).toBeVisible();
    await expect(dialog).not.toContainText(/cargando/i);
    await expect(dialog.getByRole("button", { name: "Foto siguiente" })).toBeEnabled();
  } finally {
    resume();
  }
  await expect(page.getByRole("dialog").getByRole("status")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(pending.locator(".photo-spinner")).toHaveCount(0);
});

test("con el loader visible el scroll sigue libre y el logo va centrado con un overlay desenfocado sin capturar la página", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const loader = page.locator(".brand-loader");
  await expect(loader).toBeHidden();
  // Reproduce the Suspense state deterministically (marker -> CSS shows the loader).
  await page.evaluate(() => {
    const marker = document.createElement("span");
    marker.dataset.brandLoading = "";
    document.body.append(marker);
  });
  try {
    await expect(loader).toBeVisible();
    await expect(loader).toHaveCSS("pointer-events", "none");
    await expect.poll(() => page.evaluate(() =>
      getComputedStyle(document.documentElement).overflow)).not.toBe("hidden");
    // The indicator must not lock scroll behind it.
    await page.mouse.wheel(0, 600);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    const viewport = page.viewportSize()!;
    const box = (await loader.boundingBox())!;
    // Full-screen blurred overlay with the logo centred in the viewport.
    expect(Math.abs(box.width - viewport.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(box.height - viewport.height)).toBeLessThanOrEqual(2);
    await expect.poll(() => loader.evaluate(node =>
      getComputedStyle(node).backdropFilter)).toContain("blur");
    const logo = (await loader.locator("img").boundingBox())!;
    expect(Math.abs(logo.x + logo.width / 2 - viewport.width / 2)).toBeLessThan(2);
    expect(Math.abs(logo.y + logo.height / 2 - viewport.height / 2)).toBeLessThan(2);
  } finally {
    await page.evaluate(() => document.querySelector("[data-brand-loading]")?.remove());
  }
  await expect(loader).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(500);
});

test("la portada usa el logo ampliado y el carrusel espera cada foto sin texto", async ({ page }) => {
  const resume = await holdPhoto(page, first.photos[0].url);
  const carousel = page.getByRole("region", { name: "Fotos de la última historia" });
  const spinner = carousel.getByRole("group", {
    name: `Foto 1 de ${first.photos.length}: ${first.photos[0].alt}`, exact: true,
  }).locator(".photo-spinner");
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const loader = page.locator(".brand-loader");
    await expect(loader).toHaveText("");
    await expect.poll(async () => (await loader.locator("img").boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(120);
    await page.setViewportSize({ width: 375, height: 812 });
    await expect.poll(async () => (await loader.locator("img").boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(96);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await carousel.scrollIntoViewIfNeeded();
    await expect(spinner).toBeVisible();
    await expect(spinner.locator("span")).toHaveCSS("animation-name", "none");
    await expect(loader).toBeHidden();
    await expect(carousel).not.toContainText(/cargando/i);
  } finally {
    resume();
  }
  await expect(spinner).toHaveCount(0);
});
