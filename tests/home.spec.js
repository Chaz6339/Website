// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

const ROLES = ['a Student', 'a Founder', 'an Innovator', 'a Developer!'];

test('home loads with no errors and shows name, intro and bio', async ({ page, baseURL }) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));

  await page.goto('/');

  await expect(page.getByTestId('name')).toContainText('Chaz');
  await expect(page.getByTestId('intro')).not.toBeEmpty();
  await expect(page.getByTestId('bio')).not.toBeEmpty();

  expect(errors).toEqual([]);
});

test('the greeting has a decorative waving hand', async ({ page }) => {
  await page.goto('/');

  const wave = page.getByTestId('wave');
  await expect(wave).toBeVisible();
  await expect(wave).toHaveAttribute('aria-hidden', 'true');
});

test('"I\'m also…" types through each role and settles on the last', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');

  const typing = page.getByTestId('typing');
  await expect(typing).toBeVisible();

  const seen = new Set();
  for (let t = 0; t < 70_000; t += 250) {
    await page.clock.runFor(250);
    seen.add(await typing.textContent());
  }

  for (const role of ROLES) expect([...seen], role).toContain(role);
  // The last role is never deleted.
  await expect(typing).toHaveText('a Developer!');
});

test('particles drift in the background without blocking the page', async ({ page }) => {
  await page.goto('/');

  const canvas = page.getByTestId('particles');
  await expect(canvas).toHaveCount(1);
  await expect(canvas).toHaveAttribute('aria-hidden', 'true');
  expect(await canvas.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');

  // Something has actually been painted.
  await expect
    .poll(() =>
      canvas.evaluate((el) => {
        const c = /** @type {HTMLCanvasElement} */ (el);
        const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return true;
        return false;
      })
    )
    .toBe(true);
});

// Counts canvas pixels that are clearly coral (the pointer's colour), which
// nothing else on the canvas uses.
const coralPixels = (canvas) =>
  canvas.evaluate((el) => {
    const c = /** @type {HTMLCanvasElement} */ (el);
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 40 && data[i] > 180 && data[i + 2] < 140) n++;
    }
    return n;
  });

test('particles react to the pointer, and let go when it leaves', async ({ page }) => {
  await page.goto('/');
  const canvas = page.getByTestId('particles');
  await expect(canvas).toHaveCount(1);
  await page.waitForTimeout(300);
  expect(await coralPixels(canvas)).toBe(0);

  await page.mouse.move(600, 400);
  await page.mouse.move(620, 410);
  await expect.poll(() => coralPixels(canvas)).toBeGreaterThan(0);

  await page.evaluate(() => document.documentElement.dispatchEvent(new Event('pointerleave')));
  await expect.poll(() => coralPixels(canvas)).toBe(0);
});

test('particles exist only on the home page', async ({ page }) => {
  await page.goto('/career.html');
  await expect(page.getByTestId('particles')).toHaveCount(0);
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('no particles, no typing: the final role shows statically', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByTestId('particles')).toHaveCount(0);
    await expect(page.getByTestId('typing')).toBeHidden();
    await expect(page.getByTestId('role-static')).toBeVisible();
    await expect(page.getByTestId('role-static')).toHaveText('a Developer!');
    expect(
      await page.getByTestId('wave').evaluate((el) => getComputedStyle(el).animationName)
    ).toBe('none');
  });
});

test.describe('with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  test('the greeting and final role show statically', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByTestId('name')).toContainText('Chaz');
    await expect(page.getByTestId('role-static')).toHaveText('a Developer!');
    await expect(page.getByTestId('typing')).toBeHidden();
  });
});
