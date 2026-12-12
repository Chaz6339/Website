// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

const LINKEDIN_URL = 'https://www.linkedin.com/in/charlie-zukauskas/';

// Attributes only: the test never navigates to linkedin.com (external).
test('contact page offers a labeled LinkedIn link', async ({ page, baseURL }) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));

  await page.goto('/contact.html');

  const main = page.getByRole('main');
  const link = main.getByRole('link', { name: 'LinkedIn' });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveText('LinkedIn');
  await expect(link).toHaveAttribute('href', LINKEDIN_URL);

  // Opens in a new tab, without handing the opener to linkedin.com.
  await expect(link).toHaveAttribute('target', '_blank');
  const rel = ((await link.getAttribute('rel')) ?? '').split(/\s+/);
  expect(rel).toEqual(expect.arrayContaining(['noopener', 'noreferrer']));

  // One way to reach Chaz: no form, email or other socials.
  await expect(main.getByRole('link')).toHaveCount(1);
  await expect(main.locator('form')).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('the contact link sits on a postcard, and the whole card is clickable', async ({ page }) => {
  await page.goto('/contact.html');
  const card = page.getByTestId('postcard');
  await expect(card.getByRole('link', { name: 'LinkedIn' })).toBeVisible();
  await expect(card.getByTestId('postcard-stamp')).toBeVisible();
  await expect(card.locator('a svg')).toHaveAttribute('aria-hidden', 'true');
  // Wait out the drop-in, then probe near each corner.
  await card.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  const hits = await card.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]].map(
      ([x, y]) => !!document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)?.closest('a[href*="linkedin.com"]')
    );
  });
  expect(hits).toEqual([true, true, true, true]);
});

test('the postcard fits a phone without sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/contact.html');
  const box = await page.getByTestId('postcard').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});

test('the postcard holds still with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/contact.html');
  const running = await page.getByTestId('postcard').evaluate((el) => el.getAnimations({ subtree: true }).length);
  expect(running).toBe(0);
});
