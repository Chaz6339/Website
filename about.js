// About page enhancement: the stacked photo frames in .scene become a fixed,
// full-viewport background that you travel through as you scroll. Each frame
// crossfades into the next while slowly zooming toward its focal point
// (data-focus="x% y%", also used to crop the photo on narrow screens), so it
// feels like moving into the picture. Scrubbed by scroll in both directions.
// Pure progressive enhancement: with no JS, or with prefers-reduced-motion:
// reduce, nothing here runs and the frames stay a plain gallery.
// Requires vendor/gsap/gsap.min.js and ScrollTrigger.min.js loaded first.
(function () {
  var ZOOM_PER_STEP = 0.1; // a frame zooms this much per transition it spends on screen
  var BEHIND = 1; // frames kept loaded behind the current one...
  var AHEAD = 2; // ...and ahead of it; the rest stay display:none (not downloaded)

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.gsap || !window.ScrollTrigger) return;

  var main = document.querySelector('main');
  var frames = Array.prototype.slice.call(document.querySelectorAll('.scene .scene-frame'));
  var last = frames.length - 1;
  if (!main || last < 1) return;

  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);

  frames.forEach(function (img) {
    var focus = (img.getAttribute('data-focus') || '50 50').split(' ');
    img.style.objectPosition = focus[0] + '% ' + focus[1] + '%';
    img.style.transformOrigin = focus[0] + '% ' + focus[1] + '%';
  });

  // Only frames near the current position are displayed, so lazy images far
  // down the journey are not fetched until you approach them.
  function showNear(t) {
    var from = Math.floor(t) - BEHIND;
    var to = Math.ceil(t) + AHEAD;
    frames.forEach(function (img, i) {
      img.classList.toggle('is-far', i < from || i > to);
    });
  }
  function onScroll(self) {
    showNear(self.progress * last);
  }

  main.classList.add('is-immersive');
  showNear(0);

  // One timeline step per transition. Frame i fades in over step i-1 -> i, on
  // top of the one before it, and zooms from the moment it starts fading in
  // until the next frame has fully covered it.
  var tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: document.body,
      start: 0,
      end: function () {
        return ScrollTrigger.maxScroll(window);
      },
      scrub: 0.6,
      onUpdate: onScroll,
      onRefresh: onScroll,
    },
  });
  frames.forEach(function (img, i) {
    var start = Math.max(i - 1, 0);
    var span = Math.min(i + 1, last) - start;
    if (i > 0) tl.fromTo(img, { opacity: 0 }, { opacity: 1, duration: 1 }, i - 1);
    tl.fromTo(img, { scale: 1 }, { scale: 1 + ZOOM_PER_STEP * span, duration: span }, start);
  });
})();
