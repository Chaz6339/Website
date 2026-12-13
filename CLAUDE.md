# CLAUDE.md (project)

Personal portfolio website. Static site, hosted free on Vercel. Layers on top of the
global `~/.claude/CLAUDE.md`.

## Permanent rules

- **Dev server must be running during every working session.** Start it at the beginning
  of a session (if not already up) so the user can watch the site live beside the
  conversation. Report the localhost URL as soon as it is up. Run it in the background.
  - Command: `python3 -m http.server 3000 --bind 127.0.0.1` from the project root (localhost only:
    the folder holds `.git` and private reports)
  - URL: http://localhost:3000
- **The user is the designer.** Do not make visual design decisions (palette, typography,
  layout, motion) unprompted. Implement what the user specifies; ask when a design
  choice is open. Placeholder styling stays deliberately minimal until told otherwise.
- Design guidance: the `frontend-design` skill (anthropics/skills). Use it as a
  reference/checklist; the user's stated direction always wins over its defaults.

## Stack

- Plain HTML/CSS/JS. No build step, no runtime dependencies. Vercel serves it with no build; `vercel.json` only
  sets security headers. Scripts, fonts, images and media must come from this site (inline
  `<script>` and `on*=` attributes are blocked). `tests/serve.py` sends the same headers.
- Pages: `index.html` (Home), `about.html`, `career.html`, `contact.html`. Link between them with
  relative `*.html` hrefs so links work under the local `http.server` and on Vercel.
  Each page's own content lives in its `<main>`.
