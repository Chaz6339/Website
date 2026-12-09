// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

// The About page: a fixed, full-viewport "journey" of 14 photo frames behind the
// text. Scrolling crossfades frame to frame while each frame slowly zooms toward
// its focal point, as if travelling into the photo (garage -> river -> code).
const FRAME_COUNT = 14;
const LAST = FRAME_COUNT - 1;

const scene = (page) => page.getByTestId('about-scene');
const frames = (page) => page.getByTestId('scene-frame');
const chapters = (page) => page.getByTestId('about-chapter');
const frameOpacity = (page, i) => frames(page).nth(i).evaluate((el) => parseFloat(getComputedStyle(el).opacity));
const frameScale = (page, i) =>
  frames(page)
    .nth(i)
    .evaluate((el) => {
      const t = getComputedStyle(el).transform;
      return t === 'none' ? 1 : parseFloat(t.match(/matrix\(([^,]+)/)?.[1] ?? '1');
    });

/** Scroll to a fraction (0-1) of the page's total scroll range. */
const scrollToProgress = (page, p) =>
  page.evaluate((frac) => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, Math.round(max * frac));
  }, p);

/** Parse "rgb(a)(r, g, b[, a])" into [r, g, b, a]. */
const rgba = (css) => {
  const n = /** @type {number[]} */ (css.match(/[\d.]+/g).map(Number));
  return [n[0], n[1], n[2], n[3] ?? 1];
};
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
/** Composite a translucent colour over a solid backdrop. */
const over = ([r, g, b, a], [br, bg, bb]) => [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a)];

test('About loads with no errors: a title, chapters of text, and 14 decorative frames', async ({
  page,
  baseURL,
}) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));
  await page.goto('/about.html');

  await expect(page.getByTestId('about-title')).toBeVisible();
  expect(await chapters(page).count()).toBeGreaterThanOrEqual(5);
  await expect(frames(page)).toHaveCount(FRAME_COUNT);

  // Pure decoration: hidden from assistive tech, no alt text, size known up front.
  await expect(scene(page)).toHaveAttribute('aria-hidden', 'true');
  for (let i = 0; i < FRAME_COUNT; i++) {
    const img = frames(page).nth(i);
    await expect(img).toHaveAttribute('alt', '');
    await expect(img).toHaveAttribute('width', /^\d+$/);
    await expect(img).toHaveAttribute('height', /^\d+$/);
  }
  expect(errors).toEqual([]);
});

test('every frame file exists and is a light, optimised JPEG', async ({ page, request }) => {
  await page.goto('/about.html');
  const srcs = await frames(page).evaluateAll((imgs) => imgs.map((i) => i.getAttribute('src')));
  expect(srcs).toHaveLength(FRAME_COUNT);
  expect(new Set(srcs).size).toBe(FRAME_COUNT);
  for (const src of srcs) {
    const res = await request.get('/' + src);
    expect(res.status(), String(src)).toBe(200);
    expect(res.headers()['content-type'], String(src)).toMatch(/image\/jpeg/);
    expect((await res.body()).length, String(src)).toBeLessThan(400 * 1024);
  }
});

test('the scene is fixed over the whole viewport, behind everything, and ignores the pointer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/about.html');
  await scrollToProgress(page, 0.5);

  const box = /** @type {any} */ (await scene(page).boundingBox());
  expect(box).toMatchObject({ x: 0, y: 0, width: 1280, height: 800 });
  const css = await scene(page).evaluate((el) => {
    const s = getComputedStyle(el);
    return { position: s.position, zIndex: s.zIndex, pointerEvents: s.pointerEvents };
  });
  expect(css).toEqual({ position: 'fixed', zIndex: '-1', pointerEvents: 'none' });
});

test('starts on the first frame; later frames are hidden until scrolled to', async ({ page }) => {
  await page.goto('/about.html');
  expect(await frameOpacity(page, 0)).toBe(1);
  for (let i = 1; i < FRAME_COUNT; i++) expect(await frameOpacity(page, i), `frame ${i}`).toBe(0);
});

