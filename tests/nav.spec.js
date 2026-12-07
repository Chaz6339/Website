// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

// Every page, the nav link that should reach it, and a selector unique to it.
const PAGES = [
  { name: 'Home', path: '/index.html', url: /\/(index\.html)?$/, marker: 'name' },
  { name: 'Career', path: '/career.html', url: /\/career\.html$/, marker: 'career-title' },
  { name: 'Contact', path: '/contact.html', url: /\/contact\.html$/, marker: 'contact-title' },
];
const LINK_NAMES = PAGES.map((p) => p.name);

const siteNav = (page) => page.getByRole('navigation', { name: 'Site' });

for (const target of PAGES) {
  test.describe(`${target.name} page`, () => {
    test('loads with no errors and shows the shared chrome', async ({ page, baseURL }) => {
      const errors = trackPageErrors(page, /** @type {string} */ (baseURL));

      await page.goto(target.path);

      await expect(page.getByTestId(target.marker)).toBeVisible();
      await expect(page.locator('body > header')).toHaveCount(1);
      await expect(page.locator('body > footer')).toHaveCount(1);
      await expect(page.getByTestId('site-footer')).toBeVisible();
      await expect(siteNav(page).getByRole('link')).toHaveText(LINK_NAMES);

      expect(errors).toEqual([]);
    });

    test('marks itself, and only itself, as the current page', async ({ page }) => {
      await page.goto(target.path);

      const current = siteNav(page).locator('[aria-current="page"]');
      await expect(current).toHaveCount(1);
      await expect(current).toHaveText(target.name);
    });

    test('each nav link reaches the right page', async ({ page }) => {
      for (const dest of PAGES) {
        await page.goto(target.path);
        await siteNav(page).getByRole('link', { name: dest.name }).click();
        await expect(page).toHaveURL(dest.url);
        await expect(page.getByTestId(dest.marker)).toBeVisible();
      }
    });
  });
}

test('the root URL marks Home as current', async ({ page }) => {
  await page.goto('/');
  await expect(siteNav(page).locator('[aria-current="page"]')).toHaveText('Home');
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
