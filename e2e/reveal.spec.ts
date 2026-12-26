import { expect, test } from "@playwright/test";

test("los elementos aparecen suavemente al hacer scroll", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/reveal-ready/);
  const footer = page.locator("footer");
  await footer.scrollIntoViewIfNeeded();
  await expect.poll(async () => footer.evaluate((el) =>
    [...el.querySelectorAll("[data-reveal]")].every(
      (node) => getComputedStyle(node).opacity === "1",
    ))).toBe(true);
  // Settled elements drop the reveal hooks so hover/focus transitions are
  // exactly the ones the components declare.
  await expect.poll(async () => footer.locator("[data-reveal]").count()).toBe(0);
});

test("con movimiento reducido todo se ve sin animación", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveClass(/reveal-ready/);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toBeVisible();
  await expect.poll(async () => heading.evaluate((el) =>
    getComputedStyle(el.closest("[data-reveal]") ?? el).opacity)).toBe("1");
});
