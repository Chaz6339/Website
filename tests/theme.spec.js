// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

const PATHS = ['/', '/about.html', '/career.html', '/contact.html'];

const toggle = (page) => page.getByTestId('theme-toggle');
const flashlight = (page) => page.getByTestId('flashlight');
const theme = (page) => page.evaluate(() => document.documentElement.dataset.theme || 'light');

/** Parse "rgb(r, g, b)" / "rgba(r, g, b, a)" into [r, g, b]. */
const rgb = (css) => /** @type {number[]} */ (css.match(/[\d.]+/g).slice(0, 3).map(Number));
const luminance = ([r, g, b]) => {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

for (const path of PATHS) {
  test.describe(`dark mode switch on ${path}`, () => {
    test('is a labelled switch in the footer, off by default, with no flashlight', async ({
      page,
      baseURL,
    }) => {
      const errors = trackPageErrors(page, /** @type {string} */ (baseURL));
      await page.goto(path);

      const sw = toggle(page);
      await expect(sw).toBeVisible();
      await expect(sw).toHaveRole('switch');
      await expect(sw).toHaveAccessibleName(/dark mode/i);
      await expect(sw).toHaveAttribute('aria-checked', 'false');
      await expect(page.locator('body > footer').getByTestId('theme-toggle')).toHaveCount(1);
      expect(await theme(page)).toBe('light');
      await expect(flashlight(page)).toBeHidden();

      expect(errors).toEqual([]);
    });

    test('turns the page dark (flashlight on Home only), and turns back off', async ({ page }) => {
      await page.goto(path);
      const bg = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
      const lightBg = await bg();

      await toggle(page).click();
      await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');
      expect(await theme(page)).toBe('dark');
      expect(luminance(rgb(await bg()))).toBeLessThan(0.05);
      if (path === '/') {
        // Only Home gets the flashlight; other pages are plain dark mode.
        await expect(flashlight(page)).toBeAttached();
        await expect(flashlight(page)).toHaveAttribute('aria-hidden', 'true');
        expect(await flashlight(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
      } else {
        await expect(flashlight(page)).toHaveCount(0);
      }

      await toggle(page).click();
      await expect(toggle(page)).toHaveAttribute('aria-checked', 'false');
      expect(await theme(page)).toBe('light');
      expect(await bg()).toBe(lightBg);
      await expect(flashlight(page)).toBeHidden();
    });

    test('keeps the main text readable in the dark', async ({ page }) => {
      await page.goto(path);
      await toggle(page).click();
      const target = page.locator('main h1, main p').first();
      const [fg, bg] = await target.evaluate((el) => [
        getComputedStyle(el).color,
        getComputedStyle(document.documentElement).backgroundColor,
      ]);
      expect(contrast(rgb(fg), rgb(bg))).toBeGreaterThanOrEqual(4.5);
    });

    test('is operable from the keyboard', async ({ page }) => {
      await page.goto(path);
      await toggle(page).focus();
      await page.keyboard.press('Space');
      expect(await theme(page)).toBe('dark');
      await page.keyboard.press('Enter');
      expect(await theme(page)).toBe('light');
    });
  });
}

test('the choice sticks across reloads and pages', async ({ page }) => {
  await page.goto('/');
  await toggle(page).click();

  await page.reload();
  expect(await theme(page)).toBe('dark');
  await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');

  await page.goto('/contact.html');
  expect(await theme(page)).toBe('dark');
  await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');

  await toggle(page).click();
  await page.goto('/career.html');
  expect(await theme(page)).toBe('light');
});

test('a saved dark choice shows the switch already on (no knob slide on load)', async ({ page }) => {
  await page.goto('/contact.html');
  await toggle(page).click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');
  const running = await page
    .locator('.theme-knob')
    .evaluate((el) => el.getAnimations().length);
  expect(running).toBe(0);
});

test('the saved theme is applied before first paint (blocking script in <head>)', async ({
  request,
}) => {
  for (const path of PATHS) {
    const html = await (await request.get(path)).text();
    const head = html.match(/<head>([\s\S]*?)<\/head>/)?.[1] ?? '';
    const tag = head.match(/<script\b[^>]*src="theme\.js"[^>]*>/)?.[0];
    expect(tag, path).toBeTruthy();
    expect(tag, path).not.toMatch(/\b(defer|async)\b/);
  }
});

test('the header, nav and bubbles go dark too', async ({ page }) => {
  await page.goto('/career.html');
  await toggle(page).click();
  const headerBg = await page.locator('body > header').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(luminance(rgb(headerBg))).toBeLessThan(0.1);
  const link = page.locator('body > header nav a').first();
  const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  expect(contrast(rgb(await link.evaluate((el) => getComputedStyle(el).color)), rgb(bg))).toBeGreaterThanOrEqual(4.5);

  await page.goto('/');
  const bubble = page.getByRole('link', { name: 'Career' });
  const border = await bubble.evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(border).not.toContain('rgba(255, 255, 255, 0.95)');
});

test.describe('the flashlight', () => {
  test('is fixed on the centre of the content and ignores the pointer', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 700 });
    await page.goto('/');
    // Keyboard, not click: keep the pointer out of it until we move it ourselves.
    await toggle(page).focus();
    await page.keyboard.press('Space');

    const pos = () =>
      flashlight(page).evaluate((el) => {
        const s = getComputedStyle(el);
        return [s.getPropertyValue('--fx').trim(), s.getPropertyValue('--fy').trim()];
      });

    expect(await pos()).toEqual(['50%', '50%']);
    await page.mouse.move(200, 300);
    await page.mouse.move(800, 100);
    await page.waitForTimeout(300);
    expect(await pos()).toEqual(['50%', '50%']);
  });

  test('other pages go dark without a flashlight', async ({ page }) => {
    for (const path of ['/career.html', '/contact.html']) {
      await page.goto(path);
      // The choice persists across pages, so only click when still light.
      if ((await theme(page)) === 'light') await toggle(page).click();
      expect(await theme(page), path).toBe('dark');
      await expect(flashlight(page), path).toHaveCount(0);
    }
  });

  test('dims the edges: the beam is clear in the middle and dark at the rim', async ({ page }) => {
    await page.goto('/');
    await toggle(page).click();
    const image = await flashlight(page).evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(image).toContain('radial-gradient');
    // Transparent at the centre, a mostly opaque dark at the edge.
    expect(image).toMatch(/rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\)/);
    const alphas = [...image.matchAll(/rgba\(\s*\d+,\s*\d+,\s*\d+,\s*([\d.]+)\)/g)].map((m) => Number(m[1]));
    expect(Math.max(...alphas)).toBeGreaterThanOrEqual(0.85);
  });

  test('never blocks clicks on the page', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await toggle(page).click();
    const link = page.getByRole('link', { name: 'Career' });
    await link.scrollIntoViewIfNeeded();
    const hit = await link.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
    });
    expect(hit).toBe(true);
  });

  test('keeps the switch reachable (not dimmed) so you can turn the light back on', async ({
    page,
  }) => {
    await page.goto('/');
    await toggle(page).click();
    const above = await toggle(page).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    expect(above).toBe(true);
    const z = await page.locator('body > footer').evaluate((el) => getComputedStyle(el).zIndex);
    const fz = await flashlight(page).evaluate((el) => getComputedStyle(el).zIndex);
    expect(Number(z)).toBeGreaterThan(Number(fz));
  });
});

