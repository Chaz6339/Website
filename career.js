// Career page enhancement: a line joining the job nodes draws itself as the
// visitor scrolls, and each job fades in as the line reaches it, ending on the
// current job. Pure progressive enhancement over the static <ol class="timeline">:
// with no JS, or with prefers-reduced-motion: reduce, nothing here runs and the
// full static timeline shows unchanged. Jobs are only ever faded with opacity
// (never display/visibility), so they stay in the accessibility tree.
// Requires vendor/gsap/gsap.min.js and ScrollTrigger.min.js loaded first.
(function () {
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var LINE_X = 4; // px from the wrapper's left edge, in the list's left gutter

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.gsap || !window.ScrollTrigger) return;

  var list = document.querySelector('ol.timeline');
  if (!list) return;
  var items = Array.prototype.slice.call(list.querySelectorAll(':scope > li.timeline-item'));
  if (items.length < 2) return;

  var gsap = window.gsap;
  gsap.registerPlugin(window.ScrollTrigger);

  // <svg> can't live inside the <ol>, so wrap the list and add the line as a
  // decorative sibling.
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

  // Each node's y (relative to the wrapper) and the line's progress (0-1) at
  // which it is reached. Recomputed on every ScrollTrigger refresh (resize).
  var nodeY = [];
  var thresholds = [];
  var length = 0;
  var revealed = items.map(function () {
    return null;
  });

  function nodeAnchor(li) {
    var title = li.querySelector('[data-job-title]') || li;
    var r = title.getBoundingClientRect();
    return r.top + r.height / 2;
  }

  function layout() {
    var top = wrap.getBoundingClientRect().top;
    nodeY = items.map(function (li) {
      return nodeAnchor(li) - top;
    });
    var first = nodeY[0];
    length = nodeY[nodeY.length - 1] - first;
    thresholds = nodeY.map(function (y) {
      return length > 0 ? (y - first) / length : 0;
    });
    svg.setAttribute('width', String(LINE_X * 2));
    svg.setAttribute('height', String(wrap.offsetHeight));
    path.setAttribute('d', 'M' + LINE_X + ' ' + first + ' V' + nodeY[nodeY.length - 1]);
    gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
  }

  function render(progress) {
    gsap.set(path, { strokeDashoffset: length * (1 - progress) });
    items.forEach(function (li, i) {
      // The last node is reached only at the very end of the scroll range.
      var show = progress >= thresholds[i] - 1e-6;
      if (show === revealed[i]) return;
      revealed[i] = show;
      gsap.to(li, { opacity: show ? 1 : 0, duration: 0.4, overwrite: true });
    });
  }

  // Absolute page y of a node, used to map node positions to scroll positions.
  function pageY(i) {
    return wrap.getBoundingClientRect().top + window.scrollY + nodeY[i];
  }

  wrap.classList.add('is-scroll-drawn');
  gsap.set(items, { opacity: 0 });
  layout();

  // The line runs from the first node to the last as each crosses the middle
  // of the viewport, clamped to the page's real scroll range so the current
  // job is always reached at the bottom of the page.
  var trigger = window.ScrollTrigger.create({
    trigger: wrap,
    start: function () {
      return clampScroll(pageY(0) - window.innerHeight / 2);
    },
    end: function () {
      return clampScroll(pageY(items.length - 1) - window.innerHeight / 2);
    },
    onRefreshInit: layout,
    onRefresh: update,
    onUpdate: update,
  });

  // 1px inside the max: Firefox can stop at a fractional scrollY just short of
  // the (rounded) max scroll, which would leave the current job unrevealed.
  function clampScroll(y) {
    var max = window.ScrollTrigger.maxScroll(window) - 1;
    return Math.max(0, Math.min(y, max));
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
