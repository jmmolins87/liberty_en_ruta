import { CONTACT_ENABLED } from "../lib/features";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const url = new URL("/contacto", process.env.LANDING_URL ?? "http://localhost:3000");

async function enterMessage(page: Page) {
  await page.getByLabel("Nombre", { exact: true }).fill("Lucía");
  await page.getByLabel("Correo electrónico").fill("lucia@example.org");
  await page.getByLabel("Asunto").fill("Cabo de Gata");
  await page.getByLabel("Mensaje", { exact: true }).fill("Parada junto al mar al amanecer.");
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
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contacto");
  });

  test("enlaces, teclado y accesibilidad en escritorio y móvil", async ({ page }) => {
    await expect(page.getByRole("link", { name: "Contacto" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "@Liberty_en_ruta" })).toHaveAttribute("href", "https://www.instagram.com/liberty_en_ruta/");
    await expect(page.getByRole("link", { name: "hola@libertyenruta.com" })).toHaveAttribute("href", "mailto:hola@libertyenruta.com");
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(page.locator("input[type=file]")).toHaveCount(0);
    await expect(page.locator(".brand-loader")).toBeHidden();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await page.getByLabel("Mensaje", { exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("checkbox")).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByRole("checkbox")).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Enviar mensaje" })).toBeFocused();
    await page.getByLabel("Correo electrónico").focus();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByLabel("Nombre", { exact: true })).toBeFocused();
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
    }
  });

  test("errores accesibles, consentimiento y ausencia de adjuntos", async ({ page }) => {
    await page.getByLabel("Correo electrónico").fill("no-es-email");
    await page.getByRole("button", { name: "Enviar mensaje" }).click();
    await expect(page.getByText("Nombre es requerido")).toBeVisible();
    await expect(page.getByLabel("Nombre", { exact: true })).toBeFocused();
    await expect(page.getByText("Correo electrónico inválido")).toBeVisible();
    await expect(page.getByText(/Confirma tu consentimiento/)).toBeVisible();
    await expect(page.locator("input[type=file]")).toHaveCount(0);
  });

  test("recibe una consulta privada y permite responder desde el panel", async ({ page }) => {
    const { ADMIN_USERNAME, ADMIN_PASSWORD, LIBERTY_TEST_RUN } = process.env;
    if (url.origin !== "https://localhost:3299" || !LIBERTY_TEST_RUN ||
        ADMIN_USERNAME !== "admin@libertyenruta.com" || ADMIN_PASSWORD !== LIBERTY_TEST_RUN) throw new Error("Se requiere el panel local.");
    await enterMessage(page);
    await page.getByRole("button", { name: "Enviar mensaje" }).click();
    await expect(page.getByRole("status")).toContainText("¡Mensaje recibido!");
    await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("");
    await expect(page.getByRole("checkbox")).not.toBeChecked();
    await page.goto("/admin");
    await page.getByLabel("Usuario").fill(ADMIN_USERNAME);
    await page.getByLabel("Contraseña").fill(ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.getByRole("link", { name: "Mensajes" }).click();
    const message = page.getByRole("article").filter({ hasText: "Cabo de Gata" }).first();
    await expect(message).toContainText("Parada junto al mar al amanecer.");
    await message.getByText("Responder", { exact: true }).click();
    await message.getByLabel("Respuesta para lucia@example.org").fill("Gracias por escribirnos.");
    await message.getByRole("button", { name: "Enviar respuesta" }).click();
    await expect(message.getByRole("status")).toHaveText("Respuesta enviada.");
    await page.reload();
    await expect(message).toContainText("Gracias por escribirnos.");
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
