import { CONTACT_ENABLED } from "../lib/features";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const url = new URL("/contacto", process.env.LANDING_URL ?? "http://localhost:3000");

async function enterMessage(page: Page) {
  await page.getByLabel("Nombre", { exact: true }).fill("Lucía");
  await page.getByLabel("Correo electrónico").fill("lucia@example.org");
  await page.getByLabel("Zona o título").fill("Cabo de Gata");
  await page.getByLabel("Cuéntanos").fill("Parada junto al mar al amanecer.");
  await page.getByRole("checkbox").check();
}

if (!CONTACT_ENABLED) {
  test("Contacto no aparece en la navegación ni admite visitas directas", async ({ page }) => {
    await page.route(url => url.hostname.endsWith(".vercel-storage.com") || url.pathname === "/_next/image",
      route => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
    await page.goto("/historias");
    await expect(page.getByRole("navigation")).toBeVisible();
    await expect(page.locator('a[href="/contacto"]')).toHaveCount(0);
    const response = await page.goto(url.href);
    expect(response?.status()).toBe(404);
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.getByText("Comparte tu ruta o escríbenos")).toHaveCount(0);
  });
} else {
  test.describe("Contacto habilitado", contactTests);
}

function contactTests() {
  test.beforeEach(async ({ page }) => {
    await page.route(/instagram\.com/, route => route.abort());
    await page.goto(url.href);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Comparte tu ruta o escríbenos");
  });

  test("enlaces, teclado y accesibilidad en escritorio y móvil", async ({ page }) => {
    await expect(page.getByRole("link", { name: "Contacto" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://www.instagram.com/liberty_en_ruta/");
    await expect(page.getByRole("link", { name: /como miembro/ })).toHaveAttribute("href", "/admin");
    const route = page.getByRole("radio", { name: "Proponer una ruta" });
    await expect(route).toBeChecked();
    await route.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Enviar mis fotos" })).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Nombre", { exact: true })).toBeFocused();
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
    }
  });

  test("errores accesibles, consentimiento y adjuntos inválidos", async ({ page }) => {
    await page.getByLabel("Correo electrónico").fill("no-es-email");
    await page.getByRole("button", { name: "Enviar mensaje" }).click();
    await expect(page.getByText("Nombre es requerido")).toBeVisible();
    await expect(page.getByLabel("Nombre", { exact: true })).toBeFocused();
    await expect(page.getByText("Correo electrónico inválido")).toBeVisible();
    await expect(page.getByText(/Confirma tu consentimiento/)).toBeVisible();
    const file = page.getByLabel("Fotografía de la ruta");
    await file.setInputFiles({ name: "foto.pdf", mimeType: "application/pdf", buffer: Buffer.from("pdf") });
    await expect(page.getByText("Elige un archivo JPG, PNG o WebP.")).toBeVisible();
    await file.setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
    await expect(page.getByText("Máximo 10 MB", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Quitar fotografía" }).click();
    await expect(file).toHaveValue("");
  });

  test("envía una propuesta privada con foto grande y reinicia el formulario", async ({ page }) => {
    expect(["localhost", "127.0.0.1", "[::1]"]).toContain(url.hostname);
    await enterMessage(page);
    // A real PNG with trailing padding forces client-side resizing before the server body limit.
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
    await page.getByLabel("Fotografía de la ruta").setInputFiles({
      name: "mar.png", mimeType: "image/png", buffer: Buffer.concat([png, Buffer.alloc(4_300_000)]),
    });
    await expect(page.getByText("mar.png")).toBeVisible();
    await page.getByRole("button", { name: "Enviar mensaje" }).click();
    await expect(page.getByRole("status")).toContainText("¡Mensaje recibido!");
    await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("");
    await expect(page.getByLabel("Fotografía de la ruta")).toHaveValue("");
    await expect(page.getByRole("checkbox")).not.toBeChecked();
  });

  test.describe("sin JavaScript", () => {
    test.use({ javaScriptEnabled: false });
    test("el servidor rechaza la propuesta sin consentimiento", async ({ page }) => {
      expect(["localhost", "127.0.0.1", "[::1]"]).toContain(url.hostname);
      await enterMessage(page);
      await page.getByRole("checkbox").uncheck();
      await page.getByRole("button", { name: "Enviar mensaje" }).click();
      await expect(page.getByRole("alert")).toContainText("Revisa los campos");
      expect(page.url()).toEqual(url.href);
    });
  });
}
