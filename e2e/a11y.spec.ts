import { CONTACT_ENABLED } from "../lib/features";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function expectPointers(page: Page) {
  const controls = page.locator('a[href], button:enabled, summary, [role="button"], [role="link"]');
  await expect(controls.first()).toBeVisible();
  await expect.poll(() => controls.evaluateAll(elements =>
    elements.filter(element => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.cursor !== "pointer" && style.display !== "none" &&
        style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
    }).map(element => element.getAttribute("aria-label") || element.textContent?.trim()),
  )).toEqual([]);
}

for (const path of ["/", "/historias", "/historias/orihuela-del-tremedal", ...(CONTACT_ENABLED ? ["/contacto"] : []), "/admin", "/admin/restablecer"]) {
  test("accesibilidad de " + path, async ({ page }) => {
    await page.route(url => url.hostname.endsWith(".vercel-storage.com") ||
      (url.pathname === "/_next/image" && /^https?:/.test(url.searchParams.get("url") ?? "")),
    route => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"/>' }));
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectPointers(page);
    // /admin ships with the submit disabled until hydration (`ready`); scan
    // the hydrated, enabled state rather than the transient disabled one.
    if (path === "/admin") await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.filter(v => ["critical"].includes(v.impact ?? ""))).toEqual([]);
  });
}

test("cursor en el panel privado sin enviar formularios de contenido", async ({ page, baseURL }) => {
  const { ADMIN_USERNAME, ADMIN_PASSWORD, LIBERTY_TEST_RUN } = process.env;
  if (baseURL !== "https://localhost:3299" || !LIBERTY_TEST_RUN ||
      ADMIN_USERNAME !== "admin@libertyenruta.com" || ADMIN_PASSWORD !== LIBERTY_TEST_RUN) {
    throw new Error("Se requiere la sesión temporal del servidor de pruebas local.");
  }
  await page.route("**/api/admin/stories", route => route.abort());
  await page.goto("/admin");
  await page.getByLabel("Usuario").fill(ADMIN_USERNAME);
  await page.getByLabel("Contraseña").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Nueva historia" })).toBeVisible();
  await expectPointers(page);
  for (const section of ["ubicaciones", "mensajes"]) {
    await page.goto("/admin/" + section);
    await expect(page.getByRole("heading", { level: 1, name: new RegExp(section, "i") })).toBeVisible();
    await expectPointers(page);
  }
});