test('scrolling crossfades frame to frame, ending on the last frame', async ({ page }) => {
  await page.goto('/about.html');

  // Frame k is the one fully showing at k/13 of the scroll range.
  for (const k of [3, 7, 10, LAST]) {
    await scrollToProgress(page, k / LAST);
    await expect.poll(() => frameOpacity(page, k), { message: `frame ${k} shows` }).toBeGreaterThan(0.95);
    if (k < LAST) await expect.poll(() => frameOpacity(page, k + 1)).toBeLessThan(0.05);
  }

  // And back up again: scrubbed, not a one-way trigger.
  await scrollToProgress(page, 0);
  await expect.poll(() => frameOpacity(page, 1)).toBeLessThan(0.05);
  await expect.poll(() => frameOpacity(page, 0)).toBeGreaterThan(0.95);
});

test('each frame zooms in as you travel through it', async ({ page }) => {
  await page.goto('/about.html');
  expect(await frameScale(page, 0)).toBe(1);

  await scrollToProgress(page, 0.9 / LAST);
  await expect.poll(() => frameScale(page, 0)).toBeGreaterThan(1.05);
  expect(await frameScale(page, 0)).toBeLessThan(1.4); // a drift, not a lunge
});

test('far-off frames are not downloaded until you get near them', async ({ page }) => {
  const requested = /** @type {string[]} */ ([]);
  page.on('request', (req) => {
    if (/about-images\//.test(req.url())) requested.push(req.url());
  });
  await page.goto('/about.html');
  await expect.poll(() => requested.length).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  expect(requested.some((u) => /01-/.test(u))).toBe(true);
  expect(requested.some((u) => /14-/.test(u))).toBe(false);

  await scrollToProgress(page, 1);
  await expect.poll(() => requested.some((u) => /14-/.test(u))).toBe(true);
});

test('page is long enough to travel, and the last chapter is reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/about.html');
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(height).toBeGreaterThan(800 * 6);
  await scrollToProgress(page, 1);
  await expect(chapters(page).last()).toBeInViewport();
});

test.describe('text stays readable over the photos', () => {
  for (const mode of ['light', 'dark']) {
    test(`${mode} theme: chapters and footer sit on a scrim`, async ({ page }) => {
      await page.goto('/about.html');
      if (mode === 'dark') await page.getByTestId('theme-toggle').click();
      // Worst case: the scrim over a photo as dark (light theme) or as bright (dark theme) as it gets.
      const backdrop = mode === 'light' ? [0, 0, 0] : [255, 255, 255];

      for (const target of [chapters(page).first(), page.locator('body > footer')]) {
        const [fg, bg] = await target.evaluate((el) => {
          const p = el.querySelector('h1, h2, p') || el;
          return [getComputedStyle(p).color, getComputedStyle(el).backgroundColor];
        });
        const card = rgba(bg);
        expect(card[3], `${mode} scrim opacity`).toBeGreaterThanOrEqual(0.8);
        expect(contrast(rgba(fg), over(card, backdrop)), `${mode} contrast`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});

test('no sideways scroll on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/about.html');
  await scrollToProgress(page, 0.5);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

// Plain fallback (reduced motion, or no JS): no fixed scene, no scrubbing. The
// frames are just a still gallery below the text, all visible.
for (const [label, opts] of /** @type {[string, any][]} */ ([
  ['reduced motion', { reducedMotion: 'reduce' }],
  ['JavaScript disabled', { javaScriptEnabled: false }],
])) {
  test.describe(`with ${label}`, () => {
    test.use(opts);

    test('the text shows and the frames are an ordinary, unscrubbed gallery', async ({ page }) => {
      await page.goto('/about.html');
      await expect(page.getByTestId('about-title')).toBeVisible();
      expect(await chapters(page).count()).toBeGreaterThanOrEqual(5);

      expect(await scene(page).evaluate((el) => getComputedStyle(el).position)).not.toBe('fixed');
      for (let i = 0; i < FRAME_COUNT; i++) {
        const css = await frames(page)
          .nth(i)
          .evaluate((el) => {
            const s = getComputedStyle(el);
            return { opacity: s.opacity, transform: s.transform, display: s.display, position: s.position };
          });
        expect(css, `frame ${i}`).toEqual({ opacity: '1', transform: 'none', display: 'block', position: 'static' });
      }
    });
  });
}
