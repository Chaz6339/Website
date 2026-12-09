// Dark mode on every page; the flashlight on Home only. Loaded in <head> WITHOUT defer so the
// saved theme is on <html> before first paint (no light flash). The switch itself
// is footer markup from chrome.js; this file wires it up and adds Home's flashlight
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

    // Home only: a fixed beam on the hero (position and size are CSS). Other
    // pages get plain dark mode.
    if (!document.querySelector('.hero')) return;
    var light = document.createElement('div');
    light.className = 'flashlight';
    light.setAttribute('data-testid', 'flashlight');
    light.setAttribute('aria-hidden', 'true');
    document.body.appendChild(light);
  });
})();
