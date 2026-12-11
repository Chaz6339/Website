// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

const timeline = (page) => page.getByTestId('career-timeline');
const jobs = (page) => timeline(page).locator(':scope > li');

// Each job's start date, read from its first <time datetime>.
async function startDates(page) {
  return jobs(page).evaluateAll((items) =>
    items.map((li) => li.querySelector('time[datetime]')?.getAttribute('datetime') ?? '')
  );
}

test('career timeline is an ordered list of at least 3 jobs', async ({ page, baseURL }) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));

  await page.goto('/career.html');

  await expect(timeline(page)).toHaveJSProperty('tagName', 'OL');
  const count = await jobs(page).count();
  expect(count).toBeGreaterThanOrEqual(3);

  for (let i = 0; i < count; i++) {
    const job = jobs(page).nth(i);
    await expect(job.locator('[data-job-title]')).not.toBeEmpty();
    await expect(job.locator('[data-job-company]')).not.toBeEmpty();
    await expect(job.locator('time[datetime]').first()).not.toBeEmpty();
  }

  expect(errors).toEqual([]);
});

test('jobs run oldest to newest by start date', async ({ page }) => {
  await page.goto('/career.html');

  const dates = await startDates(page);
  expect(dates.length).toBeGreaterThanOrEqual(3);
  expect(dates.every((d) => /^\d{4}(-\d{2})?$/.test(d)), dates.join(', ')).toBe(true);
  expect(dates).toEqual([...dates].sort());
  expect(new Set(dates).size).toBe(dates.length);
});

test('only the last job is marked as current, in markup and in text', async ({ page }) => {
  await page.goto('/career.html');

  const current = timeline(page).locator(':scope > li[aria-current="true"]');
  await expect(current).toHaveCount(1);
  await expect(jobs(page).last()).toHaveAttribute('aria-current', 'true');
  await expect(jobs(page).last()).toContainText('Current');

  // Past jobs each have an end date; the current one doesn't.
  const count = await jobs(page).count();
  for (let i = 0; i < count - 1; i++) {
    await expect(jobs(page).nth(i).locator('time[datetime]')).toHaveCount(2);
    await expect(jobs(page).nth(i)).not.toContainText('Current');
  }
  await expect(jobs(page).last().locator('time[datetime]')).toHaveCount(1);
});

test('every job has a loaded logo with alt text, all different', async ({ page, baseURL }) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));
  await page.goto('/career.html');

  const count = await jobs(page).count();
  const srcs = [];
  for (let i = 0; i < count; i++) {
    const logo = jobs(page).nth(i).locator('img[data-job-logo]');
    await expect(logo).toHaveCount(1);
    await expect(logo).toHaveAttribute('alt', /\S/);
    await expect(logo).toBeVisible();
    expect(await logo.evaluate((img) => /** @type {HTMLImageElement} */ (img).naturalWidth)).toBeGreaterThan(0);
    srcs.push(await logo.getAttribute('src'));
  }
  expect(new Set(srcs).size).toBe(count);
  expect(errors).toEqual([]);
});

test.describe('with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  test('every job is visible and readable', async ({ page }) => {
    await page.goto('/career.html');

    const count = await jobs(page).count();
    expect(count).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < count; i++) {
      const job = jobs(page).nth(i);
      await expect(job).toBeVisible();
      await expect(job.locator('[data-job-title]')).toBeVisible();
      await expect(job.locator('[data-job-company]')).toBeVisible();
      await expect(job.locator('time[datetime]').first()).toBeVisible();
    }
    await expect(jobs(page).last()).toContainText('Current');
    await expectStaticTimeline(page);
    await expectStaticFigures(page);
  });
});

// --- Scroll-driven reveal (progressive enhancement) -------------------------

/** Per-job computed opacity, oldest to newest. */
async function jobOpacities(page) {
  return jobs(page).evaluateAll((items) => items.map((li) => Number(getComputedStyle(li).opacity)));
}

/** How many jobs are fully revealed (opacity 1). */
async function revealedCount(page) {
  return (await jobOpacities(page)).filter((o) => o > 0.99).length;
}

async function scrollToFraction(page, fraction) {
  await page.evaluate((f) => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, Math.round(max * f));
  }, fraction);
}

/** The static timeline: every job fully shown, no animated figure. */
async function expectStaticTimeline(page) {
  await expect(figure(page)).toHaveCount(0);
  const opacities = await jobOpacities(page);
  expect(opacities.length).toBeGreaterThanOrEqual(3);
  expect(opacities.every((o) => o === 1), opacities.join(', ')).toBe(true);
}

const figure = (page) => page.getByTestId('career-figure');

