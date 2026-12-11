// Career page enhancement: a stick figure walks in to the first job's logo, presents
// it, then falls onto the next logo (and the next), presenting each. The figure is a
// frame sequence scrubbed by scroll (never played), and each job fades in as the figure
// reaches it. While it waits to fall and while it falls it stays on screen (it hangs just
// under the header) so the page never goes blank between jobs.
// Pure progressive enhancement over the static <ol class="timeline">: with no JS, or
// with prefers-reduced-motion: reduce, nothing here runs and the static timeline shows
// unchanged (a standing figure on each logo). Jobs are only ever faded with opacity
// (never display/visibility), so they stay in the accessibility tree.
// Requires vendor/gsap/gsap.min.js and ScrollTrigger.min.js loaded first.
(function () {
  var FRAME_DIR = 'career-frames/';
  // The figure's feet sit this far down its frame (matches --fig in style.css).
  var FEET = 0.97;
  // How far the walk/fall goes per frame, in figure heights.
  var WALK_STRIDE = 0.1;
  var FALL_STRIDE = 0.35;
  // The walk ends this fraction of the way (from the start) short of the logo;
  // the rest is the slowing "arrive" steps.
  var ARRIVE_LEFT = 0.12;
  // Relative scroll length of each stage. Real scroll is split in these proportions.
  var WEIGHTS = { walk: 1.5, arrive: 0.5, show: 0.8, fall: 3, land: 0.6 };
  // Frame numbers per pose (the "show" art starts at 02).
  var FRAMES = {
    walk: [1, 2, 3, 4, 5, 6, 7, 8],
    arrive: [1, 2, 3, 4],
    fall: [1, 2, 3, 4, 5],
    land: [1, 2, 3, 4, 5],
    show: [2, 3, 4, 5, 6],
  };

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.gsap || !window.ScrollTrigger) return;

  var list = document.querySelector('ol.timeline');
  if (!list) return;
  var items = Array.prototype.slice.call(list.querySelectorAll(':scope > li.timeline-item'));
  if (items.length < 2) return;

  var gsap = window.gsap;
  gsap.registerPlugin(window.ScrollTrigger);

  function frameUrl(pose, n) {
    return FRAME_DIR + pose + '-' + (n < 10 ? '0' : '') + n + '.png';
  }

  // Wrap the list so the decorative figure can sit beside it, not inside the <ol>.
  var wrap = document.createElement('div');
  wrap.className = 'timeline-scroll';
  list.parentNode.insertBefore(wrap, list);
  wrap.appendChild(list);

  var figure = document.createElement('img');
  figure.className = 'career-figure';
  figure.setAttribute('data-testid', 'career-figure');
  figure.setAttribute('aria-hidden', 'true');
  figure.setAttribute('alt', '');
  figure.setAttribute('data-pose', 'walk');
  figure.src = frameUrl('walk', 1);
  wrap.appendChild(figure);

  // Warm the cache so frames swap without a gap while scrolling.
  Object.keys(FRAMES).forEach(function (pose) {
    FRAMES[pose].forEach(function (n) {
      new Image().src = frameUrl(pose, n);
    });
  });

  // Story order, as consecutive slices of the scroll range (fractions 0-1, set in
  // layout()): walk, arrive, show, then fall, land, show for each later job.
  var plan = [];
  var stages = [{ pose: 'walk' }, { pose: 'arrive' }, { pose: 'show' }];
  for (var k = 1; k < items.length; k++) {
    stages.push({ pose: 'fall', node: k }, { pose: 'land', node: k }, { pose: 'show', node: k });
  }
  var total = 0;
  stages.forEach(function (s) {
    total += WEIGHTS[s.pose];
  });
  (function () {
    var at = 0;
    stages.forEach(function (s) {
      s.node = s.node || 0;
      s.from = at / total;
      at += WEIGHTS[s.pose];
      s.to = at / total;
      plan.push(s);
    });
  })();

  // Geometry in the wrapper's coordinates, recomputed on every ScrollTrigger refresh.
  var feetY = []; // y of the top of each logo, where the figure stands
  var logoX = 0; // x of the logos' centre, where the figure stands
  var startX = 0;
  var wrapTop = 0; // wrapper's top in page coordinates
  var headerH = 0;
  var figW = 0;
  var figH = 0;
  var revealU = [];
  var revealed = items.map(function () {
    return null;
  });

  function logoOf(li) {
    return li.querySelector('[data-job-logo]') || li;
  }

  function layout() {
    var box = wrap.getBoundingClientRect();
    wrapTop = box.top + window.pageYOffset;
    feetY = items.map(function (li) {
      return logoOf(li).getBoundingClientRect().top - box.top;
    });
    var first = logoOf(items[0]).getBoundingClientRect();
    logoX = first.left + first.width / 2 - box.left;
    var header = document.querySelector('body > header');
    headerH = header ? header.offsetHeight : 0;
    figW = figure.offsetWidth;
    figH = figure.offsetHeight;
    // Walks in from the right edge, fully on screen so the page never scrolls sideways.
    startX = Math.max(logoX, box.width - figW / 2);
    // A job appears as the figure starts to land on it (the first is there from the start).
    revealU = items.map(function (li, i) {
      if (i === 0) return 0;
      return plan.filter(function (s) {
        return s.pose === 'land' && s.node === i;
      })[0].from;
    });
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function pick(pose, t) {
    var f = FRAMES[pose];
    return f[Math.min(f.length - 1, Math.floor(t * f.length))];
  }

  // Where the figure is, and which frame, at scroll fraction u. `floor` is the lowest
  // the figure's feet may be (page coordinates): just far enough down that the whole
  // figure is on screen under the header.
  function figureAt(u, floor) {
    var s = plan[plan.length - 1];
    for (var i = 0; i < plan.length; i++) {
      if (u < plan[i].to) {
        s = plan[i];
        break;
      }
    }
    var t = Math.max(0, Math.min(1, (u - s.from) / (s.to - s.from)));
    var midX = lerp(logoX, startX, ARRIVE_LEFT);
    var x = logoX;
    var feet = feetY[s.node];
    var n;
    if (s.pose === 'walk') {
      x = lerp(startX, midX, t);
      var steps = Math.floor((startX - x) / (figH * WALK_STRIDE));
      n = FRAMES.walk[steps % FRAMES.walk.length];
    } else if (s.pose === 'arrive') {
      x = lerp(midX, logoX, t);
      n = pick('arrive', t);
    } else if (s.pose === 'fall') {
      feet = lerp(feetY[s.node - 1], feetY[s.node], t * t); // gravity: speeds up
      var dropped = Math.floor((feet - feetY[s.node - 1]) / (figH * FALL_STRIDE));
      n = FRAMES.fall[dropped % FRAMES.fall.length];
    } else {
      n = pick(s.pose, t);
    }
    // Never leave the screen: if the logo it stands on (or falls from) has scrolled
    // up under the header, hang just below the header instead. It never goes past the
    // logo it is heading for.
    var cap = feetY[s.pose === 'fall' ? s.node : Math.min(s.node + 1, items.length - 1)];
    feet = Math.min(cap, Math.max(feet, floor));
    return { pose: s.pose, src: frameUrl(s.pose, n), x: x, feet: feet };
  }

  function render(u) {
    var floor = window.pageYOffset - wrapTop + headerH + figH * FEET;
    var f = figureAt(u, floor);
    if (figure.getAttribute('data-pose') !== f.pose) figure.setAttribute('data-pose', f.pose);
    if (figure.getAttribute('src') !== f.src) figure.setAttribute('src', f.src);
    gsap.set(figure, { x: f.x - figW / 2, y: f.feet - figH * FEET });
    items.forEach(function (li, i) {
      var show = u >= revealU[i] - 1e-6;
      if (show === revealed[i]) return;
      revealed[i] = show;
      gsap.to(li, { opacity: show ? 1 : 0, duration: 0.4, overwrite: true });
    });
  }

  wrap.classList.add('is-scroll-drawn');
  gsap.set(items, { opacity: 0 });
  layout();

  // The whole page's scroll range drives the story: it ends on the current job at
  // the bottom of the page.
  var trigger = window.ScrollTrigger.create({
    trigger: wrap,
    start: 0,
    end: function () {
      return maxScroll();
    },
    onRefreshInit: layout,
    onRefresh: update,
    onUpdate: update,
  });

  // 1px inside the max: Firefox can stop at a fractional scrollY just short of
  // the (rounded) max scroll, which would leave the current job unrevealed.
  function maxScroll() {
    return Math.max(0, window.ScrollTrigger.maxScroll(window) - 1);
  }

  // Called with the ScrollTrigger instance (also during create(), before
  // `trigger` is assigned).
  function update(self) {
    // No scroll range to animate across: show everything, fully drawn.
    if (self.end <= self.start) return render(1);
    render(self.progress);
  }

  update(trigger);
})();
