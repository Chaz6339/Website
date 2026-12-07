// @ts-check
const { createHash } = require('node:crypto');
const { defineConfig, devices } = require('@playwright/test');

// Each checkout (main, every .worktrees/issue-N) gets its own test port so
// concurrent `npm test` runs never share a server. The default is derived
// deterministically from this directory, so Playwright's main and worker
// processes agree on it; PW_PORT overrides it. The range 20000-29999 stays
// clear of the dev server (3000) and Vite's preview default (4173).
function resolvePort() {
  if (process.env.PW_PORT) {
    const port = Number(process.env.PW_PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`PW_PORT must be an integer 1-65535, got "${process.env.PW_PORT}"`);
    }
    return port;
  }
  const digest = createHash('sha256').update(__dirname).digest();
  return 20000 + (digest.readUInt32BE(0) % 10000);
}

const HOST = '127.0.0.1';
const PORT = resolvePort();
const BASE_URL = `http://${HOST}:${PORT}`;

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: true,
  // A stray test.only must never let the done-check pass on a subset.
  forbidOnly: true,
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
  // Serve the site exactly as it ships: plain static files, no build step.
  // tests/serve.py is `python3 -m http.server` with a larger listen backlog,
  // so parallel workers don't get connections reset.
  webServer: {
    command: `python3 tests/serve.py ${PORT} ${HOST}`,
    url: BASE_URL,
    // Never test against a server this run didn't start: an occupied port
    // fails loudly instead of silently serving some other checkout's files.
    reuseExistingServer: false,
  },
});
