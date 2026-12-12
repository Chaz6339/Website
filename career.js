// Career page enhancement: a stick figure walks in to the first job's logo, presents
// it, then hops down onto the next logo (and the next), presenting each. The logos form
// a zigzag staircase (see style.css), so each hop is an arc across and down, mirrored
// when it goes left. A later role at the same company (`li[data-continues]`) sits
// directly under the earlier one, and the figure slides down the line between them
// instead of hopping. The figure is a frame sequence scrubbed by scroll (never played),
// and each job, pencilled in faintly until then, inks in as the figure reaches it
// (its background doodle draws itself; see style.css). The story is laid out in scroll
// pixels, anchored to the logos: show-job-i starts when logo i has scrolled up to a fixed
// spot on screen, so the figure is always standing on (or hopping between) logos that
// are in view.
// Pure progressive enhancement over the static <ol class="timeline">: with no JS, or
// with prefers-reduced-motion: reduce, nothing here runs and the static timeline shows
// unchanged (a standing figure on each logo). Jobs are only ever faded with opacity
// (never display/visibility), so they stay in the accessibility tree.
// Requires vendor/gsap/gsap.min.js and ScrollTrigger.min.js loaded first.
(function () {
  var FRAME_DIR = 'career-frames/';
  // The figure's feet sit this far down its frame (matches --fig in style.css).
  var FEET = 0.97;
  // Opacity of a job the figure hasn't reached yet: a faint preview.
  var PENCIL = 0.2;
  // The shortest a hop's scroll may be squeezed to (see squeeze()).
  var MIN_PACE = 0.4;
  // How far the walk/hop goes per frame, in figure heights.
  var WALK_STRIDE = 0.1;
  var FALL_STRIDE = 0.35;
  // The walk ends this fraction of the way (from the start) short of the logo;
  // the rest is the slowing "arrive" steps.
  var ARRIVE_LEFT = 0.12;
  // Relative scroll length of each stage. The scroll available to a stretch of the story
  // is split in these proportions.
  var WEIGHTS = { walk: 1.5, arrive: 0.5, show: 0.8, fall: 3, land: 0.6, slide: 3.6 };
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

  function continues(li) {
    return li.hasAttribute('data-continues');
  }
  // Companies alternate sides of the staircase; roles at one company share a side.
  var right = items.reduce(function (sides, li, i) {
    var side = i > 0 && (continues(li) ? sides[i - 1] : !sides[i - 1]);
    li.classList.toggle('is-right', side);
    return sides.concat(side);
  }, []);

  var gsap = window.gsap;
  gsap.registerPlugin(window.ScrollTrigger);

  function frameUrl(pose, n) {
    return FRAME_DIR + pose + '-' + (n < 10 ? '0' : '') + n + '.svg';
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

  // Story order: walk, arrive, then show job 0; then (fall, land) onto each later job,
  // or slide to it if it continues the one before, and show it. `from`/`to` are scroll pixels, set in layout().
  var plan = [{ pose: 'walk', node: 0 }, { pose: 'arrive', node: 0 }];
  for (var k = 1; k < items.length; k++) {
    plan.push({ pose: 'show', node: k - 1, hop: k });
    (continues(items[k]) ? ['slide'] : ['fall', 'land']).forEach(function (pose) {
      plan.push({ pose: pose, node: k, hop: k });
    });
  }
  plan.push({ pose: 'show', node: items.length - 1 });

  // Geometry in the wrapper's coordinates, recomputed on every ScrollTrigger refresh.
  var feetY = []; // y of the top of each logo, where the figure stands
  var logoX = []; // x of each logo's centre, where the figure stands
  var startX = 0;
  var wrapTop = 0; // wrapper's top in page coordinates
  var headerH = 0;
  var figW = 0;
  var figH = 0;
  var revealAt = []; // scroll px at which each job fades in
  var revealed = items.map(function () {
    return null;
  });

  function logoOf(li) {
    return li.querySelector('[data-job-logo]') || li;
  }

  function layout() {
    var box = wrap.getBoundingClientRect();
    wrapTop = box.top + window.pageYOffset;
    var rects = items.map(function (li) {
      return logoOf(li).getBoundingClientRect();
    });
    feetY = rects.map(function (r) {
      return r.top - box.top;
    });
    logoX = rects.map(function (r) {
      return r.left + r.width / 2 - box.left;
    });
    var header = document.querySelector('body > header');
    headerH = header ? header.offsetHeight : 0;
    figW = figure.offsetWidth;
    figH = figure.offsetHeight;
    // Walks in from the right edge, fully on screen so the page never scrolls sideways.
    startX = Math.max(logoX[0], box.width - figW / 2);
    layoutStory();
  }

  // The page ends just under the last job, which is usually less scroll than it takes to
  // bring every logo up to the anchor. So the hops after the first logo are squeezed into
  // the scroll there is (later logos are presented lower on screen). `slack` is the scroll
  // left for the last "show". Room is only added below the list if that would squeeze the
  // hops to under MIN_PACE of their natural length.
  function squeeze(at, slack) {
    var n = at.length;
    var pad = parseFloat(window.getComputedStyle(wrap).paddingBottom) || 0;
    var bare = document.documentElement.scrollHeight - window.innerHeight - pad;
    var natural = at[n - 1] - at[0];
    var end = Math.max(bare, at[0] + natural * MIN_PACE + slack);
    var scale = Math.min(1, (end - slack - at[0]) / natural);
    for (var i = 1; i < n; i++) at[i] = at[0] + (at[i] - at[0]) * scale;
    wrap.style.paddingBottom = Math.max(0, end - bare) + 'px';
  }

  // Slice the scroll range into the stages. Logo i is `anchor` px below the top of the
  // screen when its "show" starts: far enough down that the figure, at the top of its
  // hop arc, is still under the header.
  function layoutStory() {
    var n = items.length;
    var maxD = 0;
    for (var i = 1; i < n; i++) maxD = Math.max(maxD, feetY[i] - feetY[i - 1]);
    var anchor = headerH + figH * FEET + maxD / 4 + 8;
    var at = feetY.map(function (y) {
      return wrapTop + y - anchor; // scroll px at which that logo is at the anchor
    });
    // Nothing to hop from before logo 0, so it can ride higher: more scroll for the walk-in,
    // which gets whatever comes before this.
    at[0] = Math.max(at[0] + maxD / 6, 2);
    squeeze(at, maxD / 4);
    function slice(stages, from, to) {
      var sum = stages.reduce(function (w, s) {
        return w + WEIGHTS[s.pose];
      }, 0);
      var span = to - from;
      var pos = from;
      stages.forEach(function (s) {
        s.from = pos;
        pos += (span * WEIGHTS[s.pose]) / sum;
        s.to = pos;
      });
    }
    slice(plan.slice(0, 2), 0, at[0]);
    for (var k = 1; k < n; k++) {
      slice(
        plan.filter(function (s) {
          return s.hop === k;
        }),
        at[k - 1],
        at[k]
      );
    }
    var last = plan[plan.length - 1];
    last.from = at[n - 1];
    last.to = Math.max(maxScroll(), last.from + 1);
    // A job appears as the figure starts to land on it, or to slide to it (the first is
    // there from the start).
    revealAt = items.map(function (li, i) {
      if (i === 0) return 0;
      return plan.filter(function (s) {
        return (s.pose === 'land' || s.pose === 'slide') && s.node === i;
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

  // Where the figure is, which frame, and whether it is mirrored, at scroll position y (px).
  // Frames face right (walking in faces left). Mirrored = facing left: on a right-hand
  // logo (its text is to its left) and when hopping leftwards.
  function figureAt(y) {
    var s = plan[plan.length - 1];
    for (var i = 0; i < plan.length; i++) {
      if (y < plan[i].to) {
        s = plan[i];
        break;
      }
    }
    var t = Math.max(0, Math.min(1, (y - s.from) / (s.to - s.from)));
    var midX = lerp(logoX[0], startX, ARRIVE_LEFT);
    var x = logoX[s.node];
    var feet = feetY[s.node];
    var flip = right[s.node];
    var n;
    var art = s.pose; // which frame files
    if (s.pose === 'walk') {
      x = lerp(startX, midX, t);
      flip = false;
      n = FRAMES.walk[Math.floor((startX - x) / (figH * WALK_STRIDE)) % FRAMES.walk.length];
    } else if (s.pose === 'arrive') {
      x = lerp(midX, logoX[0], t);
      flip = false;
      n = pick('arrive', t);
    } else if (s.pose === 'fall') {
      // A hop: steady sideways, gravity downwards, so it leaves the logo in a flat arc
      // and drops onto the next.
      var x0 = logoX[s.node - 1];
      var y0 = feetY[s.node - 1];
      x = lerp(x0, logoX[s.node], t);
      feet = lerp(y0, feetY[s.node], t * t);
      flip = logoX[s.node] < x0;
      var travelled = Math.sqrt((x - x0) * (x - x0) + (feet - y0) * (feet - y0));
      n = FRAMES.fall[Math.floor(travelled / (figH * FALL_STRIDE)) % FRAMES.fall.length];
    } else if (s.pose === 'slide') {
      // Straight down the line, holding on: the first "fall" frame, arms up.
      feet = lerp(feetY[s.node - 1], feetY[s.node], t);
      art = 'fall';
      n = FRAMES.fall[0];
    } else {
      n = pick(s.pose, t);
    }
    return { pose: s.pose, src: frameUrl(art, n), x: x, feet: feet, flip: flip };
  }

  function render(y) {
    var f = figureAt(y);
    if (figure.getAttribute('data-pose') !== f.pose) figure.setAttribute('data-pose', f.pose);
    if (figure.getAttribute('src') !== f.src) figure.setAttribute('src', f.src);
    gsap.set(figure, { x: f.x - figW / 2, y: f.feet - figH * FEET, scaleX: f.flip ? -1 : 1 });
    items.forEach(function (li, i) {
      var show = y >= revealAt[i] - 1e-6;
      if (show === revealed[i]) return;
      revealed[i] = show;
      li.classList.toggle('is-reached', show);
      gsap.to(li, { opacity: show ? 1 : PENCIL, duration: 0.4, overwrite: true });
    });
  }

  wrap.classList.add('is-scroll-drawn');
  gsap.set(items, { opacity: PENCIL });
  layout();

  // The whole page's scroll range drives the story: it ends on the current job at
  // the bottom of the page. ScrollTrigger supplies refresh/scroll events and the max.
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
    // No scroll range to animate across: show everything.
    if (self.end <= self.start) return render(Infinity);
    render(window.pageYOffset);
  }

  update(trigger);
})();
