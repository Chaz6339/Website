// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

// Every page, the nav link that should reach it, and a selector unique to it.
const PAGES = [
  { name: 'Home', path: '/index.html', url: /\/(index\.html)?$/, marker: 'name' },
  { name: 'About', path: '/about.html', url: /\/about\.html$/, marker: 'about-title' },
  { name: 'Career', path: '/career.html', url: /\/career\.html$/, marker: 'career-title' },
  { name: 'Contact', path: '/contact.html', url: /\/contact\.html$/, marker: 'contact-title' },
];
const LINK_NAMES = PAGES.map((p) => p.name);
// Home has no header: the other pages are bubbles (and Home itself isn't listed).
const HOME = PAGES[0];
const HEADER_PAGES = PAGES.filter((p) => p !== HOME);
const linksOn = (target) => (target === HOME ? LINK_NAMES.slice(1) : LINK_NAMES);
const destsFrom = (target) => PAGES.filter((p) => linksOn(target).includes(p.name));

const siteNav = (page) => page.getByRole('navigation', { name: 'Site' });

for (const target of PAGES) {
  test.describe(`${target.name} page`, () => {
    test('loads with no errors and shows the shared chrome', async ({ page, baseURL }) => {
      const errors = trackPageErrors(page, /** @type {string} */ (baseURL));

      await page.goto(target.path);

      await expect(page.getByTestId(target.marker)).toBeVisible();
      await expect(page.locator('body > header')).toHaveCount(target === HOME ? 0 : 1);
      await expect(page.locator('body > footer')).toHaveCount(1);
      await expect(page.getByTestId('site-footer')).toBeVisible();
      await expect(siteNav(page).getByRole('link')).toHaveText(linksOn(target));

      expect(errors).toEqual([]);
    });

    test('marks itself, and only itself, as the current page', async ({ page }) => {
      await page.goto(target.path);

      const current = siteNav(page).locator('[aria-current="page"]');
      if (target === HOME) {
        await expect(siteNav(page).getByRole('link', { name: 'Home' })).toHaveCount(0);
        return;
      }
      await expect(current).toHaveCount(1);
      await expect(current).toHaveText(target.name);
    });

    test('each nav link reaches the right page', async ({ page }) => {
      // Home's bubbles float, so click them still (reduced motion stops the bobbing).
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const dest of destsFrom(target)) {
        await page.goto(target.path);
        await siteNav(page).getByRole('link', { name: dest.name }).click();
        await expect(page).toHaveURL(dest.url);
        await expect(page.getByTestId(dest.marker)).toBeVisible();
      }
    });
  });
}

// Hover (or keyboard focus) draws a line under the link's text, drawn by its
// list item's ::after.
const underlineWidth = (link) =>
  link.evaluate((el) => parseFloat(getComputedStyle(el.parentElement, '::after').width));
const textWidth = (link) => link.evaluate((el) => el.getBoundingClientRect().width);

test('a nav link draws an underline across its width on hover', async ({ page }) => {
  await page.goto('/contact.html');
  const link = siteNav(page).getByRole('link', { name: 'Career' });

  expect(await underlineWidth(link)).toBe(0);

  await link.hover();
  const full = await textWidth(link);
  await expect.poll(() => underlineWidth(link)).toBeCloseTo(full, 0);

  await page.mouse.move(0, 0);
  await expect.poll(() => underlineWidth(link)).toBe(0);
});

test('a nav link draws the underline when focused by keyboard', async ({ page }) => {
  await page.goto('/contact.html');
  const link = siteNav(page).getByRole('link', { name: 'Career' });

  await link.focus();
  const full = await textWidth(link);
  await expect.poll(() => underlineWidth(link)).toBeCloseTo(full, 0);
});

// The fixed header: a brand link, never covers content, and tucks away while
// scrolling down (returning on scroll up or keyboard focus).
const header = (page) => page.locator('body > header');
const headerBox = async (page) => /** @type {any} */ (await header(page).boundingBox());

