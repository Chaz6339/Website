// @ts-check
const { test, expect } = require('@playwright/test');
const { trackPageErrors } = require('./helpers');

const timeline = (page) => page.getByTestId('career-timeline');
const jobs = (page) => timeline(page).locator(':scope > li');

// Oldest to newest by start date. `continues` = a later role at the same company.
const JOBS = [
  { company: 'Yendis Entertainment LLC - Krunker.io', title: 'Game Designer', from: '2020-04', to: '2024-04', logo: 'yendis' },
  { company: 'YMCA', title: 'Fitness Concierge', from: '2023-06', logo: 'ymca' },
  { company: 'LAN and PC Services', title: 'IT Intern', from: '2025-05', to: '2026-01', logo: 'lps' },
  { company: 'Open Discourse Coalition', title: 'Student Fellow', from: '2025-10', logo: 'odc' },
  { company: 'iconectiv', title: 'Summer DevOps Engineering Intern', from: '2026-05', to: '2026-08', logo: 'i-mark' },
  { company: 'iconectiv', title: 'Fall DevOps Engineering Intern', from: '2026-09', logo: 'i-mark', continues: true },
];
// Which side each logo is on in the staircase: it swaps at every change of company.
const RIGHT = JOBS.reduce((sides, job, i) => [...sides, i > 0 && (job.continues ? sides[i - 1] : !sides[i - 1])], []);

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

test('lists each role with its company, dates and logo', async ({ page }) => {
  await page.goto('/career.html');
  await expect(jobs(page)).toHaveCount(JOBS.length);
  for (const [i, job] of JOBS.entries()) {
    const li = jobs(page).nth(i);
    await expect(li.locator('[data-job-company]')).toHaveText(job.company);
    await expect(li.locator('[data-job-title]')).toHaveText(job.title);
    const dates = await li.locator('time[datetime]').evaluateAll((els) => els.map((el) => el.getAttribute('datetime')));
    expect(dates, job.title).toEqual(job.to ? [job.from, job.to] : [job.from]);
    // Ongoing roles say so in text; finished ones don't.
    if (job.to) await expect(li).not.toContainText('Present');
    else await expect(li).toContainText('Present');
    await expect(li.locator('img[data-job-logo]')).toHaveAttribute('src', `career-logos/${job.logo}.png`);
  }
});

/** Length of the line joining the two roles, and the gap between their logos it should fill. */
async function connector(page) {
  return jobs(page).evaluateAll((items) => {
    const i = items.findIndex((li) => li.hasAttribute('data-continues'));
    const part = (li, pseudo) => {
      const style = getComputedStyle(li.querySelector('.job-mark'), pseudo);
      return style.content === 'none' ? 0 : parseFloat(style.height);
    };
    const logo = (li) => li.querySelector('[data-job-logo]').getBoundingClientRect();
    return {
      line: part(items[i - 1], '::after') + part(items[i], '::before'),
      gap: logo(items[i]).top - logo(items[i - 1]).bottom,
      stray: items.filter((li, j) => j !== i && part(li, '::before') > 0).length,
    };
  });
}

async function expectConnector(page) {
  const { line, gap, stray } = await connector(page);
  expect(gap).toBeGreaterThan(20);
  expect(Math.abs(line - gap)).toBeLessThan(4);
  expect(stray).toBe(0);
}

