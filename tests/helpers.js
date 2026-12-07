// @ts-check

/**
 * Collect everything that should fail a page test: console errors, uncaught
 * exceptions, and same-origin requests that failed or returned >= 400.
 * Firefox doesn't report 404 subresources as console errors, so network
 * failures are tracked directly. Call before page.goto().
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} baseURL
 * @returns {string[]} live list of error descriptions (empty = clean)
 */
function trackPageErrors(page, baseURL) {
  const origin = new URL(baseURL).origin;
  const sameOrigin = (url) => {
    try {
      return new URL(url).origin === origin;
    } catch {
      return false;
    }
  };
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('response', (res) => {
    if (sameOrigin(res.url()) && res.status() >= 400) {
      errors.push(`HTTP ${res.status()}: ${res.url()}`);
    }
  });
  page.on('requestfailed', (req) => {
    if (sameOrigin(req.url())) {
      errors.push(`request failed: ${req.url()} (${req.failure()?.errorText})`);
    }
  });
  return errors;
}

module.exports = { trackPageErrors };