/** Static fallback: one decorative standing figure per job, no animated figure. */
async function expectStaticFigures(page) {
  await expect(figure(page)).toHaveCount(0);
  const count = await jobs(page).count();
  for (let i = 0; i < count; i++) {
    const pose = jobs(page).nth(i).locator('img[data-job-figure]');
    await expect(pose).toHaveCount(1);
    await expect(pose).toBeVisible();
    await expect(pose).toHaveAttribute('alt', '');
    expect(await pose.evaluate((img) => /** @type {HTMLImageElement} */ (img).naturalWidth)).toBeGreaterThan(0);
  }
}

test('scrolling reveals jobs progressively, ending on the current job', async ({ page, baseURL }) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));
  const origin = new URL(/** @type {string} */ (baseURL)).origin;
  const external = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('data:') && new URL(url).origin !== origin) external.push(url);
  });

  await page.goto('/career.html');

  // There is no drawn line any more.
  await expect(page.getByTestId('timeline-line')).toHaveCount(0);

  const count = await jobs(page).count();

  // At the top only the first job is shown; the rest wait for the figure.
  await expect.poll(() => revealedCount(page)).toBe(1);
  expect((await jobOpacities(page)).at(-1)).toBeLessThan(1);

  // Hidden jobs are still semantic HTML in the accessibility tree.
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(count);
  await expect(page.getByRole('heading', { name: 'Senior Placeholder' })).toBeAttached();

  // Scrolling partway (past the walk-in and the first hop) reveals more, but not all.
  await scrollToFraction(page, 0.7);
  await expect.poll(() => revealedCount(page)).toBeGreaterThanOrEqual(2);
  const midRevealed = await revealedCount(page);

  // Scrolling to the end reveals every job, last = current.
  await scrollToFraction(page, 1);
  await expect.poll(() => revealedCount(page)).toBe(count);
  expect(count).toBeGreaterThan(midRevealed);
  await expect(jobs(page).last()).toHaveAttribute('aria-current', 'true');

  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test.describe('with prefers-reduced-motion: reduce', () => {
  test('every job is shown immediately and scrolling animates nothing', async ({
    page,
    baseURL,
  }) => {
    const errors = trackPageErrors(page, /** @type {string} */ (baseURL));
    await page.emulateMedia({ reducedMotion: 'reduce' });

    await page.goto('/career.html');
    await expectStaticTimeline(page);

    await scrollToFraction(page, 1);
    await expectStaticTimeline(page);
    await expectStaticFigures(page);
    await expect(jobs(page).last()).toContainText('Current');

    expect(errors).toEqual([]);
  });
});

// --- Stick figure (progressive enhancement) --------------------------------

/** Pose, box and the box of every logo, in page coordinates. */
async function figureState(page) {
  return page.evaluate(() => {
    const fig = document.querySelector('[data-testid="career-figure"]');
    if (!fig) return null;
    const r = fig.getBoundingClientRect();
    const logos = [...document.querySelectorAll('img[data-job-logo]')].map((l) => {
      const b = l.getBoundingClientRect();
      return { cx: b.left + b.width / 2 + scrollX, top: b.top + scrollY };
    });
    return {
      pose: fig.getAttribute('data-pose'),
      src: fig.getAttribute('src'),
      flip: new DOMMatrix(getComputedStyle(fig).transform).a < 0, // mirrored to face left
      cx: r.left + r.width / 2 + scrollX,
      feet: r.top + r.height * 0.97 + scrollY, // feet sit at ~97% of the frame
      top: r.top, // viewport coordinates
      bottom: r.bottom,
      vh: window.innerHeight,
      logos,
    };
  });
}

/** Scroll through the page in small steps, recording the figure each time. */
async function sweep(page, steps = 120) {
  const states = [];
  for (let i = 0; i <= steps; i++) {
    await scrollToFraction(page, i / steps);
    await page.waitForTimeout(30);
    states.push(await figureState(page));
  }
  return states;
}

