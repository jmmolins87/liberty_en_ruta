import { expect, test } from "@playwright/test";
import stories from "../content/instagram-stories.json";

// The first story can be a single-photo greeting (Navidad); reordering
// needs an album with at least two photos.
const story = stories.find(candidate => candidate.photos.length > 1)!;

test.use({ hasTouch: true, reducedMotion: "reduce" });

test("la portada sigue el orden con teclado y arrastre y los controles permanecen alineados", async ({ page, browserName, baseURL }) => {
  const { ADMIN_USERNAME, ADMIN_PASSWORD, LIBERTY_TEST_RUN } = process.env;
  if (baseURL !== "https://localhost:3299" || !LIBERTY_TEST_RUN ||
      ADMIN_USERNAME !== "admin@libertyenruta.com" || ADMIN_PASSWORD !== LIBERTY_TEST_RUN) {
    throw new Error("Se requiere el panel local de pruebas.");
  }
  await page.route(url => url.origin !== baseURL, route => route.fulfill({
    contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#365777"/></svg>',
  }));
  await page.goto("/admin");
  await page.getByLabel("Usuario").fill(ADMIN_USERNAME);
  await page.getByLabel("Contraseña").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Nueva historia" })).toBeVisible();
  await page.goto("/admin/historias?editar=" + story.slug);
  const album = page.getByRole("list", { name: "Orden de las fotos" });
  const rows = album.getByRole("listitem");
  const cover = album.getByRole("img", { name: "Portada" });
  await expect(cover).toHaveCSS("outline-style", "solid");
  await expect(album.getByText("Portada", { exact: true })).toHaveCount(0);
  await expect(rows.first().getByRole("textbox")).toBeEnabled();
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 812 });
    const positions = await rows.evaluateAll(items => items.map(row =>
      Array.from(row.querySelectorAll("button"), button => button.getBoundingClientRect().x)));
    expect(positions[0]).toHaveLength(3);
    for (const row of positions) expect(row).toEqual(positions[0]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await rows.first().getByRole("textbox").fill("Descripción editada");
  await rows.first().getByRole("button", { name: "Bajar foto 1" }).press("Enter");
  await expect(cover).toHaveAttribute("src", new RegExp(encodeURIComponent(story.photos[1].url).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  await expect(rows.nth(1).getByRole("textbox")).toHaveValue("Descripción editada");
  await rows.nth(1).evaluate(row => row.scrollIntoView({ block: "center" }));
  const [first, second] = await rows.evaluateAll(items => items.slice(0, 2).map(row => {
    const rect = row.querySelector("img")!.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }));
  await page.mouse.move(second.x, second.y);
  await page.mouse.down();
  await page.mouse.move(first.x, first.y, { steps: 4 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(cover).toHaveAttribute("src", new RegExp(encodeURIComponent(story.photos[1].url).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  if (browserName === "chromium") {
    const session = await page.context().newCDPSession(page);
    // On slower runners the touch can land while the scroll from
    // scrollIntoView is still settling, missing the thumbnail entirely.
    // Retry with fresh coordinates until the drag actually starts
    // (row dimmed), then interpolate the move instead of jumping.
    let from = second;
    let to = first;
    let started = false;
    for (let attempt = 0; attempt < 3 && !started; attempt++) {
      await rows.nth(1).evaluate(row => row.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(300);
      [to, from] = await rows.evaluateAll(items => items.slice(0, 2).map(row => {
        const rect = row.querySelector("img")!.getBoundingClientRect();
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      }));
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
      started = await expect(rows.nth(1)).toHaveCSS("opacity", "0.4", { timeout: 2_000 })
        .then(() => true).catch(() => false);
      if (!started) {
        await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await page.waitForTimeout(250);
      }
    }
    expect(started).toBe(true);
    for (let i = 1; i <= 4; i++) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: from.x + (to.x - from.x) * i / 4, y: from.y + (to.y - from.y) * i / 4 }],
      });
      await page.waitForTimeout(50);
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await rows.nth(1).locator("img").dragTo(cover);
  }
  await expect(cover).toHaveAttribute("src", new RegExp(encodeURIComponent(story.photos[0].url).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  await expect(rows.first().getByRole("textbox")).toHaveValue("Descripción editada");
});