test('a line joins the two roles at the same company', async ({ page }) => {
  await page.goto('/career.html');
  await expectConnector(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectConnector(page);
});

test('the first job starts high on the page', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/career.html');
  const logo = await jobs(page).first().locator('[data-job-logo]').boundingBox();
  expect(logo.y).toBeLessThan(500);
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
  expect(new Set(srcs).size).toBe(JOBS.filter((j) => !j.continues).length);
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
    await expect(jobs(page).last()).toContainText('Present');
    await expectStaticTimeline(page);
    await expectStaticFigures(page);
    await expectConnector(page);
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

/** Static fallback: a decorative standing figure per company, no animated figure. */
async function expectStaticFigures(page) {
  await expect(figure(page)).toHaveCount(0);
  for (const [i, job] of JOBS.entries()) {
    const pose = jobs(page).nth(i).locator('img[data-job-figure]');
    // A later role at the same company has the joining line instead of a figure.
    await expect(pose).toHaveCount(job.continues ? 0 : 1);
    if (job.continues) continue;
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
  await expect(timeline(page).getByRole('heading', { level: 2 })).toHaveCount(count);
  await expect(page.getByRole('heading', { name: 'Fall DevOps Engineering Intern' })).toBeAttached();

  // Scrolling partway (past the walk-in and the first hop) reveals more, but not all.
  await scrollToFraction(page, 0.7);
  await expect.poll(() => revealedCount(page)).toBeGreaterThanOrEqual(2);
  const midRevealed = await revealedCount(page);

  // Scrolling to the end reveals every job, last = current.
  await scrollToFraction(page, 1);
  await expect.poll(() => revealedCount(page)).toBe(count);
  expect(count).toBeGreaterThan(midRevealed);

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
    await expect(jobs(page).last()).toContainText('Present');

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

test('stick figure walks in, then hops between companies and slides between roles', async ({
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

  // Story order: walk, arrive, show, then per later job either hop (fall, land) or,
  // for a new role at the same company, slide; then show.
  const runs = poses.filter((p, i) => p !== poses[i - 1]);
  const expected = ['walk', 'arrive', 'show'];
  for (const job of JOBS.slice(1)) expected.push(...(job.continues ? ['slide'] : ['fall', 'land']), 'show');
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
      expect(s.flip, `${s.pose} on logo ${i} flipped`).toBe(RIGHT[i]);
    });
  // Hopping: the figure travels from one logo's centre to the next, between them,
  // mirrored when it goes leftwards.
  // Samples exactly on a logo (take-off or touch-down) are left out: there the hop it
  // belongs to can't be told from position alone.
  states
    .filter((s) => s.pose === 'fall')
    .filter((s) => !s.logos.some((l) => Math.abs(l.top - s.feet) <= 2 && Math.abs(l.cx - s.cx) <= 4))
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

  // Sliding: straight down the line from the earlier role's logo to the later one's.
  const slides = states.filter((s) => s.pose === 'slide');
  expect(slides.length).toBeGreaterThan(3);
  const later = JOBS.findIndex((j) => j.continues);
  slides.forEach((s) => {
    expect(Math.abs(s.cx - s.logos[later].cx), 'slide cx').toBeLessThan(4);
    expect(s.feet).toBeGreaterThanOrEqual(s.logos[later - 1].top - 6);
    expect(s.feet).toBeLessThanOrEqual(s.logos[later].top + 6);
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

/** Each logo is lower than the last: companies alternate sides, later roles sit directly below. */
function expectZigzagStaircase(logos, minDx) {
  expect(logos.length).toBe(JOBS.length);
  for (let i = 1; i < logos.length; i++) {
    expect(logos[i].top, `logo ${i} lower than ${i - 1}`).toBeGreaterThan(logos[i - 1].top + 40);
    const dx = logos[i].cx - logos[i - 1].cx;
    if (JOBS[i].continues) {
      expect(Math.abs(dx), `logo ${i} under ${i - 1}`).toBeLessThan(2);
      continue;
    }
    expect(Math.abs(dx), `logo ${i} offset sideways`).toBeGreaterThan(minDx);
    expect(Math.sign(dx), `logo ${i} side`).toBe(RIGHT[i] ? 1 : -1);
  }
}

test('logos form a zigzag staircase going down', async ({ page }) => {
  await page.goto('/career.html');
  expectZigzagStaircase((await figureState(page)).logos, 150);
});

test('stick figure stays black in dark mode, outlined in white so it shows', async ({ page }) => {
  await page.goto('/career.html');
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await expect(figure(page)).toHaveCSS('filter', 'none');
});

test('every figure frame is our own drawing: black ink, blonde hair, white halo', async ({ request }) => {
  const poses = { walk: 8, arrive: 4, show: 5, fall: 5, land: 5 };
  const drawings = new Set();
  for (const [pose, count] of Object.entries(poses)) {
    for (let i = 0; i < count; i++) {
      const n = String(i + (pose === 'show' ? 2 : 1)).padStart(2, '0');
      const res = await request.get(`/career-frames/${pose}-${n}.svg`);
      expect(res.ok(), `${pose}-${n}`).toBe(true);
      const svg = await res.text();
      expect(svg).toContain('class="halo"');
      expect(svg).toContain('class="hair"');
      expect(svg).toContain('#ffd54a');
      drawings.add(svg);
    }
    expect((await request.get(`/career-frames/${pose}-01.png`)).status(), 'old art gone').toBe(404);
  }
  expect(drawings.size).toBeGreaterThan(20);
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

// --- Background doodles, pencil preview, tighter staircase ------------------

const doodle = (li) => li.locator('svg[data-job-doodle]');

/** Whether each job's doodle has been inked (its first stroke fully drawn). */
async function inked(page) {
  return jobs(page).evaluateAll((items) =>
    items.map((li) => parseFloat(getComputedStyle(li.querySelector('[data-job-doodle] path')).strokeDashoffset) < 0.01)
  );
}

/** Doodles that sit on top of their own job's text or logo, or leave the page sideways. */
async function misplacedDoodles(page) {
  return jobs(page).evaluateAll((items) =>
    items.flatMap((li, i) => {
      const d = li.querySelector('[data-job-doodle]').getBoundingClientRect();
      const hits = ['h2', 'article p', '[data-job-logo]'].some((sel) =>
        [...li.querySelectorAll(sel)].some((el) => {
          const range = document.createRange();
          range.selectNodeContents(el); // the text itself, not the full-width block
          const b = el.matches('img') ? el.getBoundingClientRect() : range.getBoundingClientRect();
          return d.left < b.right && b.left < d.right && d.top < b.bottom && b.top < d.bottom;
        })
      );
      return hits || d.left < 0 || d.right > document.documentElement.clientWidth ? [i] : [];
    })
  );
}

test('every job has its own decorative doodle, clear of its text', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto('/career.html');
  const drawings = [];
  for (let i = 0; i < JOBS.length; i++) {
    const art = doodle(jobs(page).nth(i));
    await expect(art).toHaveCount(1);
    await expect(art).toBeVisible();
    await expect(art).toHaveAttribute('aria-hidden', 'true');
    drawings.push(await art.innerHTML());
  }
  expect(new Set(drawings).size).toBe(JOBS.length);
  for (const width of [1440, 1100, 960]) {
    await page.setViewportSize({ width, height: 850 });
    await expect.poll(() => misplacedDoodles(page), `at ${width}px`).toEqual([]);
  }
});

test('doodles are left out on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/career.html');
  await expect(doodle(jobs(page).first())).toBeHidden();
});

test('upcoming jobs are pencilled in faintly, and ink in as the figure reaches them', async ({ page }) => {
  await page.goto('/career.html');
  await expect.poll(() => inked(page)).toEqual(JOBS.map((_, i) => i === 0));
  await expect
    .poll(async () => (await jobOpacities(page)).slice(1).every((o) => o > 0.05 && o < 0.3))
    .toBe(true);
  // An undrawn doodle shows nothing at all (round line caps would leave stray dots).
  await expect(doodle(jobs(page).last())).toHaveCSS('opacity', '0');
  await scrollToFraction(page, 1);
  await expect.poll(() => inked(page)).toEqual(JOBS.map(() => true));
});

test('the static list is centred under the title', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto('/career.html');
  const title = await page.getByTestId('career-title').boundingBox();
  const list = await timeline(page).boundingBox();
  expect(Math.abs(title.x - list.x)).toBeLessThan(2);
  expect(await misplacedDoodles(page)).toEqual([]);
});

test('the next job down is close enough to share the screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto('/career.html');
  const { logos } = await figureState(page);
  for (let i = 1; i < logos.length; i++) {
    expect(logos[i].top - logos[i - 1].top, `step to logo ${i}`).toBeLessThan(250);
  }
});

test.describe('with JavaScript disabled, on a wide screen', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 1440, height: 850 } });

  test('the doodles are already inked', async ({ page }) => {
    await page.goto('/career.html');
    await expect(doodle(jobs(page).last())).toBeVisible();
    expect(await inked(page)).toEqual(JOBS.map(() => true));
  });
});

