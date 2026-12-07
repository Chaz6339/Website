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
  });
});