test.describe('with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  test('the site stays light and has no dead switch', async ({ page }) => {
    await page.goto('/');
    await expect(toggle(page)).toHaveCount(0);
    expect(await theme(page).catch(() => 'light')).toBe('light');
  });
});

test.describe('home page entrance', () => {
  test('the hero fades in piece by piece', async ({ page }) => {
    await page.goto('/');
    for (const sel of ['h1[data-testid="name"]', '.role-line']) {
      const name = await page.locator(sel).evaluate((el) => getComputedStyle(el).animationName);
      expect(name, sel).not.toBe('none');
    }
    const delays = await page
      .locator('.hero > *')
      .evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).animationDelay)));
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(new Set(delays).size).toBe(delays.length);
  });

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('everything is simply there', async ({ page }) => {
      await page.goto('/');
      for (const sel of ['h1[data-testid="name"]', '.role-line']) {
        const el = page.locator(sel);
        expect(await el.evaluate((e) => getComputedStyle(e).animationName), sel).toBe('none');
        await expect(el).toHaveCSS('opacity', '1');
      }
    });
  });
});

// Solid colour, no gradients: the designer finds them machine-made.
for (const theme of ['light', 'dark']) {
  test(`header rule and name are solid blue in ${theme} mode`, async ({ page }) => {
    const look = () =>
      page.evaluate(() => {
        const rule = document.querySelector('body > header');
        const name = document.querySelector('h1[data-testid="name"]');
        if (rule) {
          const s = getComputedStyle(rule, '::after');
          return { colour: s.backgroundColor, image: s.backgroundImage };
        }
        const parts = [name, ...name.querySelectorAll('span:not([aria-hidden])')].map((el) => getComputedStyle(el));
        return {
          colour: [...new Set(parts.map((s) => s.color))].join(' '),
          image: [...new Set(parts.map((s) => s.backgroundImage))].join(' '),
        };
      });
    const blue = theme === 'dark' ? 'rgb(157, 178, 238)' : 'rgb(74, 98, 163)';
    for (const path of ['/about.html', '/index.html']) {
      await page.goto(path);
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      expect(await look(), path).toEqual({ colour: blue, image: 'none' });
    }
  });
}
