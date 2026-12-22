import { randomUUID } from "node:crypto";
import { readFile, readdir, unlink } from "node:fs/promises";
import path from "node:path";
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
  await page.getByLabel("Vincular los campos").uncheck();
  await page.getByLabel("Título").fill(title);
  await page.getByLabel("Historia", { exact: true }).fill("El viaje de ida y vuelta.");
  await page.getByLabel("Lugar").fill("Cádiz");
  await page.getByLabel("Provincia o región").fill("Andalucía");
  await page.getByLabel("Fecha de inicio").fill("2010-01-01");
  await page.getByLabel("Fecha de fin").fill("2010-01-01");
  await page.getByLabel("Latitud").fill("36,5");
  await page.getByLabel("Longitud").fill("-6.25");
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
    await expect(page.getByRole("status")).toContainText("Ubicación guardada");
    await page.goto(published);
    await expect(panel.getByRole("link", { name: /Ver en el mapa/ })).toHaveAttribute("href", /mlat=36\.55&mlon=-6\.25/);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(origin + "/admin/historias?editar=" + new URL(published).pathname.split("/").pop());
    await expect(page.getByLabel("Añadir fotos")).toBeEnabled();
    await page.getByLabel("Añadir fotos").setInputFiles({ name: "tercera.png", mimeType: "image/png", buffer });
    await page.getByLabel("Descripción de la foto 3").fill("Última parada");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(modal).toContainText("1 foto.");
    expect(await modal.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await input.fill(await readFile(mail, "utf8"));
    await unlink(mail);
    await input.press("Enter");
    await expect(page.getByRole("status")).toContainText("Cambios guardados");
    await page.getByRole("link", { name: "Ver historia", exact: true }).click();
    await expect(photos).toHaveCount(3);
    await expect(photos.last()).toHaveAttribute("alt", "Última parada");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(origin + "/admin/mensajes");
    await expect(page.getByRole("heading", { name: "Mensajes" })).toBeVisible();
    await logout.click();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Publicar historia" })).toHaveCount(0);
  } finally {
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
  const logout = page.getByRole("banner").getByRole("button", { name: "Cerrar sesión" });
  await expect(logout).toHaveCount(0);
  await page.getByLabel("Usuario").fill(ADMIN_USERNAME);
  await page.getByLabel("Contraseña").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(logout).toBeVisible();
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
