// @ts-check
const { test, expect } = require('@playwright/test');

test('home loads with no console errors and shows name, intro and bio', async ({ page }) => {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');

  await expect(page.getByTestId('name')).toContainText('Chaz');
  await expect(page.getByTestId('intro')).not.toBeEmpty();
  await expect(page.getByTestId('bio')).not.toBeEmpty();

  expect(errors).toEqual([]);
});
