// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

const ROLES = ['a Student', 'a Founder', 'an Innovator', 'a Developer!'];

test('home loads with no errors and keeps it simple: name and role only', async ({ page, baseURL }) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));

  await page.goto('/');

  await expect(page.getByTestId('name')).toContainText('Chaz');
  await expect(page.getByTestId('role')).not.toBeEmpty();
  await expect(page.locator('.hero > *')).toHaveCount(2);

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

test('particles are a mix of fish, code symbols and lightbulbs', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/');
  const kinds = await page.getByTestId('particles').getAttribute('data-kinds');
  expect(kinds.split(',').sort()).toEqual(['bulb', 'code', 'fish']);
});

// Counts canvas pixels that are clearly coral (the old pointer ring's colour).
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

test('particles ignore the pointer', async ({ page }) => {
  await page.goto('/');
  const canvas = page.getByTestId('particles');
  await expect(canvas).toHaveCount(1);

  await page.mouse.move(600, 400);
  await page.mouse.move(620, 410);
  await page.waitForTimeout(300);
  expect(await coralPixels(canvas)).toBe(0);
});

test('all home text is centred in the viewport, over the particles, in the blue', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/');

  const ids = ['name', 'role'];
  const boxes = [];
  for (const id of ids) {
    const loc = page.getByTestId(id);
    const box = await loc.boundingBox();
    // Visible without scrolling, and centred horizontally.
    expect(box.y + box.height, id).toBeLessThanOrEqual(800);
    if (id === 'name') expect(Math.abs(box.x + box.width / 2 - 600), id).toBeLessThan(10);
    expect(await loc.evaluate((el) => getComputedStyle(el).textAlign), id).toBe('center');
    boxes.push(box);
  }
  const role = await page.locator('.role-line').boundingBox();
  expect(Math.abs(role.x + role.width / 2 - 600)).toBeLessThan(10);

  // The group as a whole is centred vertically.
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  expect(Math.abs((top + bottom) / 2 - 400)).toBeLessThan(12);

  // Nothing is black: body text takes the site blue.
  for (const id of ids) {
    expect(
      await page.getByTestId(id).evaluate((el) => getComputedStyle(el).color),
      id
    ).toBe('rgb(74, 98, 163)');
  }
  expect(
    await page.getByTestId('site-footer').evaluate((el) => getComputedStyle(el).color)
  ).toBe('rgb(74, 98, 163)');
});

test('the hero is set in the vendored Outfit font', async ({ page }) => {
  await page.goto('/');
  const name = page.getByTestId('name');
  expect(await name.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Outfit');
  // The font file really loaded (not a silent fallback).
  await expect
    .poll(() => page.evaluate(() => document.fonts.check('300 1em Outfit')))
    .toBe(true);
  expect(
    await page.evaluate(() => [...document.fonts].some((f) => f.family === 'Outfit' && f.status === 'loaded'))
  ).toBe(true);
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

test.describe('nav bubbles', () => {
  const NAMES = ['About', 'Career', 'Contact'];
  const bubbleLink = (page, name) =>
    page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name });

  for (const [width, height] of [
    [1200, 800],
    [375, 667],
  ]) {
    test(`a centred cluster of round bubbles, slightly overlapping, at ${width}x${height}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' }); // hold them still to measure
      await page.setViewportSize({ width, height });
      await page.goto('/');

      const roleBox = await page.locator('.role-line').boundingBox();
      const boxes = [];
      for (const name of NAMES) {
        const bubble = bubbleLink(page, name);
        await expect(bubble).toBeVisible();
        const box = await bubble.boundingBox();
        expect(Math.abs(box.width - box.height), name).toBeLessThan(1);
        expect(box.width, name).toBeGreaterThan(80);
        expect(await bubble.evaluate((el) => getComputedStyle(el).borderTopLeftRadius), name).toBe('50%');
        // Fully on screen, below the text.
        expect(box.x, name).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, name).toBeLessThanOrEqual(width);
        expect(box.y + box.height, name).toBeLessThanOrEqual(height);
        expect(box.y, name).toBeGreaterThanOrEqual(roleBox.y + roleBox.height);
        // Its middle is not covered by a neighbour.
        const onTop = await bubble.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
        });
        expect(onTop, name).toBe(true);
        boxes.push(box);
      }

      // Neighbours overlap a little: centres closer than one diameter, but not much.
      for (let i = 1; i < boxes.length; i++) {
        const gap = Math.hypot(boxes[i].x - boxes[i - 1].x, boxes[i].y - boxes[i - 1].y);
        expect(gap / boxes[i].width, NAMES[i]).toBeLessThan(0.92);
        expect(gap / boxes[i].width, NAMES[i]).toBeGreaterThan(0.78);
      }
      const middle = (boxes[0].x + boxes[2].x + boxes[2].width) / 2;
      expect(Math.abs(middle - width / 2)).toBeLessThan(10);
    });
  }

  test('a hovered bubble comes to the front', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const bubble = bubbleLink(page, 'About');
    await bubble.hover();
    await expect(bubble).toHaveCSS('z-index', '1');
  });

  test('a bubble lights up on hover', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const bubble = page.getByRole('link', { name: 'Career' });
    const border = () => bubble.evaluate((el) => getComputedStyle(el).borderTopColor);
    const before = await border();
    await bubble.hover();
    await expect.poll(border).not.toBe(before);
  });

  test('bubbles bob gently, but not with reduced motion', async ({ page }) => {
    await page.goto('/');
    const bubble = page.getByRole('link', { name: 'Career' });
    expect(await bubble.evaluate((el) => getComputedStyle(el).animationName)).not.toBe('none');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await bubble.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });
});
