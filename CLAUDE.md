# CLAUDE.md (project)

Personal portfolio website. Static site, hosted free on Vercel. Layers on top of the
global `~/.claude/CLAUDE.md`.

## Permanent rules

- **Dev server must be running during every working session.** Start it at the beginning
  of a session (if not already up) so the user can watch the site live beside the
  conversation. Report the localhost URL as soon as it is up. Run it in the background.
  - Command: `python3 -m http.server 3000` from the project root
  - URL: http://localhost:3000
- **The user is the designer.** Do not make visual design decisions (palette, typography,
  layout, motion) unprompted. Implement what the user specifies; ask when a design
  choice is open. Placeholder styling stays deliberately minimal until told otherwise.
- Design guidance: the `frontend-design` skill (anthropics/skills). Use it as a
  reference/checklist; the user's stated direction always wins over its defaults.

## Stack

- Plain HTML/CSS/JS. No build step, no runtime dependencies. Vercel serves it zero-config.
- Entry point: `index.html`.
- Dev-only tooling (not deployed): `package.json` with `@playwright/test` as a
  devDependency, `playwright.config.js`, and E2E specs in `tests/`. `.vercelignore`
  keeps these (and `node_modules/`) out of the Vercel deployment.

## Checks

- **Done-check:** `npm test` — serves the site with
  `python3 -m http.server <port> --bind 127.0.0.1` and runs the Playwright E2E suite in
  Chromium, WebKit and Firefox. Must be green.
  - Test port: derived deterministically from the checkout's directory (range
    20000–29999), so main and each `.worktrees/issue-N` get their own port and can run
    `npm test` concurrently. Override with `PW_PORT=<port> npm test`.
  - An existing server is never reused: if the port is already in use, `npm test` fails
    loudly ("already used") rather than testing another checkout's files. Stop the
    other server or set `PW_PORT`.
  - `forbidOnly` is always on: a stray `test.only` fails the run, with or without `CI`.
- First-time setup: `npm install && npx playwright install chromium webkit firefox`.
- No linter or type-checker yet.
