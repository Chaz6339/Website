// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

// The About page: a fixed, full-viewport video behind the text, scrubbed by the
// scroll (scroll down = travel forward through the garage, river and desk, scroll
// up = rewind). The video is never played: about.js sets its currentTime.
const STILL_COUNT = 5;

const scene = (page) => page.getByTestId('about-scene');
const video = (page) => page.getByTestId('scene-video');
const stills = (page) => page.getByTestId('scene-still');
const chapters = (page) => page.getByTestId('about-chapter');
const time = (page) => video(page).evaluate((v) => /** @type {HTMLVideoElement} */ (v).currentTime);
const duration = (page) => video(page).evaluate((v) => /** @type {HTMLVideoElement} */ (v).duration);
/** Resolves once the video has downloaded and shows its first frame. */
const ready = (page) =>
  page.waitForFunction(() => {
    const v = /** @type {HTMLVideoElement | null} */ (document.querySelector('[data-testid="scene-video"]'));
    return !!v && v.readyState >= 2 && Number.isFinite(v.duration);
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

test('About loads with no errors: a title, chapters of text and a decorative scene', async ({
  page,
  baseURL,
}) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));
  await page.goto('/about.html');
  await ready(page);

  await expect(page.getByTestId('about-title')).toBeVisible();
  expect(await chapters(page).count()).toBeGreaterThanOrEqual(4);
  await expect(scene(page)).toHaveAttribute('aria-hidden', 'true');
  await expect(stills(page)).toHaveCount(STILL_COUNT);
  for (let i = 0; i < STILL_COUNT; i++) await expect(stills(page).nth(i)).toHaveAttribute('alt', '');
  expect(errors).toEqual([]);
});

test('the video is a muted, inline, controls-free scrub target that never plays', async ({ page }) => {
  await page.goto('/about.html');
  await ready(page);
  const v = video(page);
  await expect(v).toHaveJSProperty('muted', true);
  await expect(v).toHaveAttribute('playsinline', '');
  await expect(v).not.toHaveAttribute('controls', /.*/);
  await expect(v).not.toHaveAttribute('autoplay', /.*/);
  await expect(v).not.toHaveAttribute('loop', /.*/);
  await scrollToProgress(page, 0.5);
  await page.waitForTimeout(600);
  await expect(v).toHaveJSProperty('paused', true);
});

test('the video file exists and is light enough for a page background', async ({ page, request }) => {
  await page.goto('/about.html');
  const src = await video(page).getAttribute('data-src');
  expect(src).toMatch(/\.mp4$/);
  const res = await request.get('/' + src);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toMatch(/video\/mp4/);
  expect((await res.body()).length).toBeLessThan(12 * 1024 * 1024);
});

test('the scene is fixed over the whole viewport, behind everything, and ignores the pointer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/about.html');
  await ready(page);
  await scrollToProgress(page, 0.5);

  const box = /** @type {any} */ (await scene(page).boundingBox());
  expect(box).toMatchObject({ x: 0, y: 0, width: 1280, height: 800 });
  const vbox = /** @type {any} */ (await video(page).boundingBox());
  expect(vbox).toMatchObject({ x: 0, y: 0, width: 1280, height: 800 });
  const css = await scene(page).evaluate((el) => {
    const s = getComputedStyle(el);
    return { position: s.position, zIndex: s.zIndex, pointerEvents: s.pointerEvents };
  });
  expect(css).toEqual({ position: 'fixed', zIndex: '-1', pointerEvents: 'none' });
  await expect(stills(page).first()).toBeHidden();
});

test('scrolling scrubs the video forward and back, tracking scroll position', async ({ page }) => {
  await page.goto('/about.html');
  await ready(page);
  const total = await duration(page);
  expect(total).toBeGreaterThan(5);
  expect(await time(page)).toBeLessThan(0.1);

  for (const p of [0.25, 0.5, 0.75, 1]) {
    await scrollToProgress(page, p);
    await expect
      .poll(() => time(page), { message: `at ${p}` })
      .toBeGreaterThan(Math.min(p * total, total - 0.2) - 0.4);
    expect(await time(page)).toBeLessThanOrEqual(total);
  }

  // Rewinds, rather than being a one-way trigger.
  await scrollToProgress(page, 0.5);
  await expect.poll(() => time(page)).toBeLessThan(0.5 * total + 0.4);
  await scrollToProgress(page, 0);
  await expect.poll(() => time(page)).toBeLessThan(0.4);
});

