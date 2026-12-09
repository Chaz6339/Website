// Home page background: a few small motes that drift along a slow, shifting
// flow field, on their own. No pointer interaction. Drawn on a fixed
// full-viewport canvas behind the content. Added only when JS runs and
// prefers-reduced-motion is not "reduce".
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var BLUE = '74, 98, 163'; // rgb triplets, so alpha can vary
  var VIOLET = '138, 99, 210';
  var DENSITY = 1 / 20000; // motes per CSS pixel of viewport area
  var MAX_MOTES = 70;
  var SPEED = 0.35; // CSS px per frame, scaled per mote
  var FIELD_SCALE = 0.003; // smaller = wider, calmer swirls
  var FIELD_DRIFT = 0.0002; // how fast the swirls themselves change

  var canvas = document.createElement('canvas');
  canvas.setAttribute('data-testid', 'particles');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'particles';
  document.body.prepend(canvas);
  var ctx = canvas.getContext('2d');

  var width = 0;
  var height = 0;
  var motes = [];

  function spawn() {
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      vx: 0,
      vy: 0,
      speed: 0.5 + Math.random() * 0.7,
      rgb: Math.random() < 0.3 ? VIOLET : BLUE,
      size: 1.2 + Math.random() * 1.2,
    };
  }

  function resize() {
    var dpr = window.devicePixelRatio || 1;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var target = Math.min(MAX_MOTES, Math.round(width * height * DENSITY));
    while (motes.length < target) motes.push(spawn());
    motes.length = target;
  }

  function move(m, t) {
    var angle =
      (Math.sin(m.x * FIELD_SCALE + t * FIELD_DRIFT) +
        Math.cos(m.y * FIELD_SCALE * 1.3 - t * FIELD_DRIFT * 0.8)) *
      Math.PI;
    // Ease toward the field's direction instead of snapping to it.
    m.vx += (Math.cos(angle) * m.speed * SPEED - m.vx) * 0.06;
    m.vy += (Math.sin(angle) * m.speed * SPEED - m.vy) * 0.06;
    m.x += m.vx;
    m.y += m.vy;

    // Wrap around the edges.
    if (m.x < -10) m.x = width + 10;
    else if (m.x > width + 10) m.x = -10;
    if (m.y < -10) m.y = height + 10;
    else if (m.y > height + 10) m.y = -10;
  }

  function frame(t) {
    ctx.clearRect(0, 0, width, height);
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      move(m, t);
      ctx.fillStyle = 'rgba(' + m.rgb + ',0.55)';
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
})();
