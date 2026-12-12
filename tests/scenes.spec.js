// @ts-check
// The stick figure outside the Career page: two scenes on Contact, a peek on Home.
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

const SIZES = [
  [1440, 850],
  [1152, 800],
  [900, 800],
  [390, 844],
];

const loaded = (img) => img.evaluate((el) => /** @type {HTMLImageElement} */ (el).naturalWidth > 0);

/** Do the boxes of these two locators touch? */
async function overlap(a, b) {
  const [p, q] = [await a.boundingBox(), await b.boundingBox()];
  if (!p || !q) return false;
  return p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height;
}

const noSidewaysScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const [width, height] of SIZES) {
  test(`contact scenes sit around the postcard at ${width}px`, async ({ page, baseURL }) => {
    const errors = trackPageErrors(page, /** @type {string} */ (baseURL));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' }); // postcard at rest
    await page.goto('/contact.html');
    for (const name of ['fishing', 'meeting']) {
      const img = page.locator(`img[data-scene="${name}"]`);
      await expect(img).toBeVisible();
      await expect(img).toHaveAttribute('alt', /\S/);
      expect(await loaded(img)).toBe(true);
      expect(await overlap(img, page.getByTestId('postcard')), name).toBe(false);
    }
    expect(await noSidewaysScroll(page)).toBe(true);
    expect(errors).toEqual([]);
  });

  test(`he peeks in on home without covering anything at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/index.html');
    const img = page.locator('img[data-scene="peek"]');
    await expect(img).toBeVisible();
    await expect(img).toHaveAttribute('alt', '');
    expect(await loaded(img)).toBe(true);
    const box = await img.boundingBox();
    expect(box.x + box.width).toBeGreaterThan(width - 24); // at the edge of the screen
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1); // sub-pixel rounding
    for (const other of await page.locator('[data-testid="name"], .role-line, .bubble').all()) {
      // .role-line and the name are full blocks of text; bubbles are round targets.
      expect(await overlap(img, other)).toBe(false);
    }
    expect(await noSidewaysScroll(page)).toBe(true);
  });
}

test('scene art is the same character, and rests with reduced motion', async ({ request }) => {
  for (const name of ['fishing', 'meeting', 'peek']) {
    const res = await request.get(`/figure-art/${name}.svg`);
    expect(res.ok(), name).toBe(true);
    const svg = await res.text();
    expect(svg).toContain('class="halo"');
    expect(svg).toContain('#ffd54a');
    expect(svg).toContain('prefers-reduced-motion');
  }
});
