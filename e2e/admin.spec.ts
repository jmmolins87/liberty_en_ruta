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
    for (const edit of files.filter(name => /^location-[a-f0-9-]{36}\.json$/.test(name))) {
      const file = path.join(stories, edit);
      if (JSON.parse(await readFile(file, "utf8")).slug === story.slug) await unlink(file);
    }
    await unlink(record);
    for (const { url } of story.photos) await unlink(path.join(directory, "photos", path.basename(url)));
  }
}

test("un miembro publica una historia con dos fotos y cierra su sesión", async ({ page, baseURL }) => {
  const origin = new URL(process.env.LANDING_URL || baseURL || "http://localhost:3199").origin;
  const { ADMIN_USERNAME, ADMIN_PASSWORD, LIBERTY_DATA_DIR } = process.env;
  const directory = path.resolve(LIBERTY_DATA_DIR || ".");
  if (!ADMIN_USERNAME || !ADMIN_PASSWORD || process.env.BLOB_READ_WRITE_TOKEN ||
      !/^https?:\/\/(localhost|127\.0\.0\.1):3199$/.test(origin) ||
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
  await page.getByLabel("Descripción de la foto 1").fill("Viaje de ida");
  await page.getByLabel("Descripción de la foto 2").fill("Viaje de vuelta");
  try {
    await page.getByRole("button", { name: "Publicar historia" }).click();
    await page.getByRole("link", { name: "Ver historia" }).click();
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
    await page.goto(origin + "/admin/mensajes");
    await expect(page.getByRole("heading", { name: "Mensajes" })).toBeVisible();
    await page.goto(origin + "/admin");
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Publicar historia" })).toHaveCount(0);
  } finally {
    await cleanStory(directory, title);
  }
});
