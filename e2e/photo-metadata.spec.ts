import { expect, test } from "@playwright/test";
import sharp from "sharp";

test("seleccionar fotos prepara un borrador editable sin enviar imágenes", async ({ page, baseURL }) => {
  const { ADMIN_USERNAME, ADMIN_PASSWORD, LIBERTY_TEST_RUN } = process.env;
  if (baseURL !== "https://localhost:3299" || !LIBERTY_TEST_RUN ||
      ADMIN_USERNAME !== "admin@libertyenruta.com" || ADMIN_PASSWORD !== LIBERTY_TEST_RUN) {
    throw new Error("Se requiere el panel local de pruebas.");
  }
  const submissions: string[] = [];
  await page.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseURL || (request.method() === "POST" &&
        !["/api/admin/login", "/api/admin/photo-location"].includes(url.pathname))) {
      submissions.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/admin");
  await page.getByLabel("Usuario").fill(ADMIN_USERNAME);
  await page.getByLabel("Contraseña").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Nueva historia" })).toBeVisible();

  const image = () => sharp({ create: { width: 40, height: 30, channels: 3, background: "blue" } });
  const first = await image().withExif({
    IFD0: { ImageDescription: "Paseo por el pinar" },
    IFD2: { DateTimeOriginal: "2026:09:17 23:55:01" },
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "40/1 33/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "1/1 39/1 0/1" },
  }).jpeg().toBuffer();
  const second = await image().withExif({ IFD0: { ImageDescription: "La vuelta al pueblo" } }).webp().toBuffer();
  // The label gains a "(n de 20)" count once photos are selected, so locate
  // the input by name instead of its changing accessible name.
  const picker = page.locator('input[name="photos"]');
  await expect(picker).toBeEnabled();
  const locationRequest = page.waitForRequest("**/api/admin/photo-location");
  await picker.setInputFiles([
    { name: "IMG_001.jpg", mimeType: "image/jpeg", buffer: first },
    { name: "IMG_002.webp", mimeType: "image/webp", buffer: second },
  ]);
  await expect(page.getByLabel("Lugar (opcional)")).toHaveValue("Orihuela del Tremedal");
  expect((await locationRequest).postData()).not.toContain("filename=");
  await page.getByLabel("Vincular los campos").uncheck();
  const fields = [
    ["Título", "Una parada en Orihuela del Tremedal", "Nuestro paseo"],
    ["Historia", "Paseo por el pinar\n\nLa vuelta al pueblo", "Mi relato"],
    ["Lugar (opcional)", "Orihuela del Tremedal", "Otro pueblo"],
    ["Ciudad o región", "Teruel", "Aragón"],
    ["Latitud (opcional)", "40.55", "40.6"],
    ["Longitud (opcional)", "-1.65", "-1.7"],
    ["Fecha de inicio", "2026-09-17", "2026-09-16"],
    ["Fecha de fin", "2026-09-17", "2026-09-18"],
    ["Descripción de la foto 1", "Paseo por el pinar", "El sendero"],
    ["Descripción de la foto 2", "La vuelta al pueblo", "El pueblo"],
  ];
  for (const [label, expected, edit] of fields) {
    const field = page.getByLabel(label, { exact: true });
    await expect(field).toHaveValue(expected);
    await field.fill(edit);
    await expect(field).toHaveValue(edit);
  }
  await picker.evaluate((input: HTMLInputElement) => {
    const original = input.files![1];
    const album = new DataTransfer();
    for (let index = 0; index < 11; index++) album.items.add(original);
    input.files = album.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(page.getByLabel("Descripción de la foto 11", { exact: true })).toHaveValue("La vuelta al pueblo");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await picker.evaluate((input: HTMLInputElement) => {
    const files = new DataTransfer();
    files.items.add(input.files![0]);
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(page.getByRole("button", { name: "Publicar historia" })).toBeEnabled();
  await expect(page.getByLabel("Descripción de la foto 1")).toHaveValue("El pueblo");
  for (const [label, , edit] of fields.slice(0, 8)) {
    await expect(page.getByLabel(label, { exact: true })).toHaveValue(edit);
  }

  await page.setViewportSize({ width: 375, height: 812 });
  const scripts = Promise.withResolvers<void>();
  await page.route("**/_next/static/**/*.js*", async route => {
    await scripts.promise;
    await route.fallback();
  });
  await page.reload({ waitUntil: "commit" });
  try {
    await expect(picker).toBeDisabled();
  } finally {
    scripts.resolve();
  }
  await expect(picker).toBeEnabled();
  const pending = Promise.withResolvers<void>();
  const lookup = Promise.withResolvers<void>();
  await page.route("**/api/admin/photo-location", async route => {
    lookup.resolve();
    await pending.promise;
    await route.fallback();
  });
  await picker.setInputFiles([
    { name: "IMG_001.jpg", mimeType: "image/jpeg", buffer: first },
    { name: "vuelta.webp", mimeType: "image/webp", buffer: second },
  ]);
  try {
    await expect(page.getByRole("button", { name: "Leyendo fotos…" })).toBeDisabled();
    await lookup.promise;
    await page.getByLabel("Título").fill("Título escrito mientras se lee el GPS");
    await page.getByLabel("Descripción de la foto 1").fill("Texto propio");
    await page.getByLabel("Descripción de la foto 2").fill("Viaje de vuelta");
  } finally {
    pending.resolve();
  }
  // A restored draft wins over fresh GPS suggestions (StoryFields), so the
  // place typed in the previous session is kept; text typed *while* the
  // lookup was pending (title, descriptions) is kept via edits/changes.
  await expect(page.getByLabel("Lugar (opcional)")).toHaveValue("Otro pueblo");
  await expect(page.getByLabel("Título")).toHaveValue("Título escrito mientras se lee el GPS");
  await expect(page.getByLabel("Descripción de la foto 1")).toHaveValue("Texto propio");
  await expect(page.getByLabel("Descripción de la foto 2")).toHaveValue("Viaje de vuelta");
  const plain = await image().png().toBuffer();
  await picker.setInputFiles({ name: "IMG_777.png", mimeType: "image/png", buffer: plain });
  // No GPS in the plain photo: coordinates stay empty, and the restored
  // draft place is kept, so no "complete the place" warning is shown.
  await expect(page.getByLabel("Lugar (opcional)")).toHaveValue("Otro pueblo");
  await expect(page.getByText("Completa la ciudad o región que falte.")).toHaveCount(0);
  await expect(page.getByLabel("Latitud (opcional)")).toHaveValue("");
  await expect(page.getByLabel("Descripción de la foto 1")).not.toHaveValue("Texto propio");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  const title = page.getByLabel("Título");
  const place = page.getByLabel("Lugar (opcional)");
  const latitude = page.getByLabel("Latitud (opcional)", { exact: true });
  const longitude = page.getByLabel("Longitud (opcional)", { exact: true });
  const choices = page.getByRole("listbox", { name: /Coincidencias/ });
  await title.fill("San");
  await expect(choices).toBeVisible();
  await page.getByRole("button", { name: "Siguientes" }).click();
  await expect(page.getByText(/Coincidencias .21–40/)).toBeVisible();
  await title.fill("Orihuela del Tremedal");
  await expect(place).toHaveValue("Orihuela del Tremedal");
  await expect(latitude).toHaveValue("40.55");
  await expect(longitude).toHaveValue("-1.65");
  await place.fill("Medinaceli");
  await expect(latitude).toHaveValue("41.17224");
  await expect(title).toHaveValue("Medinaceli");
  await latitude.fill("40,551");
  await longitude.fill("-1.65");
  await expect(choices).toBeVisible();
  await expect(place).toHaveValue("Orihuela del Tremedal");
  await expect(latitude).toHaveValue("40,551");
  await page.getByLabel("Vincular los campos").uncheck();
  await title.fill("Medinac");
  await expect(choices.getByRole("option", { name: /Medinaceli/ })).toHaveCount(1);
  await choices.getByRole("option", { name: /Medinaceli/ }).click();
  await expect(title).toHaveValue("Medinaceli");
  await expect(latitude).toHaveValue("40,551");
  await expect(place).toHaveValue("Orihuela del Tremedal");
  await latitude.fill("41.17");
  await longitude.fill("-2.43");
  await expect(choices).toBeVisible();
  await expect(place).toHaveValue("Orihuela del Tremedal");
  await expect(page.getByLabel("Ciudad o región")).toHaveValue("Orihuela del Tremedal");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect(submissions).toEqual([]);
});
