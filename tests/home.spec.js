// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

test('home loads with no errors and shows name, intro and bio', async ({ page, baseURL }) => {
  const errors = trackPageErrors(page, /** @type {string} */ (baseURL));

  await page.goto('/');

  await expect(page.getByTestId('name')).toContainText('Chaz');
  await expect(page.getByTestId('intro')).not.toBeEmpty();
  await expect(page.getByTestId('bio')).not.toBeEmpty();

  expect(errors).toEqual([]);
});
