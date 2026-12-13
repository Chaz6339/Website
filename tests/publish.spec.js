// @ts-check
// What a visitor sees around the pages: tab names and icon, footer line, not-found page.
const { test, expect } = require('@playwright/test');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { trackPageErrors } = require('./helpers');

const TITLES = {
  '/index.html': 'Home',
  '/about.html': 'About',
  '/career.html': 'Career',
  '/contact.html': 'Contact',
  '/404.html': 'Page not found',
};

for (const [url, title] of Object.entries(TITLES)) {
  test(`${url}: tab name, tab icon and copyright line`, async ({ page, request, baseURL }) => {
    const errors = trackPageErrors(page, /** @type {string} */ (baseURL));
    await page.goto(url);
    await expect(page).toHaveTitle(title);

    const icon = await page.locator('link[rel="icon"]').getAttribute('href');
    const res = await request.get(new URL(/** @type {string} */ (icon), page.url()).href);
    expect(res.headers()['content-type']).toBe('image/png');

    const year = new Date().getFullYear();
    await expect(page.locator('footer p')).toHaveText(`© ${year} Charlie Zukauskas`);
    expect(errors).toEqual([]);
  });
}

test('the not-found page works from any address', async ({ page }) => {
  // The host serves 404.html in place of whatever path was asked for, however deep.
  const body = fs.readFileSync(path.join(__dirname, '..', '404.html'), 'utf8');
  await page.route('**/no/such/page', (route) => route.fulfill({ status: 404, contentType: 'text/html', body }));
  await page.goto('/no/such/page');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing biting here.');
  const art = page.locator('img[data-scene="nothing"]');
  expect(await art.evaluate((el) => /** @type {HTMLImageElement} */ (el).naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('body > header')).toHaveCSS('position', 'fixed'); // style.css and chrome.js loaded
  await page.getByRole('link', { name: 'Back to the home page' }).click();
  await expect(page).toHaveURL(/\/index\.html$/);
  await expect(page.getByTestId('name')).toBeVisible();
});

test('private and clutter files stay out of the public repo', () => {
  const cwd = path.join(__dirname, '..');
  // --no-index: judge the ignore rules alone, whether or not the file is tracked or exists.
  const ignored = (/** @type {string} */ file) =>
    spawnSync('git', ['check-ignore', '--no-index', '-q', file], { cwd }).status === 0;
  for (const file of ['security-reports/audit.md', '.env', '.env.local', '.DS_Store', 'about-images/.DS_Store']) {
    expect(ignored(file), file).toBe(true);
  }
  const tracked = execFileSync('git', ['ls-files'], { cwd, encoding: 'utf8' }).split('\n');
  expect(tracked.filter((f) => /(^|\/)(\.DS_Store|\.env|security-reports\/)/.test(f))).toEqual([]);
});

test('private files stay out of a command-line deploy', () => {
  const lines = fs.readFileSync(path.join(__dirname, '..', '.vercelignore'), 'utf8').split('\n');
  for (const pattern of ['security-reports/', '.env*', '.DS_Store', 'INCIDENT.md']) {
    expect(lines, pattern).toContain(pattern);
  }
});

// tests/serve.py sends the headers from vercel.json, so these run under the real policy.
test('every response carries the security headers', async ({ request }) => {
  for (const url of [...Object.keys(TITLES), '/theme.js', '/figure-art/peek.svg']) {
    const headers = (await request.get(url)).headers();
    expect(headers['x-content-type-options'], url).toBe('nosniff');
    expect(headers['x-frame-options'], url).toBe('DENY');
    expect(headers['referrer-policy'], url).toBe('strict-origin-when-cross-origin');
    expect(headers['permissions-policy'], url).toBe('camera=(), microphone=(), geolocation=()');
    expect(headers['strict-transport-security'], url).toMatch(/max-age=\d{8,}/);
    const csp = headers['content-security-policy'];
    expect(csp, url).toContain("default-src 'self'");
    expect(csp, url).toContain("script-src 'self';");
    expect(csp, url).toContain("frame-ancestors 'none'");
  }
});

for (const url of Object.keys(TITLES)) {
  test(`${url}: the content policy blocks nothing on the page`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('theme', 'dark');
      const blocked = /** @type {string[]} */ ([]);
      Object.assign(window, { blocked });
      document.addEventListener('securitypolicyviolation', (e) => {
        blocked.push(`${e.violatedDirective} ${e.blockedURI}`);
      });
    });
    const response = await page.goto(url);
    expect(response?.headers()['content-security-policy']).toBeTruthy();
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, 900);
      await page.waitForTimeout(100);
    }
    expect(await page.evaluate(() => /** @type {any} */ (window).blocked)).toEqual([]);
  });
}
