import { createHash, randomUUID } from "node:crypto";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";

test("recuperar la contraseña por correo, iniciar sesión y rechazar la reutilización", async ({ page, baseURL }) => {
  const { LIBERTY_DATA_DIR, ADMIN_USERNAME, LIBERTY_TEST_RUN } = process.env;
  if (!LIBERTY_TEST_RUN || LIBERTY_DATA_DIR !== path.resolve(".data", "e2e-" + LIBERTY_TEST_RUN) ||
      ADMIN_USERNAME !== "admin@libertyenruta.com" || baseURL !== "https://localhost:3299" ||
      process.env.VERCEL || process.env.LIBERTY_SUPABASE_SECRET_KEY) throw new Error("Se requiere el entorno local de pruebas.");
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
  await expect(page.getByRole("status")).toContainText("Revisa admin@libertyenruta.com");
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

test("con movimiento reducido el loader no aparece", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/admin");
  await expect(page.getByLabel("Usuario")).toBeVisible();
  await expect(page.locator(".brand-loader")).toBeHidden();
});

test("una carga breve mantiene el logo visible al menos 500 ms y después lo oculta", async ({ page }) => {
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

async function withDemo(browser: Browser, baseURL: string | undefined,
  run: (demo: Page, directory: string, origin: string, username: string) => Promise<void>) {
  const { LIBERTY_DATA_DIR, ADMIN_USERNAME, LIBERTY_TEST_RUN } = process.env;
  if (!LIBERTY_TEST_RUN || LIBERTY_DATA_DIR !== path.resolve(".data", "e2e-" + LIBERTY_TEST_RUN) ||
      ADMIN_USERNAME !== "admin@libertyenruta.com" || baseURL !== "https://localhost:3299" ||
      process.env.VERCEL || process.env.LIBERTY_SUPABASE_SECRET_KEY) throw new Error("Se requiere el entorno local de pruebas.");
  // Each browser starts with a fresh account and its own per-instance rate limiter.
  const directory = await mkdtemp(path.resolve(".data", "e2e-activation-"));
  const origin = "https://localhost:3300";
  const demo = await browser.newPage({ baseURL: origin, ignoreHTTPSErrors: true });
  const server = fork("e2e/server.mjs", ["--activation"], {
    execArgv: [], env: { ...process.env, LIBERTY_DATA_DIR: directory },
  });
  const exited = once(server, "exit");
  try {
    const [status] = await Promise.race([once(server, "message"), exited]);
    expect(status).toBe("ready");
    await demo.route("**/api/admin/instagram", route => route.request().method() === "GET"
      ? route.fulfill({ json: {
          disabled: true, publicCheckFailed: true, connectAvailable: false,
          profileUrl: "https://www.instagram.com/liberty_en_ruta/",
        } })
      : route.continue());
    await demo.goto("/admin");
    await expect(demo.getByRole("dialog", { name: "Este diario es para ti" })).toBeVisible();
    await demo.keyboard.press("Escape");
    await expect(demo.getByLabel("Usuario")).toBeFocused();
    await demo.keyboard.insertText("demo");
    await demo.keyboard.press("Tab");
    await expect(demo.getByLabel("Contraseña")).toBeFocused();
    await demo.keyboard.insertText("demo");
    await demo.keyboard.press("Tab");
    await expect(demo.getByRole("button", { name: "Mostrar" })).toBeFocused();
    await demo.keyboard.press("Tab");
    await expect(demo.getByRole("button", { name: "Entrar" })).toBeFocused();
    await demo.keyboard.press("Enter");
    await expect(demo.getByText("Modo demo.", { exact: true })).toBeVisible();
    await expect(demo.getByRole("button", { name: "Publicar historia" })).toBeVisible();
    await run(demo, directory, origin, ADMIN_USERNAME);
  } finally {
    server.kill();
    await exited;
    await demo.close();
    await rm(directory, { recursive: true, force: true });
  }
}

test("la demo permite recorrer el panel sin acceder a mensajes privados ni escribir", async ({ browser, baseURL }) => {
  await withDemo(browser, baseURL, async (demo, directory, origin) => {
    const requests: string[] = [];
    demo.on("request", request => {
      if (request.method() === "POST" && !request.url().endsWith("/photo-location")) requests.push(request.url());
    });
    const close = demo.getByRole("button", { name: "Volver al formulario" });
    const nav = demo.getByRole("navigation", { name: "Área de miembros" });
    await expect(nav.getByRole("link")).toHaveText(["Editar historias", "Mensajes", "Ubicaciones", "Contenido portada", "Estadísticas"]);
    const review = demo.getByRole("region", { name: "Novedades de Instagram" });
    await review.getByRole("button", { name: /Importar selección/ }).click();
    await expect(review).toContainText("La selección no se ha importado");
    await nav.getByRole("link", { name: "Editar historias" }).click();
    // The first story can be a single-photo greeting (Navidad); editing
    // rows needs the next album.
    await demo.getByRole("main").getByRole("link", { name: /Editar historia/ }).nth(1).click();
    await expect(demo.getByRole("textbox", { name: "Título", exact: true })).toBeVisible();
    const rows = demo.getByRole("list", { name: "Orden de las fotos" }).getByRole("listitem");
    await expect(rows.nth(1)).toBeVisible();
    const count = await rows.count();
    const second = await rows.nth(1).getByRole("textbox").inputValue();
    const remove = rows.first().getByRole("button", { name: "Quitar foto 1", exact: true });
    await remove.press("Enter");
    const prompt = demo.getByRole("dialog", { name: "¿Quitar la foto 1?" });
    await expect(prompt).toContainText("La siguiente foto será la portada");
    await demo.keyboard.press("Escape");
    await expect(remove).toBeFocused();
    await expect(rows).toHaveCount(count);
    await remove.click();
    await prompt.getByRole("button", { name: "Quitar foto" }).click();
    await expect(rows).toHaveCount(count - 1);
    await expect(rows.first().getByRole("textbox")).toHaveValue(second);
    const save = demo.getByRole("button", { name: "Guardar cambios" });
    await save.click();
    const confirm = demo.getByRole("dialog", { name: "¿Guardar los cambios?" });
    await confirm.getByRole("button", { name: "Cancelar" }).click();
    await expect(close).toBeHidden();
    await rows.first().getByRole("textbox").press("Enter");
    await confirm.getByRole("button", { name: "Guardar cambios" }).click();
    await close.click();
    await demo.goto("/admin/estadisticas");
    await expect(demo.getByRole("heading", { name: "Estadísticas" })).toBeVisible();
    await expect(demo.getByText(/Ejemplo de la demo: datos ficticios/)).toBeVisible();
    await demo.goto("/admin/ubicaciones");
    await demo.locator("summary").first().click();
    await demo.getByRole("button", { name: "Guardar ubicación" }).first().click();
    await close.click();

    const folder = path.join(directory, "messages");
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, "1-private.json"), JSON.stringify({
      id: randomUUID(), nombre: "Privado", email: "private@example.test", ruta: "Solo para el miembro",
      mensaje: "Datos de prueba privados", createdAt: "2026-12-10T00:00:00Z",
    }));
    await demo.goto("/admin/mensajes");
    await expect(demo.getByRole("article")).toContainText("elena@example.org");
    await expect(demo.getByRole("main")).not.toContainText("Solo para el miembro");
    await demo.getByText("Responder", { exact: true }).click();
    await demo.getByLabel(/Respuesta para/).fill("Mensaje de ejemplo");
    await demo.getByRole("button", { name: "Enviar respuesta" }).click();
    await close.click();
    await demo.getByRole("link", { name: "hola@libertyenruta.com" }).click();
    await demo.getByRole("link", { name: /Senderos de Orihuela/ }).click();
    await expect(demo.getByRole("article")).toContainText("marcos@example.org");
    expect(requests).toEqual([]);

    for (const action of ["stories", "stories/edit", "reply", "upload-approval", "instagram"]) {
      const response = await demo.request.post(origin + "/api/admin/" + action, {
        headers: { origin }, multipart: { action: "send" },
      });
      expect(response.status()).toBe(401);
    }
    // GET is a read-only preview check the demo is allowed to perform (see
    // lib/instagram-route.test.ts); only writes/imports are member-only.
    expect((await demo.request.get(origin + "/api/admin/instagram")).status()).toBe(200);

    await demo.setViewportSize({ width: 375, height: 812 });
    await demo.goto("/contacto");
    const avatar = demo.getByRole("banner").getByRole("link", { name: "Área de miembros" });
    await expect(demo.getByRole("button", { name: "Abrir menú" })).toBeVisible();
    await expect(avatar).toHaveCount(0);
    await demo.setViewportSize({ width: 1440, height: 900 });
    await expect(avatar).toHaveText("D");
    await expect(avatar).toBeVisible();
    await demo.setViewportSize({ width: 375, height: 812 });
    await expect(avatar).toHaveCount(0);
    await demo.getByRole("button", { name: "Abrir menú" }).click();
    const menu = demo.getByRole("dialog", { name: "Menú principal" });
    await expect(menu.getByRole("link", { name: "Acceder" })).toHaveCount(0);
    await expect(menu.getByRole("link", { name: "Área de miembros" })).toHaveText("D");
    await expect(menu.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
    await menu.getByRole("link", { name: "Área de miembros" }).click();
    await expect(demo.getByRole("heading", { name: "Nueva historia" })).toBeVisible();
    await demo.getByRole("button", { name: "Abrir menú" }).click();
    await menu.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(demo).toHaveURL(origin + "/");
    await demo.getByRole("button", { name: "Abrir menú" }).click();
    await expect(menu.getByRole("link", { name: "Acceder" })).toBeVisible();
    await expect(avatar).toHaveCount(0);
  });
});

test("Acceder permite activar con un código y retira el correo invitado y la demo", async ({ page, browser, baseURL }) => {
  const password = randomUUID();
  await withDemo(browser, baseURL, async (demo, directory, origin, ADMIN_USERNAME) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(origin + "/contacto");
    await page.getByRole("button", { name: "Abrir menú" }).click();
    const access = page.getByRole("dialog", { name: "Menú principal" }).getByRole("link", { name: "Acceder" });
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
    const mailbox = path.join(directory, "activation-code.txt");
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
    // Activation already signed her in: entering goes straight to the
    // panel and forces the membership tutorial once.
    await modal.getByRole("link", { name: "Entrar a mi diario" }).click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Nueva historia" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /tutorial rápido/ })).toBeVisible();
    await page.getByRole("button", { name: "Entendido, empezar" }).click();
    await expect(page.getByRole("heading", { name: /tutorial rápido/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Activar mi regalo" })).toHaveCount(0);
    await page.getByRole("button", { name: "Abrir menú" }).click();
    await page.getByRole("dialog", { name: "Menú principal" })
      .getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(origin + "/");
    await page.goto(origin + "/admin");
    await expect(page.getByRole("button", { name: "Activar mi regalo" })).toHaveCount(0);
    await page.getByLabel("Usuario").fill("gift@example.test");
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("incorrectos");
    await page.getByLabel("Usuario").fill(ADMIN_USERNAME);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("button", { name: "Publicar historia" })).toBeVisible();
  });
});
