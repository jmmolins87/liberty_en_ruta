import { createHash, randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";

test("recuperar la contraseña por correo, iniciar sesión y rechazar la reutilización", async ({ page, baseURL }) => {
  const { LIBERTY_DATA_DIR, ADMIN_USERNAME, LIBERTY_TEST_RUN } = process.env;
  if (!LIBERTY_TEST_RUN || LIBERTY_DATA_DIR !== path.resolve(".data", "e2e-" + LIBERTY_TEST_RUN) ||
      ADMIN_USERNAME !== "admin@libertyenruta.com" || baseURL !== "https://localhost:3299" ||
      process.env.VERCEL || process.env.INBOX_READ_WRITE_TOKEN) throw new Error("Se requiere el entorno local de pruebas.");
  const mailbox = path.join(LIBERTY_DATA_DIR, "recovery-mail.txt");
  const auth = path.join(LIBERTY_DATA_DIR, "auth");
  const file = path.join(auth, "member-" + createHash("sha256").update(ADMIN_USERNAME).digest("hex") + ".json");
  const original = await readFile(file);
  const password = randomUUID();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/admin");
  const disclosure = page.getByRole("button", { name: "¿Has olvidado tu contraseña?" });
  await disclosure.press("Enter");
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByRole("status")).toContainText("Revisa el correo");
  const link = await readFile(mailbox, "utf8");
  await unlink(mailbox);
  expect(new URL(link).origin).toBe(baseURL);

  try {
    await page.goto(link);
    await expect(page).toHaveURL("/admin/restablecer");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    await page.getByLabel("Nueva contraseña").fill(password);
    await page.getByLabel("Repite la contraseña").fill(randomUUID());
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("no coinciden");
    await page.getByLabel("Repite la contraseña").fill(password);
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.getByRole("status")).toContainText("Contraseña actualizada");
    await page.getByRole("link", { name: /Volver al acceso/ }).click();
    await page.getByLabel("Usuario").fill(ADMIN_USERNAME);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("heading", { name: "Nueva historia" })).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(link);
    await expect(page).toHaveURL("/admin/restablecer");
    await page.getByLabel("Nueva contraseña").fill(password);
    await page.getByLabel("Repite la contraseña").fill(password);
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("ya no es válido");
  } finally {
    await writeFile(file, original, { mode: 0o600 });
  }
});

test("el estado inicial del panel muestra el logo y respeta el movimiento reducido", async ({ browser, baseURL }) => {
  // Without hydration the streamed fallback remains visible for inspection.
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, ignoreHTTPSErrors: true });
  try {
    await page.goto("/admin");
    const loader = page.locator(".brand-loader");
    await expect(loader).toBeVisible();
    await expect.poll(() => loader.locator("img").evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect.poll(() => loader.evaluate(node => node.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => loader.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
  } finally {
    await page.close();
  }
});

test("una carga breve mantiene el logo visible al menos 500 ms y después lo oculta", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/admin");
  await expect(page.getByLabel("Usuario")).toBeVisible();
  const overlay = page.locator(".brand-loader");
  await expect(overlay).toBeHidden();
  // Simulate Suspense resolving just after the first frame, independent of server speed.
  const elapsed = await overlay.evaluate(node => new Promise<number>(resolve => {
    const marker = document.createElement("span");
    marker.dataset.brandLoading = "";
    document.body.append(marker);
    const start = performance.now();
    function frame() {
      if (getComputedStyle(node).visibility === "hidden") return resolve(performance.now() - start);
      marker.remove();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(() => requestAnimationFrame(frame));
  }));
  expect(elapsed).toBeGreaterThanOrEqual(500);
  await expect(overlay).toBeHidden();
});

test("Acceder permite activar con un código y retira el correo invitado y la demo", async ({ page, browser, baseURL }) => {
  const { LIBERTY_DATA_DIR, ADMIN_USERNAME, LIBERTY_TEST_RUN } = process.env;
  if (!LIBERTY_TEST_RUN || LIBERTY_DATA_DIR !== path.resolve(".data", "e2e-" + LIBERTY_TEST_RUN) ||
      ADMIN_USERNAME !== "admin@libertyenruta.com" || baseURL !== "https://localhost:3299" ||
      process.env.VERCEL || process.env.INBOX_READ_WRITE_TOKEN) throw new Error("Se requiere el entorno local de pruebas.");
  const auth = path.join(LIBERTY_DATA_DIR, "auth");
  const file = path.join(auth, "member-" + createHash("sha256").update(ADMIN_USERNAME).digest("hex") + ".json");
  const original = await readFile(file);
  const demo = await browser.newPage({ baseURL, ignoreHTTPSErrors: true });
  const password = randomUUID();
  await unlink(file);
  try {
    await demo.goto("/admin");
    await demo.getByRole("button", { name: "Volver al acceso" }).click();
    await demo.getByLabel("Usuario").fill("demo");
    await demo.getByLabel("Contraseña").fill("demo");
    await demo.getByRole("button", { name: "Entrar" }).click();
    await expect(demo.getByText(/Modo demo/)).toBeVisible();
    await expect(demo.getByRole("button", { name: "Publicar historia" })).toHaveCount(0);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/contacto");
    const access = page.getByRole("banner").getByRole("link", { name: "Acceder" });
    await expect(access).toBeVisible();
    await expect(access).toHaveAttribute("href", "/admin");
    await access.click();
    const modal = page.getByRole("dialog");
    await expect(modal).toHaveAccessibleName("Este diario es para ti");
    await expect(modal).not.toContainText(ADMIN_USERNAME);
    await expect(modal).not.toContainText("gift@example.test");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    await modal.getByLabel("Tu correo personal").fill("gift@example.test");
    await modal.getByRole("button", { name: "Enviar código" }).click();
    const code = modal.getByLabel("Código de activación");
    await expect(code).toBeFocused();
    const mailbox = path.join(LIBERTY_DATA_DIR, "activation-code.txt");
    const value = await readFile(mailbox, "utf8");
    await unlink(mailbox);
    expect(value).toMatch(/^\d{6}$/);
    await expect(modal.locator("input[type=password]")).toHaveCount(2);
    await code.fill(value);
    await modal.getByLabel("Nueva contraseña").fill(password);
    await modal.getByLabel("Repite la contraseña").fill(randomUUID());
    const submit = modal.getByRole("button", { name: "Activar mi cuenta" });
    await submit.click();
    await expect(modal.getByRole("alert")).toContainText("no coinciden");
    await modal.getByLabel("Repite la contraseña").fill(password);
    await code.fill(value === "000000" ? "000001" : "000000");
    await submit.click();
    await expect(modal.getByRole("alert")).toContainText("Código incorrecto");
    await code.fill(value);
    await submit.click();
    await expect(modal.getByRole("status")).toContainText("Cuenta activada");
    await expect(modal.getByRole("status")).toContainText(ADMIN_USERNAME);
    await demo.reload();
    await expect(demo.getByRole("button", { name: "Entrar" })).toBeVisible();
    await modal.getByRole("link", { name: "Iniciar sesión" }).click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Activar mi regalo" })).toHaveCount(0);
    await page.getByLabel("Usuario").fill("gift@example.test");
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("incorrectos");
    await page.getByLabel("Usuario").fill(ADMIN_USERNAME);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("button", { name: "Publicar historia" })).toBeVisible();
  } finally {
    await demo.close();
    await writeFile(file, original, { mode: 0o600 });
    await unlink(path.join(auth, "activation-codes.json")).catch(error => {
      if (error.code !== "ENOENT") throw error;
    });
  }
});