test('the header brand links home from every page', async ({ page }) => {
  for (const { path } of HEADER_PAGES) {
    await page.goto(path);
    const brand = header(page).locator(':scope > a');
    await expect(brand).toHaveText(/^Chaz$/);
    await brand.click();
    await expect(page).toHaveURL(/\/(index\.html)?$/);
  }
});

test('page content starts below the fixed header', async ({ page }) => {
  for (const { path, marker } of HEADER_PAGES) {
    await page.goto(path);
    const bar = await headerBox(page);
    const content = /** @type {any} */ (await page.getByTestId(marker).boundingBox());
    expect(content.y, path).toBeGreaterThanOrEqual(bar.y + bar.height);
  }
});

test('the header hides on scroll down, returns on scroll up and on focus', async ({ page }) => {
  await page.goto('/career.html');
  expect((await headerBox(page)).y).toBe(0);

  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 600);
  await expect.poll(async () => (await headerBox(page)).y + (await headerBox(page)).height).toBeLessThanOrEqual(0);

  await page.mouse.wheel(0, -200);
  await expect.poll(async () => (await headerBox(page)).y).toBe(0);

  await page.mouse.wheel(0, 600);
  await expect.poll(async () => (await headerBox(page)).y).toBeLessThan(0);
  await header(page).getByRole('link', { name: 'Contact' }).focus();
  await expect.poll(async () => (await headerBox(page)).y).toBe(0);
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the header stays put while scrolling', async ({ page }) => {
    await page.goto('/career.html');
    await page.mouse.move(400, 400);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(500);
    expect((await headerBox(page)).y).toBe(0);
  });
});

test('the root URL is Home: bubbles for the other pages, no header', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body > header')).toHaveCount(0);
  await expect(siteNav(page).getByRole('link')).toHaveText(['About', 'Career', 'Contact']);
});

test('clean URLs (as Vercel can serve them) mark the right page', async ({ page }) => {
  // The local server has no clean URLs, so serve career.html at /career.
  await page.route('**/career', (route) => route.fulfill({ path: 'career.html' }));
  await page.goto('/career');
  await expect(siteNav(page).locator('[aria-current="page"]')).toHaveText('Career');
});

// Site chrome comes only from chrome.js (plus the <noscript> nav). Page content
// in <main> may use semantic <header>/<nav>/<footer> freely, so it's excluded.
test('page sources hold no site-chrome markup outside <noscript> and <main>', async ({ request }) => {
  for (const { path } of PAGES) {
    const res = await request.get(path);
    expect(res.ok(), path).toBe(true);
    const html = await res.text();
    const bodyLevel = html
      .replace(/<noscript>[\s\S]*?<\/noscript>/g, '')
      .replace(/<main\b[\s\S]*?<\/main>/g, '');
    expect(bodyLevel, path).toMatch(/<body\b/i);
    expect(bodyLevel, path).not.toMatch(/<(header|nav|footer)\b/i);
  }
});

test.describe('with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  for (const target of PAGES) {
    test(`${target.name}: the <noscript> nav is visible and its links work`, async ({ page }) => {
      for (const dest of PAGES) {
        await page.goto(target.path);
        const nav = siteNav(page);
        await expect(nav.getByRole('link')).toHaveText(LINK_NAMES);
        await nav.getByRole('link', { name: dest.name }).click();
        await expect(page).toHaveURL(dest.url);
        await expect(page.getByTestId(dest.marker)).toBeVisible();
      }
    });
  }
});

for (const width of [390, 320]) {
  test(`every header link is fully on screen at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/about.html');
    const links = page.locator('body > header a');
    await expect(links).toHaveCount(5);
    const boxes = await links.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
    }
    // One row: nothing wraps under the header.
    expect(new Set(boxes.slice(1).map((b) => Math.round(b.top))).size).toBe(1);
  });
}
