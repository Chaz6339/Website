// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

const LINKEDIN_URL = 'https://www.linkedin.com/in/charlie-zukauskas/';

// Attributes only: the test never navigates to linkedin.com (external).
test('contact page offers a labeled LinkedIn link', async ({ page, baseURL }) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));

  await page.goto('/contact.html');

  const main = page.getByRole('main');
  const link = main.getByRole('link', { name: 'LinkedIn' });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveText('LinkedIn');
  await expect(link).toHaveAttribute('href', LINKEDIN_URL);

  // A link that opens a new tab must not hand the opener to linkedin.com.
  if ((await link.getAttribute('target')) === '_blank') {
    const rel = ((await link.getAttribute('rel')) ?? '').split(/\s+/);
    expect(rel).toEqual(expect.arrayContaining(['noopener', 'noreferrer']));
  }

  // One way to reach Chaz: no form, email or other socials.
  await expect(main.getByRole('link')).toHaveCount(1);
  await expect(main.locator('form')).toHaveCount(0);

  expect(errors).toEqual([]);
});
