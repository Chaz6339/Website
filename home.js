// Home page enhancement: types "I'm also… <role>" one role at a time. Without
// JS, or with prefers-reduced-motion: reduce, nothing here runs and the static
// final role in the markup shows unchanged.
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var ROLES = ['a Student', 'a Founder', 'an Innovator', 'a Developer!'];
  var TYPE_MS = 150; // average; each key press varies a little, like a typist
  var DELETE_MS = 100;
  var HOLD_MS = 1000;
  var NEXT_MS = 200;

  var wrapper = document.querySelector('[data-testid="role"]');
  var live = document.querySelector('[data-testid="typing"]');
  if (!wrapper || !live) return;
  wrapper.classList.add('is-typing');

  var role = 0;
  var chars = 0;
  var deleting = false;

  function jitter(ms) {
    return ms * (0.6 + Math.random() * 0.8);
  }

  function step() {
    var text = ROLES[role];
    if (!deleting) {
      live.textContent = text.slice(0, chars++);
      if (chars <= text.length) return setTimeout(step, jitter(TYPE_MS));
      if (role === ROLES.length - 1) return; // the last role stays
      deleting = true;
      chars = text.length - 1;
      return setTimeout(step, HOLD_MS);
    }
    live.textContent = text.slice(0, chars--);
    if (chars >= 0) return setTimeout(step, jitter(DELETE_MS) * 0.7);
    deleting = false;
    chars = 0;
    role += 1;
    setTimeout(step, NEXT_MS);
  }

  step();
})();
