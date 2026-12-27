import { createHash, randomUUID } from "node:crypto";
import { readFile, readdir, rm, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { expect, test } from "@playwright/test";
import type { Story } from "../lib/stories";

async function cleanStory(directory: string, title: string) {
  const stories = path.join(directory, "stories");
  const files = await readdir(stories).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const prefix = title.toLowerCase().replaceAll(" ", "-") + "-";
  for (const file of files.filter((name) => name.startsWith(prefix) && name.endsWith(".json"))) {
    const record = path.join(stories, file);
    const story: Story = JSON.parse(await readFile(record, "utf8"));
    expect(story.title).toBe(title);
    for (const { url } of story.photos) expect(url).toMatch(/^\/api\/photos\/[a-f0-9-]{36}\.webp$/);
    const urls = new Set(story.photos.map(photo => photo.url));
    for (const edit of files.filter(name => /^(?:location|edit)-[a-f0-9-]{36}\.json$/.test(name))) {
      const file = path.join(stories, edit);
      const revision = JSON.parse(await readFile(file, "utf8"));
      if (revision.slug !== story.slug) continue;
      for (const { url } of revision.album ?? []) {
        expect(url).toMatch(/^\/api\/photos\/[a-f0-9-]{36}\.webp$/);
        urls.add(url);
      }
      await unlink(file);
    }
    await unlink(record);
    for (const url of urls) await unlink(path.join(directory, "photos", path.basename(url)));
  }
}

test("un miembro publica una historia con dos fotos y cierra su sesión", async ({ page, baseURL }) => {
  // Long multi-step journey (login, upload approval, edit with drag, maps);
  // CI runners are slower than the 30s default.
  test.setTimeout(90_000);
  const origin = new URL(process.env.LANDING_URL || baseURL || "http://localhost:3299").origin;
  const { ADMIN_USERNAME, ADMIN_PASSWORD, LIBERTY_DATA_DIR } = process.env;
  const directory = path.resolve(LIBERTY_DATA_DIR || ".");
  if (!ADMIN_USERNAME || !ADMIN_PASSWORD || process.env.BLOB_READ_WRITE_TOKEN ||
      !/^https?:\/\/(localhost|127\.0\.0\.1):3299$/.test(origin) ||
      path.dirname(directory) !== path.resolve(".data") || !path.basename(directory).startsWith("e2e-")) {
    throw new Error("Se requiere el servidor local de pruebas y su directorio aislado.");
  }
  const title = "Ruta E2E " + randomUUID().slice(0, 8);
  const buffer = await readFile("resources/stitch_visual_storytelling_landing_page/captura_de_pantalla_2026_12_17_a_las_20_dd1d0e.png/screen.png");
  await page.route((url) => url.origin !== origin || (url.pathname === "/_next/image" &&
    /^https?:/.test(url.searchParams.get("url") || "")), (route) => route.abort());
  await page.goto(origin + "/admin");
  await expect(page.getByRole("button", { name: "Publicar historia" })).toHaveCount(0);
  await page.getByLabel("Usuario").fill(ADMIN_USERNAME);
  await page.getByLabel("Contraseña").fill(randomUUID());
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Usuario o contraseña incorrectos");
  await page.getByLabel("Contraseña").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Nueva historia" })).toBeVisible();

  const logout = page.getByRole("banner").getByRole("button", { name: "Cerrar sesión" });
  await expect(logout).toBeVisible();
  await expect(logout).toContainText("Cerrar sesión");
  await expect(logout.locator("svg")).toBeVisible();
  await page.getByLabel("Vincular los campos").uncheck();
  await page.getByLabel("Título").fill(title);
  await page.getByLabel("Historia", { exact: true }).fill("El viaje de ida y vuelta.");
  await page.getByLabel("Lugar").fill("Cádiz");
  await page.getByLabel("Provincia o región").fill("Andalucía");
  await page.getByLabel("Fecha de inicio").fill("2010-01-01");
  await page.getByLabel("Fecha de fin").fill("2010-01-01");
  await page.getByLabel("Latitud").fill("36,5");
  await page.getByLabel("Longitud").fill("-6.25");
  // The coordinate suggestions insert a row above the submit button.
  await expect(page.getByRole("combobox", { name: /Coincidencias/ })).toContainText("San Fernando");
  await page.getByLabel("Fotos", { exact: true }).setInputFiles([
    { name: "ida.png", mimeType: "image/png", buffer },
    { name: "vuelta.png", mimeType: "image/png", buffer },
  ]);
  // Wait for the editable draft, including filename suggestions, before replacing it.
  await expect(page.getByText(/Revisa el texto, las descripciones/)).toBeVisible();
  const outbound = page.getByLabel("Descripción de la foto 1");
  const inbound = page.getByLabel("Descripción de la foto 2");
  await expect(inbound).toHaveValue("vuelta");
  await outbound.fill("Viaje de ida");
  await inbound.fill("Viaje de vuelta");
  await expect(outbound).toHaveValue("Viaje de ida");
  await expect(inbound).toHaveValue("Viaje de vuelta");
  try {
    const uploads: string[] = [];
    page.on("request", request => {
      if (request.url().endsWith("/api/admin/stories")) uploads.push(request.url());
    });
    const sending = page.waitForRequest("**/api/admin/upload-approval");
    await page.getByRole("button", { name: "Publicar historia" }).click();
    const modal = page.getByRole("dialog", { name: "Aprobar subida" });
    await expect(modal).toBeVisible();
    expect((await sending).postData()).not.toContain("filename=");
    const mail = path.join(directory, "upload-code.txt");
    const code = await readFile(mail, "utf8");
    await unlink(mail);
    const input = modal.getByLabel("Código de seis cifras");
    await input.fill(code === "000000" ? "000001" : "000000");
    await input.press("Enter");
    await expect(modal.getByRole("alert")).toContainText("Código incorrecto");
    expect(uploads).toHaveLength(0);
    await input.fill(code);
    await modal.getByRole("button", { name: "Aprobar y subir" }).click();
    await page.getByRole("link", { name: "Ver historia" }).click();
    expect(uploads).toHaveLength(1);
    const header = page.getByRole("banner");
    const avatar = header.getByRole("link", { name: "Área de miembros" });
    await expect(avatar).toHaveText("A");
    await expect(avatar).toHaveAttribute("href", "/admin");
    await expect(header.getByRole("link", { name: "Acceder" })).toHaveCount(0);
    const panel = page.getByRole("tabpanel");
    await expect(panel.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(panel.getByRole("link", { name: /Ver en el mapa/ })).toHaveAttribute("href", /mlat=36\.5&mlon=-6\.25/);
    await expect(panel.getByRole("link", { name: /Ver publicación/ })).toHaveCount(0);
    const photos = panel.getByRole("img");
    await expect(photos).toHaveCount(2);
    for (const [index, alt] of ["Viaje de ida", "Viaje de vuelta"].entries()) {
      const photo = photos.nth(index);
      await expect(photo).toHaveAttribute("alt", alt);
      await photo.scrollIntoViewIfNeeded();
      await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    }
    const published = page.url();
    await page.goto(origin + "/admin/ubicaciones");
    await page.getByText(title, { exact: true }).click();
    const locationForm = page.locator("details[open]");
    await locationForm.getByLabel("Latitud").fill("36.55");
    await locationForm.getByRole("button", { name: "Guardar ubicación" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Ubicación guardada" }).first()).toBeVisible();
    await page.goto(published);
    await expect(panel.getByRole("link", { name: /Ver en el mapa/ })).toHaveAttribute("href", /mlat=36\.55&mlon=-6\.25/);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(origin + "/admin/historias?editar=" + new URL(published).pathname.split("/").pop());
    await expect(page.getByLabel("Añadir fotos")).toBeEnabled();
    const thumbnail = await sharp(buffer).resize(60).png().toBuffer();
    await page.getByLabel("Añadir fotos").setInputFiles(Array.from({ length: 11 }, (_, i) => ({
      name: "parada-" + i + ".png", mimeType: "image/png", buffer: thumbnail,
    })));
    await page.getByLabel("Descripción de la foto 13").fill("Última parada");
    await expect(page.getByLabel("Añadir fotos")).toBeEnabled();
    const rows = page.getByRole("list", { name: "Orden de las fotos" }).getByRole("listitem");
    await rows.nth(1).evaluate(row => row.scrollIntoView({ block: "center" }));
    await rows.nth(1).locator("img").dragTo(rows.first().locator("img"));
    await expect(rows.first().getByRole("textbox")).toHaveValue("Viaje de vuelta");
    await expect(rows.first().getByRole("img", { name: "Portada" })).toBeVisible();
    await expect(rows.nth(1).getByRole("textbox")).toHaveValue("Viaje de ida");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    const confirm = page.getByRole("dialog", { name: "¿Guardar los cambios?" });
    await confirm.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(modal).toContainText("11 fotos.");
    expect(await modal.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await input.fill(await readFile(mail, "utf8"));
    await unlink(mail);
    await input.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Cambios guardados" }).first()).toBeVisible();
    await page.getByRole("link", { name: "Ver historia", exact: true }).click();
    await expect(photos).toHaveCount(13);
    await expect(photos.first()).toHaveAttribute("alt", "Viaje de vuelta");
    await expect(photos.last()).toHaveAttribute("alt", "Última parada");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(origin + "/admin/mensajes");
    await expect(page.getByRole("heading", { name: "Mensajes" })).toBeVisible();
    await logout.click();
    await expect(page).toHaveURL(origin + "/");
    const access = header.getByRole("link", { name: "Acceder" });
    await expect(access).toBeVisible();
    await expect(avatar).toHaveCount(0);
    await access.click();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Publicar historia" })).toHaveCount(0);
  } finally {
    // All browsers share this isolated mailbox. A failed edit must not leave
    // a pending, rate-limited challenge for the next browser.
    const account = createHash("sha256").update(ADMIN_USERNAME).digest("hex");
    await rm(path.join(directory, "auth", "upload-" + account + ".json"), { force: true });
    await rm(path.join(directory, "upload-code.txt"), { force: true });
    await cleanStory(directory, title);
  }
});

test("al entrar se revisa Instagram y se puede rechazar la actualización sin enviar nada", async ({ page, baseURL }) => {
  const { ADMIN_USERNAME, ADMIN_PASSWORD, LIBERTY_TEST_RUN } = process.env;
  if (baseURL !== "https://localhost:3299" || !LIBERTY_TEST_RUN ||
      ADMIN_USERNAME !== "admin@libertyenruta.com" || ADMIN_PASSWORD !== LIBERTY_TEST_RUN) {
    throw new Error("Se requiere el panel local de pruebas.");
  }
  const writes: string[] = [];
  await page.route("**/api/admin/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === "/api/admin/login") return route.continue();
    if (request.method() !== "GET") {
      writes.push(url.pathname);
      return route.abort();
    }
    if (url.pathname !== "/api/admin/instagram") return route.continue();
    return route.fulfill({ json: { skipped: 0, items: [{
      key: "42." + "a".repeat(64), title: "Viaje a Teruel", summary: "Un paseo junto al río.",
      images: ["/favicon.ico"], publishedAt: "2026-12-20T11:00:00Z", kind: "Story", source: "",
    }] } });
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/admin");
  const trigger = page.getByRole("banner").getByRole("button", { name: "Abrir menú" });
  const menu = page.getByRole("dialog", { name: "Menú principal" });
  const logout = menu.getByRole("button", { name: "Cerrar sesión" });
  await trigger.click();
  await expect(menu).toBeVisible();
  await expect(logout).toHaveCount(0);
  await menu.getByRole("button", { name: "Cerrar menú" }).click();
  await expect(menu).toBeHidden();
  await page.getByLabel("Usuario").fill(ADMIN_USERNAME);
  await page.getByLabel("Contraseña").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Nueva historia" })).toBeVisible();
  await trigger.click();
  await expect(logout).toBeVisible();
  await expect(menu.getByRole("link", { name: "Acceder" })).toHaveCount(0);
  await menu.getByRole("button", { name: "Cerrar menú" }).click();
  await expect(menu).toBeHidden();
  const review = page.getByRole("region", { name: "Novedades de Instagram" });
  await expect(review).toContainText("Viaje a Teruel");
  await expect(review).toContainText("Un paseo junto al río.");
  await review.getByRole("checkbox").uncheck();
  await expect(review.getByRole("button", { name: /Importar selección/ })).toBeDisabled();
  await review.getByRole("button", { name: "Ahora no" }).click();
  await expect(review).toContainText("No se ha importado nada");
  expect(writes).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("el avatar abre el panel al pulsar y ofrece cerrar sesión con ratón y teclado", async ({ page, baseURL }) => {
  const { ADMIN_USERNAME, ADMIN_PASSWORD, LIBERTY_TEST_RUN } = process.env;
  if (baseURL !== "https://localhost:3299" || !LIBERTY_TEST_RUN ||
      ADMIN_USERNAME !== "admin@libertyenruta.com" || ADMIN_PASSWORD !== LIBERTY_TEST_RUN) {
    throw new Error("Se requiere la sesión temporal del servidor de pruebas local.");
  }
  await page.route(url => url.hostname !== "localhost" ||
    (url.pathname === "/_next/image" && /^https?:/.test(url.searchParams.get("url") ?? "")),
    route => route.abort());
  await page.goto("/admin");
  const username = page.getByLabel("Usuario");
  const password = page.getByLabel("Contraseña");
  const enter = page.getByRole("button", { name: "Entrar" });
  await expect(page.locator(".brand-loader")).toBeHidden();
  await username.focus();
  await expect(username).toBeFocused();
  await page.keyboard.insertText(ADMIN_USERNAME);
  await page.keyboard.press("Tab");
  await expect(password).toBeFocused();
  await page.keyboard.insertText(ADMIN_PASSWORD);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Mostrar" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(enter).toBeFocused();
  await expect(enter).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Mostrar" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(enter).toBeFocused();
  await page.keyboard.press("Enter");
  const header = page.getByRole("banner");
  const logout = header.getByRole("button", { name: "Cerrar sesión" });
  const avatar = header.getByRole("link", { name: "Área de miembros" });
  const contact = header.getByRole("link", { name: "Contacto" });
  await expect(logout).toContainText("Cerrar sesión");
  await contact.click();
  await expect(avatar).toHaveText("A");
  await expect(logout).toBeHidden();
  await avatar.hover();
  await expect(logout).toHaveText("Cerrar sesión");
  await logout.hover();
  await expect(logout).toBeVisible();
  await contact.hover();
  await expect(logout).toBeHidden();
  await avatar.click();
  await expect(page.getByRole("heading", { name: "Nueva historia" })).toBeVisible();
  await contact.click();
  await expect(avatar).toBeVisible();
  await contact.focus();
  await page.keyboard.press("Tab");
  await expect(avatar).toBeFocused();
  await expect(logout).toBeVisible();
  await avatar.press("Tab");
  await expect(logout).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(logout).toBeHidden();
  await expect(avatar).toBeFocused();
  await contact.focus();
  await avatar.hover();
  await logout.click();
  await expect(page).toHaveURL("/");
  await expect(header.getByRole("link", { name: "Acceder" })).toBeVisible();
});

test("el mapa móvil agrupa puntos GPS y manuales y requiere permiso antes de cargar el mapa", async ({ page, baseURL }) => {
  const { ADMIN_USERNAME, ADMIN_PASSWORD, LIBERTY_TEST_RUN, LIBERTY_DATA_DIR } = process.env;
  if (baseURL !== "https://localhost:3299" || !LIBERTY_TEST_RUN ||
      ADMIN_USERNAME !== "admin@libertyenruta.com" || ADMIN_PASSWORD !== LIBERTY_TEST_RUN ||
      LIBERTY_DATA_DIR !== path.resolve(".data", "e2e-" + LIBERTY_TEST_RUN)) throw new Error("Se requiere el panel local de pruebas.");
  const title = "Mapa E2E " + randomUUID().slice(0, 8);
  const mail = path.join(LIBERTY_DATA_DIR, "upload-code.txt");
  let tiles = 0;
  let fail = true;
  // Hold successful tiles at a gate so the loading status is observable
  // deterministically instead of depending on how fast mocked tiles land.
  let releaseTiles!: () => void;
  let tileGate = Promise.resolve();
  await page.route(url => url.origin !== baseURL, async route => {
    if (new URL(route.request().url()).hostname === "tile.openstreetmap.org") {
      tiles++;
      if (fail) return route.abort();
      await tileGate;
    }
    return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' });
  });
  const image = () => sharp({ create: { width: 40, height: 30, channels: 3, background: "blue" } });
  const geo = await image().withExif({ IFD3: {
    GPSLatitudeRef: "N", GPSLatitude: "40/1 33/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "1/1 39/1 0/1",
  } }).jpeg().toBuffer();
  const plain = await image().jpeg().toBuffer();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/admin");
  await page.getByLabel("Usuario").fill(ADMIN_USERNAME);
  await page.getByLabel("Contraseña").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByLabel("Fotos", { exact: true })).toBeEnabled();
  await page.getByLabel("Fotos", { exact: true }).setInputFiles([
    { name: "Pinar.jpg", mimeType: "image/jpeg", buffer: geo },
    { name: "Sendero.jpg", mimeType: "image/jpeg", buffer: geo },
    { name: "Castillo.jpg", mimeType: "image/jpeg", buffer: plain },
  ]);
  await expect(page.getByLabel("Lugar")).toHaveValue("Orihuela del Tremedal");
  await page.getByLabel("Vincular los campos").uncheck();
  await page.getByLabel("Título").fill(title);
  await page.getByLabel("Fecha de inicio").fill("2010-01-02");
  await page.getByLabel("Fecha de fin").fill("2010-01-02");
  await page.getByText("Ubicación de la foto 3", { exact: false }).click();
  await page.getByLabel("Latitud de la foto 3").fill("41,06461");
  await page.getByLabel("Longitud de la foto 3").fill("-2.64137");
  try {
    await page.getByRole("button", { name: "Publicar historia" }).click();
    const code = page.getByLabel("Código de seis cifras");
    await expect(code).toBeVisible();
    await code.fill(await readFile(mail, "utf8"));
    await unlink(mail);
    await code.press("Enter");
    await page.getByRole("link", { name: "Ver historia" }).click();
    await page.getByRole("link", { name: "Ver en el mapa" }).click();
    const dialog = page.getByRole("dialog", { name: /Mapa de/ });
    await expect(dialog.getByText("Mapa externo desactivado")).toBeVisible();
    expect(tiles).toBe(0);
    await dialog.getByRole("button", { name: "Configurar mapas y cookies" }).click();
    await page.getByRole("checkbox", { name: "Mapas de OpenStreetMap" }).check();
    await page.getByRole("button", { name: "Guardar preferencias" }).click();
    await expect(dialog.getByRole("alert")).toContainText("No se pudo cargar el mapa");
    fail = false;
    tileGate = new Promise<void>(resolve => { releaseTiles = resolve; });
    await dialog.getByRole("button", { name: "Volver a intentar" }).click();
    await expect(dialog.getByRole("status")).toBeVisible();
    releaseTiles();
    await expect(dialog.getByRole("status")).toBeHidden();
    const pins = dialog.locator(".album-pin");
    await expect(pins).toHaveCount(2);
    await expect(pins.first()).toHaveAccessibleName("1 · Fotos 1, 2");
    await expect(pins.last()).toHaveAccessibleName("2 · Foto 3");
    await expect(pins.first()).toBeInViewport();
    await expect(pins.last()).toBeInViewport();
    await pins.last().click();
    // Points are stored rounded to ~100 m unless exact GPS is confirmed.
    await expect(dialog.getByText(/Foto 3 · 41.065, -2.641/).first()).toBeVisible();
    await dialog.getByRole("button", { name: "Cerrar mapa" }).click();
    await expect(dialog).toBeHidden();
  } finally {
    const account = createHash("sha256").update(ADMIN_USERNAME).digest("hex");
    await rm(path.join(LIBERTY_DATA_DIR, "auth", "upload-" + account + ".json"), { force: true });
    await rm(mail, { force: true });
    await cleanStory(LIBERTY_DATA_DIR, title);
  }
});

test("acceso solo con teclado desde el header y envío único con Enter en contraseña y botón", async ({ page, baseURL }) => {
  const { ADMIN_USERNAME, ADMIN_PASSWORD, LIBERTY_TEST_RUN } = process.env;
  if (baseURL !== "https://localhost:3299" || !LIBERTY_TEST_RUN ||
      ADMIN_USERNAME !== "admin@libertyenruta.com" || ADMIN_PASSWORD !== LIBERTY_TEST_RUN) {
    throw new Error("Se requiere el panel local de pruebas.");
  }
  await page.route(url => url.origin !== baseURL || url.pathname === "/_next/image",
    route => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
  let submissions = 0;
  // Count credential submissions only: MemberTutorial renews the session by
  // POSTing action=renew to the same endpoint once the panel mounts.
  page.on("request", req => {
    const data = req.postData() ?? "";
    if (req.url().endsWith("/api/admin/login") && req.method() === "POST" &&
        !(data.includes('name="action"') && data.includes("renew"))) submissions++;
  });
  await page.goto("/");
  const access = page.getByRole("link", { name: "Acceder", exact: true });
  await expect(access).toBeVisible();
  for (let i = 0; i < 10 && !(await access.evaluate(node => node === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(access).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Usuario")).toBeFocused();
  await page.keyboard.insertText(ADMIN_USERNAME);
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Contraseña")).toBeFocused();
  await page.keyboard.insertText(randomUUID());
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Usuario o contraseña incorrectos");
  expect(submissions).toBe(1);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(ADMIN_PASSWORD);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Mostrar" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Entrar" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Nueva historia" })).toBeVisible();
  expect(submissions).toBe(2);
});
