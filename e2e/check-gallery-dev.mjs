import { chromium, expect } from "@playwright/test";

// Keep browser caching enabled. Intercepting requests with page.route() disables
// the instant-navigation checks that next dev performs on a normal visit.
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ baseURL: "http://localhost:3000" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (/blocking-prerender|uncached data during prerendering|skips Instant Navigation validation/i.test(message.text())) {
      errors.push(message.text());
    }
  });

  const album = page.getByRole("tabpanel").getByRole("heading", { level: 1 });
  for (const route of ["/historias", "/historias/orihuela-del-tremedal"]) {
    const response = await page.goto(route);
    expect(response.status()).toBe(200);
    await expect(album).toBeVisible();
    await expect(page.locator("nextjs-portal").first(), "Se requiere next dev en el puerto 3000").toBeAttached();
  }
  await page.getByRole("link", { name: "Historias", exact: true }).click();
  await expect(page).toHaveURL("/historias");
  await expect(album).toBeVisible();
  await page.getByRole("link", { name: "Inicio", exact: true }).click();
  await expect(page).toHaveURL("/");
  expect(errors).toEqual([]);
} finally {
  await browser.close();
}
