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
  });
});

// --- Scroll-drawn path (progressive enhancement) ---------------------------

const line = (page) => page.getByTestId('timeline-line');
const linePath = (page) => line(page).locator('path');

/** Current stroke-dashoffset of the drawn line, in px. */
async function dashOffset(page) {
  return linePath(page).evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset));
}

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

/** The static timeline: every job fully shown, no drawn line. */
async function expectStaticTimeline(page) {
  await expect(line(page)).toHaveCount(0);
  const opacities = await jobOpacities(page);
  expect(opacities.length).toBeGreaterThanOrEqual(3);
  expect(opacities.every((o) => o === 1), opacities.join(', ')).toBe(true);
}

test('scrolling draws the path and reveals jobs progressively, ending on the current job', async ({
  page,
  baseURL,
}) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));
  const origin = new URL(/** @type {string} */ (baseURL)).origin;
  const external = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('data:') && new URL(url).origin !== origin) external.push(url);
  });

  await page.goto('/career.html');

  // The line is decorative: hidden from assistive tech, and not inside the <ol>.
  await expect(line(page)).toHaveAttribute('aria-hidden', 'true');
  await expect(timeline(page).locator('svg')).toHaveCount(0);

  const count = await jobs(page).count();
  const start = await dashOffset(page);
  expect(start).toBeGreaterThan(0);

  // At the top only the first job is shown; the rest wait for the line.
  await expect.poll(() => revealedCount(page)).toBe(1);
  expect((await jobOpacities(page)).at(-1)).toBeLessThan(1);

  // Hidden jobs are still semantic HTML in the accessibility tree.
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(count);
  await expect(page.getByRole('heading', { name: 'Senior Placeholder' })).toBeAttached();

  // Scrolling partway draws more of the line.
  await scrollToFraction(page, 0.5);
  await expect.poll(() => dashOffset(page)).toBeLessThan(start);
  const mid = await dashOffset(page);
  const midRevealed = await revealedCount(page);
  expect(midRevealed).toBeGreaterThanOrEqual(1);

  // Scrolling to the end draws it fully and reveals every job, last = current.
  await scrollToFraction(page, 1);
  await expect.poll(() => dashOffset(page)).toBeLessThan(Math.min(mid, 1));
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
    await expect(jobs(page).last()).toContainText('Current');

    expect(errors).toEqual([]);
  });
});
