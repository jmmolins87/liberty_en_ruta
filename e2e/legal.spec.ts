import { expect, test } from "@playwright/test";
import stories from "../content/instagram-stories.json";

// The first story can be a greeting without a place (Navidad, no map link).
const mapStory = stories.find(story => story.coordinates)!;
import AxeBuilder from "@axe-core/playwright";

test("las páginas legales son accesibles desde el pie y desde Contacto", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/contacto");
  // Dismiss the cookie notice first: at 375px it covers the footer links.
  const notice = page.getByRole("complementary", { name: "Uso de cookies" });
  await notice.getByRole("button", { name: "Rechazar" }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("link", { name: /política de privacidad/ })).toHaveAttribute("href", "/privacidad");
  const footer = page.getByRole("contentinfo");
  for (const [title, path] of [["Aviso legal", "/aviso-legal"], ["Política de privacidad", "/privacidad"], ["Política de cookies", "/cookies"]]) {
    await footer.getByRole("link", { name: title }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(page.locator(".brand-loader")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    const audit = await new AxeBuilder({ page }).analyze();
    expect(audit.violations.filter(item => ["critical"].includes(item.impact ?? ""))).toEqual([]);
  }
});

test("rechazar, permitir y retirar mapas controla las solicitudes y persiste al recargar", async ({ page, context }) => {
  let requests = 0;
  await page.route(url => url.hostname !== "localhost" || (url.pathname === "/_next/image" &&
    /^https?:/.test(url.searchParams.get("url") ?? "")), route => {
    if (new URL(route.request().url()).hostname === "www.openstreetmap.org") {
      requests++;
      return route.fulfill({ contentType: "text/html", body: "<title>Mapa local</title>" });
    }
    return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg"/>' });
  });
  await page.goto("/historias/" + mapStory.slug);
  const notice = page.getByRole("complementary", { name: "Uso de cookies" });
  const settings = page.getByRole("dialog", { name: "Preferencias de cookies" });
  const maps = settings.getByRole("checkbox", { name: "Mapas de OpenStreetMap" });
  const analytics = settings.getByRole("checkbox", { name: "Estadísticas propias agregadas" });
  const save = settings.getByRole("button", { name: "Guardar preferencias" });
  const map = page.getByRole("link", { name: "Ver en el mapa" });
  await expect(notice).toBeVisible();
  expect((await context.cookies()).find(c => c.name === "liberty-consent")).toBeUndefined();
  await notice.getByRole("button", { name: "Configurar" }).click();
  await expect(maps).not.toBeChecked();
  await expect(analytics).not.toBeChecked();
  await maps.press("Space");
  await page.keyboard.press("Escape");
  await expect(settings).toBeHidden();
  await notice.getByRole("button", { name: "Rechazar" }).click();
  await expect(notice).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".brand-loader")).toBeHidden();
  await expect(notice).toHaveCount(0);
  await map.click();
  await expect(page.getByText("Mapa externo desactivado")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(requests).toBe(0);
  await page.getByRole("button", { name: "Configurar mapas y cookies" }).click();
  await expect(maps).not.toBeChecked();
  await maps.press("Space");
  await save.press("Enter");
  await expect(page.locator("iframe")).toBeVisible();
  await expect.poll(() => requests).toBe(1);
  await page.getByRole("button", { name: "Cerrar mapa" }).click();
  await page.getByRole("contentinfo").getByRole("button", { name: "Configurar cookies" }).click();
  await expect(maps).toBeChecked();
  await maps.uncheck();
  await save.click();
  await page.reload();
  await map.click();
  await expect(page.getByText("Mapa externo desactivado")).toBeVisible();
  expect(requests).toBe(1);
  expect((await context.cookies()).find(c => c.name === "liberty-consent")).toMatchObject({
    secure: true, sameSite: "Lax", value: "v2-essential",
  });
});

test("el aviso legal identifica el sitio y permite contactar y consultar las políticas con teclado", async ({ page }) => {
  await page.goto("/aviso-legal");
  const article = page.getByRole("article");
  await expect(page).toHaveTitle("Aviso legal · Liberty en ruta");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://www.libertyenruta.com/aviso-legal");
  await expect(article).toContainText("www.libertyenruta.com");
  await expect(article).not.toContainText("admin@");
  await expect(article).not.toContainText("undefined");
  const email = article.getByRole("link", { name: "hola@libertyenruta.com" });
  await expect(email).toHaveAttribute("href", "mailto:hola@libertyenruta.com");
  await expect(article.getByRole("link", { name: "política de privacidad" })).toHaveAttribute("href", "/privacidad");
  await expect(article.getByRole("link", { name: "política de cookies" })).toHaveAttribute("href", "/cookies");
  for (const width of [320, 375, 1440]) {
    await page.setViewportSize({ width, height: 812 });
    expect(await article.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await email.focus();
  await page.keyboard.press("Tab");
  await expect(article.getByRole("link", { name: "formulario de contacto" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/contacto");
});
