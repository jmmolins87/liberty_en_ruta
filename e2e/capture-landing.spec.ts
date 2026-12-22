import { test, expect } from '@playwright/test';

test('capture landing page screenshot', async ({ page }) => {
  await page.goto(process.env.LANDING_URL ?? 'http://localhost:3000');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Indicadores de foto' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator(".brand-loader")).toBeHidden();
  await page.screenshot({ path: '/tmp/landing-capture.png', fullPage: true });
  console.log('Screenshot saved');
  const icons = await page.locator('.material-symbols-outlined').count();
  console.log('Material Symbols icons found:', icons);
  const images = await page.locator('img').count();
  console.log('Images found:', images);
  console.log('Title:', await page.title());
  console.log('Body classes:', await page.locator('body').getAttribute('class'));
});