- Shared chrome: `chrome.js` (loaded with `defer` on every page) is the single source
  of truth for the header, nav and footer. It injects them into `<body>` and marks the
  current page's link with `aria-current="page"`. Home is the exception: no header; chrome.js injects the other
  pages as floating `.bubble` links in a `nav.bubbles` (Home isn't listed), styled in `style.css`. Each page also carries a `<noscript>`
  copy of the nav links as the no-JS fallback. Adding a page means: create the HTML
  file (copy a stub page's `<head>` and `<noscript>` nav), add it to `NAV_LINKS` in
  `chrome.js`, and add its link to every page's `<noscript>` nav, and add it to `PAGES` in
  `tests/nav.spec.js` (and `PATHS` in `tests/theme.spec.js`).
- Career page: an Education row (`[data-testid=education]`, Bucknell, with its own doodle) sits above the timeline and is not part of the figure's story. Below it, each job `li` has a `.job-mark` (round logo `img[data-job-logo]` from `career-logos/` plus a
  static standing figure `img[data-job-figure]`) beside its text. Jobs run oldest to newest by start date. A later role at the same company is its own `li[data-continues]` (no figure): a line joins it to the role above, and the enhanced figure slides down it (`slide` stage, reuses `fall-01`). `career.js` (deferred, after
  `vendor/gsap/gsap.min.js` + `ScrollTrigger.min.js`) runs only when JS is on and
  `prefers-reduced-motion` is not `reduce`; otherwise the static list shows unchanged. Enhanced: one stick
  figure (`[data-testid=career-figure]`, `data-pose`) is an SVG frame sequence from `career-frames/`, an original character drawn by `tools/make-figure.py` (edit the rig and rerun; never hand-edit frames): bean head, blonde wave quiff, black noodle limbs and sneakers, white halo so it needs no dark-mode filter.
  scrubbed by the whole page's scroll: walk in from the right, arrive, show, then fall/land/show per
  later job. Enhanced layout is a zigzag staircase: each logo `--step` (style.css) lower than the last, companies alternating sides (`.is-right`, set by `career.js`; text on the inner side), a continued role directly below. The story is laid out in scroll pixels by `layoutStory` (`WEIGHTS` split each
  stretch between logos): show-job-i starts when logo i has scrolled to an `anchor` y, so the figure always stands
  on logos in view; falls are mirrored when hopping left. `squeeze` compresses the later hops into the
  page's own scroll so the footer sits close under the last job (bottom padding only if hops would drop below `MIN_PACE`). No drawn line between companies;
  each job is pencilled in faintly (`PENCIL` opacity) and inks in (`.is-reached`) as the figure starts landing. Each `li` also has an inline hand-drawn background doodle (`svg[data-job-doodle]`, every `<path>` needs `pathLength="1"` so it can draw itself on reveal; `.accent` = coral), shown from 60rem up in the margin across from the job; static and already drawn without JS.
  Logos are built by `tools/prep-career-assets.swift` from `../Career/Frames` (outside the repo; never
  move/delete). Logo sources and names are listed in the tool (`aid.png` is an unused leftover).
- About page: `about.js` (deferred, after the vendored GSAP + ScrollTrigger) turns the scene's
  `<video class="scene-video">` into a fixed `z-index:-1` background scrubbed by scroll, Apple
  style: `video.currentTime` eases toward scroll progress x duration (never played; scroll up =
  rewind). The video is fetched whole into a blob (instantly seekable, and a plain static
  server may not answer Range requests); `preload="none"` in markup so no-JS visitors never pay
  for it, JS sets `preload=auto`. A `FOCUS` table in `about.js` moves `object-position` with
  video time so portrait phones follow the subject (angler etc.); edit it if the video changes.
  Text sits on heavy translucent `.chapter` cards, all left-aligned (the angler and the desk
  person are on the right). Card timing is spacing, not script: `--lead` (before the first card;
  garage has no text), `--gap` and `--tail` (inline on each `<section>` in `about.html`) set when
  each card centres over its scene; `tests/about.spec.js` `SCENES` holds the video-second windows.
  The `<h1>` is visually hidden when immersive, kept for screen readers. No JS, reduced motion, or a failed/undecodable
  video = `.is-immersive` is never set (or removed) and the 5 `.scene-still` images are a plain
  gallery below the text.
  - Video: `about-video/journey.mp4`, 1920x1080, 24fps, ~22s, ~11MB (rebuilt Dec 11 from 3 new 1080p clips; build with `W=1920 H=1080`), no audio, H.264 with a
    keyframe every 6 frames and no B-frames (cheap scrubbing). Built from 3 AI clips in
    `../Video clips/` (outside the repo; never move/delete) joined with a 0.5s dissolve at each
    joint, using `tools/join-clips.swift` (Swift/AVFoundation; usage in its header; no ffmpeg installed). Stills in
    `about-images/still-N-*.jpg` were cut from it. Keep `FOCUS` and chapter count in step when
    the video is replaced. About copy: 3 cards (cars, outdoors/fly fishing, innovator), written as short stories rather than labels.
- The stick figure is the site's running motif (it stands for the user). `tools/make-figure.py` also draws `figure-art/*.svg`, self-animating SVGs that rest under reduced motion: `fishing` and `meeting` around the Contact postcard, `peek` popping up in Home's bottom right corner.
- Contact page: a CSS-only postcard (`[data-testid=postcard]`); the LinkedIn link stretches over the whole card. The stamp is a placeholder until the user supplies a photo.
- Home page enhancement: `particles-bg.js` (a quiet scatter of little fish, coding symbols and lightbulbs drifting on a flow field on their own,
  no pointer interaction; fixed canvas, own code, no library) and `home.js` (types the "I'm also… <role>" line).
  Both are deferred, run only when JS is on and `prefers-reduced-motion` is not
  `reduce`; otherwise the markup's static final role ("a Developer!") shows. Style,
  header, nav hover underline and wave emoji live in `style.css`. `chrome.js` also
  hides the fixed header on scroll down (not under reduced motion). Colours there come from
  the user's old reference site (`../Reference site/`), the style benchmark.
- Dark mode: `theme.js` (loaded in `<head>` WITHOUT `defer`, on every page, so the saved
  theme lands on `<html data-theme="dark">` before first paint; stored in
  `localStorage['theme']`). The switch (`button[role=switch]`, `data-testid=theme-toggle`)
  is footer markup from `chrome.js`; `theme.js` wires it. Palette overrides live under
  `html[data-theme='dark']` in `style.css`. Career/Contact get plain dark mode. Home
  alone also gets the `.flashlight` overlay (added by `theme.js` when `.hero` exists;
  fixed on the viewport centre, ignores the pointer, `pointer-events:none`, z 999; footer
  is z 1000 so the switch is never dimmed). No JS = light site, no switch.
- Home hero fades in piece by piece (opacity/blur only, so layout never shifts); off under
  reduced motion. The name and header rule are solid `--blue`: the user dislikes gradients
  as looking machine-made.
- The site font is Outfit Light (300), vendored as a woff2 under `vendor/outfit/` (OFL).
  The typed role stays Courier New on purpose (typewriter look).
- Third-party JS and fonts are vendored, pinned and unmodified under `vendor/<lib>/` with a
  `LICENSE.md` (version, npm integrity, license notice). No CDN and no runtime npm
  dependency.
- Every page links `figure-art/icon.png` (his head; rasterised from `icon.svg`) and is
  titled with just its nav name. `404.html` (served by Vercel for any missing path, hence
  its `<base href="/">`) is not in the nav. The footer's year is computed.
- Dev-only tooling (not deployed): `package.json` with `@playwright/test` as a
  devDependency, `playwright.config.js`, and E2E specs in `tests/`. `.vercelignore`
  keeps these (and `node_modules/`) out of the Vercel deployment.

## Checks

- **Done-check:** `npm test` — serves the site with `python3 tests/serve.py <port>
  127.0.0.1` (stdlib `http.server` with a larger listen backlog, so parallel workers
  don't get connections reset) and runs the Playwright E2E suite in Chromium, WebKit
  and Firefox. Must be green.
  - Page tests use `trackPageErrors()` from `tests/helpers.js`: it fails on console
    errors, uncaught exceptions, and any same-origin request that fails or returns
    status >= 400 (Firefox doesn't log 404 subresources as console errors).
  - Test port: derived deterministically from the checkout's directory (range
    20000–29999), so main and each `.worktrees/issue-N` get their own port and can run
    `npm test` concurrently. Override with `PW_PORT=<port> npm test`.
  - An existing server is never reused: if the port is already in use, `npm test` fails
    loudly ("already used") rather than testing another checkout's files. Stop the
    other server or set `PW_PORT`.
  - `forbidOnly` is always on: a stray `test.only` fails the run, with or without `CI`.
- First-time setup: `npm ci && npx playwright install chromium webkit firefox`.
- No linter or type-checker yet.
