// Dark mode + flashlight, on every page. Loaded in <head> WITHOUT defer so the
// saved theme is on <html> before first paint (no light flash). The switch itself
// is footer markup from chrome.js; this file wires it up and adds the flashlight
// overlay (styled in style.css, shown only in dark mode). Without JS the site
// simply stays light and has no switch.
(function () {
  var KEY = 'theme';
  var root = document.documentElement;

  function read() {
    try {
      return localStorage.getItem(KEY);
    } catch (e) {
      return null; // storage blocked: the choice just won't persist
    }
  }
  function write(value) {
    try {
      localStorage.setItem(KEY, value);
    } catch (e) {}
  }

  if (read() === 'dark') root.dataset.theme = 'dark';

  document.addEventListener('DOMContentLoaded', function () {
    var sw = document.querySelector('[data-testid="theme-toggle"]');
    if (sw) {
      var sync = function () {
        sw.setAttribute('aria-checked', root.dataset.theme === 'dark' ? 'true' : 'false');
      };
      sync();
      sw.addEventListener('click', function () {
        var dark = root.dataset.theme !== 'dark';
        if (dark) root.dataset.theme = 'dark';
        else delete root.dataset.theme;
        write(dark ? 'dark' : 'light');
        sync();
      });
    }

    // The beam rests on the centre of the viewport (CSS default) and, once the
    // pointer moves, follows it: eased, or straight there with reduced motion.
    var light = document.createElement('div');
    light.className = 'flashlight';
    light.setAttribute('data-testid', 'flashlight');
    light.setAttribute('aria-hidden', 'true');
    document.body.appendChild(light);

    var instant = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var x = 0;
    var y = 0;
    var tx = 0;
    var ty = 0;
    var started = false;
    var running = false;

    function paint() {
      light.style.setProperty('--fx', Math.round(x) + 'px');
      light.style.setProperty('--fy', Math.round(y) + 'px');
    }
    function tick() {
      x += (tx - x) * 0.18;
      y += (ty - y) * 0.18;
      if (Math.abs(tx - x) < 0.5 && Math.abs(ty - y) < 0.5) {
        x = tx;
        y = ty;
        running = false;
      } else {
        requestAnimationFrame(tick);
      }
      paint();
    }
    window.addEventListener(
      'pointermove',
      function (e) {
        tx = e.clientX;
        ty = e.clientY;
        if (instant) {
          x = tx;
          y = ty;
          paint();
          return;
        }
        if (!started) {
          x = window.innerWidth / 2;
          y = window.innerHeight / 2;
          started = true;
        }
        if (!running) {
          running = true;
          requestAnimationFrame(tick);
        }
      },
      { passive: true }
    );
  });
})();
