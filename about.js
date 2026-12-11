// About page enhancement: the scene's <video> becomes a fixed, full-viewport
// background that scrolling scrubs, Apple-style. Scroll down to travel forward
// through the journey, scroll up to rewind. The video is never played: its
// currentTime eases toward (scroll progress x duration) every frame.
// Pure progressive enhancement: with no JS, or with prefers-reduced-motion:
// reduce, nothing here runs, the video is never downloaded and the stills stay
// a plain gallery. If the video can't load or decode, we back out to that too.
// Requires vendor/gsap/gsap.min.js and ScrollTrigger.min.js loaded first.
(function () {
  var EASE = 0.14; // fraction of the remaining distance covered per 60fps frame
  var MIN_STEP = 1 / 48; // don't bother seeking for less than half a 24fps frame
  // Where the subject is, horizontally, at a video time [seconds, x%]. Narrow
  // (portrait) screens only show a slice of the 16:9 video, so the crop follows
  // this (garage centre, then the angler on the right, then the trout, then the desk).
  var FOCUS = [[0, 50], [5, 50], [8, 55], [9.5, 62], [12, 68], [14, 72], [15.5, 48], [17.5, 50], [19, 68], [22, 72]];

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.gsap || !window.ScrollTrigger || !window.fetch || !window.URL) return;

  var main = document.querySelector('main');
  var video = document.querySelector('.scene-video');
  var src = video && video.getAttribute('data-src');
  if (!main || !src) return;

  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);

  // The poster (first scene) covers the page while the video downloads.
  main.classList.add('is-immersive');

  function giveUp() {
    main.classList.remove('is-immersive');
    video.removeAttribute('src');
  }

  // Fetched whole into a blob, not streamed: every frame is then instantly
  // seekable, on any server (a plain static server may not answer Range requests).
  fetch(src)
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.blob();
    })
    .then(function (blob) {
      video.addEventListener('error', giveUp, { once: true });
      video.addEventListener('loadeddata', start, { once: true });
      video.preload = 'auto'; // markup says none so no-JS visitors never pay for it
      video.src = URL.createObjectURL(blob);
    })
    .catch(giveUp);

  function focusAt(t) {
    for (var i = 1; i < FOCUS.length; i++) {
      if (t <= FOCUS[i][0]) {
        var a = FOCUS[i - 1];
        var b = FOCUS[i];
        return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]);
      }
    }
    return FOCUS[FOCUS.length - 1][1];
  }

  function start() {
    // iOS Safari only paints seeks once the element has been "played" once.
    var p = video.play();
    if (p && p.then) p.then(function () { video.pause(); }, function () {});
    else video.pause();

    var target = 0; // scroll progress, 0-1
    var current = 0; // eased progress actually shown
    ScrollTrigger.create({
      trigger: document.body,
      start: 0,
      end: function () {
        return ScrollTrigger.maxScroll(window);
      },
      onUpdate: function (self) {
        target = self.progress;
      },
      onRefresh: function (self) {
        target = self.progress;
      },
    });

    gsap.ticker.add(function (_time, deltaTime) {
      // Frame-rate independent easing.
      current += (target - current) * (1 - Math.pow(1 - EASE, deltaTime / 16.67));
      if (Math.abs(target - current) < 0.0005) current = target;
      var want = Math.min(current * video.duration, video.duration - MIN_STEP);
      if (Math.abs(want - video.currentTime) >= MIN_STEP) video.currentTime = want;
      video.style.objectPosition = focusAt(want).toFixed(1) + '% 50%';
    });
  }
})();