test('stick figure walks in, presents, then falls onto each next logo and presents again', async ({
  page,
  baseURL,
}) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));
  await page.goto('/career.html');
  await expect(figure(page)).toHaveCount(1);
  await expect(figure(page)).toHaveAttribute('aria-hidden', 'true');
  await expect(figure(page)).toHaveAttribute('alt', '');
  // The per-job static figures are replaced by the one animated figure.
  await expect(page.locator('img[data-job-figure]:visible')).toHaveCount(0);

  const states = await sweep(page);
  const poses = states.map((s) => s.pose);

  // Poses appear in story order: walk, arrive, show, then (fall, land, show) once per later job.
  const runs = poses.filter((p, i) => p !== poses[i - 1]);
  const count = await jobs(page).count();
  const expected = ['walk', 'arrive', 'show'];
  for (let i = 1; i < count; i++) expected.push('fall', 'land', 'show');
  expect(runs).toEqual(expected);

  // Starts walking at the top, to the right of the first logo; ends presenting on the last.
  expect(states[0].pose).toBe('walk');
  expect(states[0].cx).toBeGreaterThan(states[0].logos[0].cx + 40);
  const end = states.at(-1);
  expect(end.pose).toBe('show');
  const lastLogo = end.logos.at(-1);
  expect(Math.abs(end.cx - lastLogo.cx)).toBeLessThan(4);
  expect(Math.abs(end.feet - lastLogo.top)).toBeLessThan(6); // feet on the logo's top edge

  // It never moves up the page, and only moves left while it is walking in.
  for (let i = 1; i < states.length; i++) {
    expect(states[i].feet).toBeGreaterThanOrEqual(states[i - 1].feet - 1);
    if (states[i].pose === 'walk' || states[i].pose === 'arrive') {
      expect(states[i].cx).toBeLessThanOrEqual(states[i - 1].cx + 1);
    }
  }
  // Presenting on a logo: standing on top of it, centred on it, facing its text
  // (mirrored on the right-hand logos, whose text is to their left). If that logo has
  // scrolled up under the header, the figure hangs just below the header instead.
  states
    .filter((s) => s.pose === 'show' || s.pose === 'land')
    .forEach((s) => {
      const i = s.logos.reduce((a, b, j) => (Math.abs(b.top - s.feet) < Math.abs(s.logos[a].top - s.feet) ? j : a), 0);
      const hanging = s.feet - s.logos[i].top >= 6 && s.top <= 100; // pinned under the header
      if (!hanging) expect(Math.abs(s.feet - s.logos[i].top), `${s.pose} feet`).toBeLessThan(6);
      expect(Math.abs(s.cx - s.logos[i].cx), `${s.pose} cx`).toBeLessThan(4);
      expect(s.flip, `${s.pose} on logo ${i} flipped`).toBe(i % 2 === 1);
    });
  // Hopping: the figure travels from one logo's centre to the next, between them,
  // mirrored when it goes leftwards.
  states
    .filter((s) => s.pose === 'fall')
    .forEach((s) => {
      const xs = s.logos.map((l) => l.cx);
      // The logo it left: the last one whose top is at or above its feet.
      const from = Math.min(s.logos.findLastIndex((l) => l.top <= s.feet + 2), xs.length - 2);
      const a = xs[from];
      const b = xs[from + 1];
      expect(s.cx, 'fall cx between logos').toBeGreaterThanOrEqual(Math.min(a, b) - 4);
      expect(s.cx, 'fall cx between logos').toBeLessThanOrEqual(Math.max(a, b) + 4);
      expect(s.flip, 'fall faces its direction').toBe(b < a);
    });

  // The figure never leaves the screen: no blank page between jobs.
  states.forEach((s) => {
    expect(s.top, `${s.pose} top`).toBeGreaterThanOrEqual(0);
    expect(s.bottom, `${s.pose} bottom`).toBeLessThanOrEqual(s.vh);
  });

  // Every frame it used loaded fine (trackPageErrors flags any 404).
  expect(new Set(states.map((s) => s.src)).size).toBeGreaterThan(8);
  expect(errors).toEqual([]);
});

/** Every logo is lower than the one before and alternates sides: a zigzag staircase. */
function expectZigzagStaircase(logos, minDx) {
  expect(logos.length).toBeGreaterThanOrEqual(3);
  for (let i = 1; i < logos.length; i++) {
    expect(logos[i].top, `logo ${i} lower than ${i - 1}`).toBeGreaterThan(logos[i - 1].top + 40);
    const dx = logos[i].cx - logos[i - 1].cx;
    expect(Math.abs(dx), `logo ${i} offset sideways`).toBeGreaterThan(minDx);
    expect(Math.sign(dx), `logo ${i} side`).toBe(i % 2 === 1 ? 1 : -1);
  }
}

test('logos form a zigzag staircase going down', async ({ page }) => {
  await page.goto('/career.html');
  expectZigzagStaircase((await figureState(page)).logos, 150);
});

test('stick figure turns white in dark mode so it stays visible', async ({ page }) => {
  await page.goto('/career.html');
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const filter = await figure(page).evaluate((el) => getComputedStyle(el).filter);
  expect(filter).toContain('invert');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the figure never causes sideways scroll and still lands on the last logo', async ({ page }) => {
    await page.goto('/career.html');
    const states = await sweep(page, 60);
    for (const s of states) {
      expect(s).not.toBeNull();
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
    ).toBe(true);
    const end = states.at(-1);
    expect(end.pose).toBe('show');
    expect(Math.abs(end.feet - end.logos.at(-1).top)).toBeLessThan(6);
    expectZigzagStaircase(end.logos, 60);
  });
});
