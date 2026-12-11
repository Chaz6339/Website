// Career page enhancement: a stick figure walks in to the first job's logo, presents
// it, then falls down a scroll-drawn line onto the next logo (and the next), presenting
// each. The figure is a frame sequence scrubbed by scroll (never played), the line draws
// itself down to the figure's feet, and each job fades in as the figure reaches it.
// Pure progressive enhancement over the static <ol class="timeline">: with no JS, or
// with prefers-reduced-motion: reduce, nothing here runs and the static timeline shows
// unchanged (a standing figure on each logo). Jobs are only ever faded with opacity
// (never display/visibility), so they stay in the accessibility tree.
// Requires vendor/gsap/gsap.min.js and ScrollTrigger.min.js loaded first.
(function () {
  var SVG_NS = 'http://www.w3.org/2000/svg';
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

  // <svg> can't live inside the <ol>, so wrap the list and add the line and the
  // figure as decorative siblings.
  var wrap = document.createElement('div');
  wrap.className = 'timeline-scroll';
  list.parentNode.insertBefore(wrap, list);
  wrap.appendChild(list);

  var svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('data-testid', 'timeline-line');
  var path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2');
  svg.appendChild(path);
  wrap.insertBefore(svg, list);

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
  var nodeY = []; // each logo's centre y
  var feetY = []; // y of the top of each logo, where the figure stands
  var lineX = 0;
  var startX = 0;
  var radius = 0;
  var figW = 0;
  var figH = 0;
  var tipTop = 0; // line top (first node) and length
  var length = 0;
  var revealU = [];
  var revealed = items.map(function () {
    return null;
  });

  function logoOf(li) {
    return li.querySelector('[data-job-logo]') || li;
  }

  function layout() {
    var box = wrap.getBoundingClientRect();
    nodeY = items.map(function (li) {
      var r = logoOf(li).getBoundingClientRect();
      return r.top + r.height / 2 - box.top;
    });
    var first = logoOf(items[0]).getBoundingClientRect();
    radius = first.height / 2;
    lineX = first.left + first.width / 2 - box.left;
    feetY = nodeY.map(function (y) {
      return y - radius;
    });
    figW = figure.offsetWidth;
    figH = figure.offsetHeight;
    // Walks in from the right edge, fully on screen so the page never scrolls sideways.
    startX = Math.max(lineX, box.width - figW / 2);
    tipTop = nodeY[0];
    length = nodeY[nodeY.length - 1] - tipTop;
    // A job appears as the figure starts to land on it (the first is there from the start).
    revealU = items.map(function (li, i) {
      if (i === 0) return 0;
      return plan.filter(function (s) {
        return s.pose === 'land' && s.node === i;
      })[0].from;
    });
    svg.setAttribute('width', String(lineX * 2));
    svg.setAttribute('height', String(wrap.offsetHeight));
    path.setAttribute('d', 'M' + lineX + ' ' + tipTop + ' V' + nodeY[nodeY.length - 1]);
    gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function pick(pose, t) {
    var f = FRAMES[pose];
    return f[Math.min(f.length - 1, Math.floor(t * f.length))];
  }

  // Where the figure is, and which frame, at scroll fraction u.
  function figureAt(u) {
    var s = plan[plan.length - 1];
    for (var i = 0; i < plan.length; i++) {
      if (u < plan[i].to) {
        s = plan[i];
        break;
      }
    }
    var t = Math.max(0, Math.min(1, (u - s.from) / (s.to - s.from)));
    var midX = lerp(lineX, startX, ARRIVE_LEFT);
    var x = lineX;
    var feet = feetY[s.node];
    var n;
    if (s.pose === 'walk') {
      x = lerp(startX, midX, t);
      var steps = Math.floor((startX - x) / (figH * WALK_STRIDE));
      n = FRAMES.walk[steps % FRAMES.walk.length];
    } else if (s.pose === 'arrive') {
      x = lerp(midX, lineX, t);
      n = pick('arrive', t);
    } else if (s.pose === 'fall') {
      feet = lerp(feetY[s.node - 1], feetY[s.node], t * t); // gravity: speeds up
      var dropped = Math.floor((feet - feetY[s.node - 1]) / (figH * FALL_STRIDE));
      n = FRAMES.fall[dropped % FRAMES.fall.length];
    } else {
      n = pick(s.pose, t);
    }
    return { pose: s.pose, src: frameUrl(s.pose, n), x: x, feet: feet };
  }

  function render(u) {
    var f = figureAt(u);
    if (figure.getAttribute('data-pose') !== f.pose) figure.setAttribute('data-pose', f.pose);
    if (figure.getAttribute('src') !== f.src) figure.setAttribute('src', f.src);
    gsap.set(figure, { x: f.x - figW / 2, y: f.feet - figH * FEET });
    // The line is drawn down to the figure's feet plus the logo's radius, so it
    // runs into the logo it stands on.
    var drawn = Math.max(0, Math.min(length, f.feet + radius - tipTop));
    gsap.set(path, { strokeDashoffset: length - drawn });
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