test('a poster of the first scene covers the page while the video downloads', async ({ page }) => {
  await page.goto('/about.html');
  await expect(video(page)).toHaveAttribute('poster', /still-1-garage\.jpg$/);
});

test('if the video fails to load, the page falls back to the plain gallery', async ({ page }) => {
  await page.route('**/*.mp4', (route) => route.abort());
  await page.goto('/about.html');
  await expect(video(page)).toBeHidden();
  await expect(stills(page).first()).toBeVisible();
  expect(await scene(page).evaluate((el) => getComputedStyle(el).position)).not.toBe('fixed');
  await expect(page.getByTestId('about-title')).toBeVisible();
});

// The copy, and when each card arrives. No text over the closed garage; the
// "Car Enthusiast" card arrives as the doors open on the cars, "An Outdoorsman"
// at the top of the river, the fly-fishing line with the angler, "I'm an
// Innovator" in the room. Windows are in video seconds (see about-video/journey.mp4).
const SCENES = [
  { heading: /^Car Enthusiast$/, text: /vintage cars/, from: 3.5, to: 6.5 },
  { heading: /^An Outdoorsman$/, text: null, from: 7, to: 9.5 },
  { heading: null, text: /fly fisherman/, from: 10, to: 14 },
  { heading: /^I.m an Innovator$/, text: /building/, from: 17.5, to: 22 },
];

test('the cards carry the About copy', async ({ page }) => {
  await page.goto('/about.html');
  await expect(chapters(page)).toHaveCount(SCENES.length);
  for (const [i, sc] of SCENES.entries()) {
    const card = chapters(page).nth(i);
    if (sc.heading) await expect(card.locator('h2')).toHaveText(sc.heading);
    else await expect(card.locator('h2')).toHaveCount(0);
    if (sc.text) await expect(card.locator('p')).toHaveText(sc.text);
    else await expect(card.locator('p')).toHaveCount(0);
  }
});

test('no text over the closed garage, and each card arrives at its scene', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/about.html');
  await ready(page);
  await expect(chapters(page).first()).not.toBeInViewport();

  const total = await duration(page);
  const times = await chapters(page).evaluateAll((els, dur) => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    return els.map((el) => {
      const r = el.getBoundingClientRect();
      const centre = r.top + window.scrollY + r.height / 2 - window.innerHeight / 2;
      return (centre / max) * dur;
    });
  }, total);
  for (const [i, sc] of SCENES.entries()) {
    expect(times[i], `card ${i}`).toBeGreaterThanOrEqual(sc.from);
    expect(times[i], `card ${i}`).toBeLessThanOrEqual(sc.to);
  }
});

test('page is long enough to travel, and the last chapter is reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/about.html');
  await ready(page);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(height).toBeGreaterThan(800 * 4);
  await scrollToProgress(page, 1);
  await expect(chapters(page).last()).toBeInViewport();
});

test.describe('text stays readable over the photos', () => {
  for (const mode of ['light', 'dark']) {
    test(`${mode} theme: chapters and footer sit on a scrim`, async ({ page }) => {
      await page.goto('/about.html');
      await ready(page);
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
  await ready(page);
  await scrollToProgress(page, 0.5);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

// Plain fallback (reduced motion, or no JS): no fixed scene, no scrubbing, and the
// 11MB video is never downloaded. The stills are just a gallery below the text.
for (const [label, opts] of /** @type {[string, any][]} */ ([
  ['reduced motion', { reducedMotion: 'reduce' }],
  ['JavaScript disabled', { javaScriptEnabled: false }],
])) {
  test.describe(`with ${label}`, () => {
    test.use(opts);

    test('the text shows, the video stays away, and the stills are an ordinary gallery', async ({ page }) => {
      const requested = /** @type {string[]} */ ([]);
      page.on('request', (req) => requested.push(req.url()));
      await page.goto('/about.html');
      await page.waitForTimeout(500);

      await expect(page.getByTestId('about-title')).toBeVisible();
      expect(await chapters(page).count()).toBeGreaterThanOrEqual(4);
      expect(await scene(page).evaluate((el) => getComputedStyle(el).position)).not.toBe('fixed');
      await expect(video(page)).toBeHidden();
      expect(requested.some((u) => /\.mp4/.test(u))).toBe(false);
      for (let i = 0; i < STILL_COUNT; i++) {
        const css = await stills(page)
          .nth(i)
          .evaluate((el) => {
            const s = getComputedStyle(el);
            return { opacity: s.opacity, display: s.display, position: s.position };
          });
        expect(css, `still ${i}`).toEqual({ opacity: '1', display: 'block', position: 'static' });
      }
    });
  });
}