// Scrolled all the way down, the footer follows the last job closely.
for (const [width, height] of [[1440, 850], [1440, 700], [390, 844]]) {
  test(`no big gap above the footer at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/career.html');
    await scrollToFraction(page, 1);
    await expect.poll(() => revealedCount(page)).toBe(JOBS.length);
    const last = await jobs(page).last().boundingBox();
    const footer = await page.locator('footer').boundingBox();
    expect(footer.y - (last.y + last.height)).toBeLessThan(160);
  });
}

// --- Education, above the story ---------------------------------------------

for (const [width, height] of [[1440, 850], [960, 800], [390, 844]]) {
  test(`education sits between the title and the first job at ${width}px`, async ({ page, baseURL }) => {
    const errors = trackPageErrors(page, /** @type {string} */ (baseURL));
    await page.setViewportSize({ width, height });
    await page.goto('/career.html');

    const school = page.getByTestId('education');
    await expect(school.getByRole('heading', { level: 2 })).toHaveText(
      'Bachelor of Science, Computer Science and Engineering'
    );
    await expect(school).toContainText('Bucknell University');
    expect(await school.locator('time').evaluateAll((els) => els.map((el) => el.getAttribute('datetime')))).toEqual([
      '2023',
      '2027',
    ]);
    const logo = school.locator('img');
    await expect(logo).toHaveAttribute('src', 'career-logos/bucknell.png');
    expect(await logo.evaluate((img) => /** @type {HTMLImageElement} */ (img).naturalWidth)).toBeGreaterThan(0);

    const title = await page.getByTestId('career-title').boundingBox();
    const box = await school.boundingBox();
    const walker = await figure(page).boundingBox();
    const first = await jobs(page).first().boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(title.y + title.height);
    expect(box.y + box.height).toBeLessThan(first.y);
    // The figure walks in underneath it, not across it.
    expect(walker.y + walker.height * 0.06).toBeGreaterThanOrEqual(box.y + box.height);
    expect(errors).toEqual([]);
  });
}
