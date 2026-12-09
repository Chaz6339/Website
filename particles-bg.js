// Home page background: motes that drift along a slow, shifting flow field and
// leave short fading trails. The pointer is a small coral ring that pulls
// nearby motes in and ties them to it with thin lines. Drawn on a fixed
// full-viewport canvas behind the content. Added only when JS runs and
// prefers-reduced-motion is not "reduce".
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var BLUE = '74, 98, 163'; // rgb triplets, so alpha can vary per segment
  var VIOLET = '138, 99, 210';
  var CORAL = '244, 67, 54';
  var DENSITY = 1 / 9000; // motes per CSS pixel of viewport area
  var MAX_MOTES = 140;
  var TRAIL = 12; // positions remembered per mote
  var SPEED = 0.7; // CSS px per frame, scaled per mote
  var FIELD_SCALE = 0.004; // smaller = wider, calmer swirls
  var FIELD_DRIFT = 0.00025; // how fast the swirls themselves change
  var POINTER_REACH = 160;

  var canvas = document.createElement('canvas');
  canvas.setAttribute('data-testid', 'particles');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'particles';
  document.body.prepend(canvas);
  var ctx = canvas.getContext('2d');

  var width = 0;
  var height = 0;
  var motes = [];
  var pointer = null; // { x, y } in CSS px, or null when there's no pointer

  function spawn() {
    var x = Math.random() * width;
    var y = Math.random() * height;
    return {
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      speed: 0.5 + Math.random() * 0.7,
      rgb: Math.random() < 0.3 ? VIOLET : BLUE,
      size: 1.2 + Math.random() * 1.6,
      trail: [],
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
    var tx = Math.cos(angle) * m.speed * SPEED;
    var ty = Math.sin(angle) * m.speed * SPEED;
    if (pointer) {
      var dx = pointer.x - m.x;
      var dy = pointer.y - m.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < POINTER_REACH && d > 1) {
        var pull = (1 - d / POINTER_REACH) * 0.9;
        tx += (dx / d) * pull;
        ty += (dy / d) * pull;
      }
    }
    // Ease toward the field's direction instead of snapping to it.
    m.vx += (tx - m.vx) * 0.06;
    m.vy += (ty - m.vy) * 0.06;
    m.trail.push({ x: m.x, y: m.y });
    if (m.trail.length > TRAIL) m.trail.shift();
    m.x += m.vx;
    m.y += m.vy;

    // Wrap around the edges, dropping the trail so no streak crosses the screen.
    var wrapped = false;
    if (m.x < -10) { m.x = width + 10; wrapped = true; }
    else if (m.x > width + 10) { m.x = -10; wrapped = true; }
    if (m.y < -10) { m.y = height + 10; wrapped = true; }
    else if (m.y > height + 10) { m.y = -10; wrapped = true; }
    if (wrapped) m.trail.length = 0;
  }

  function drawMote(m) {
    var pts = m.trail;
    ctx.lineWidth = m.size * 0.8;
    ctx.lineCap = 'round';
    for (var i = 1; i < pts.length; i++) {
      ctx.strokeStyle = 'rgba(' + m.rgb + ',' + 0.35 * (i / pts.length) + ')';
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(' + m.rgb + ',0.7)';
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPointer() {
    var i, m, dx, dy, d;
    ctx.lineWidth = 1;
    for (i = 0; i < motes.length; i++) {
      m = motes[i];
      dx = pointer.x - m.x;
      dy = pointer.y - m.y;
      d = Math.sqrt(dx * dx + dy * dy);
      if (d < POINTER_REACH) {
        ctx.strokeStyle = 'rgba(' + CORAL + ',' + 0.55 * (1 - d / POINTER_REACH) + ')';
        ctx.beginPath();
        ctx.moveTo(pointer.x, pointer.y);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(' + CORAL + ',0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pointer.x, pointer.y, 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  function frame(t) {
    ctx.clearRect(0, 0, width, height);
    for (var i = 0; i < motes.length; i++) {
      move(motes[i], t);
      drawMote(motes[i]);
    }
    if (pointer) drawPointer();
    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    pointer = { x: e.clientX, y: e.clientY };
  });
  document.documentElement.addEventListener('pointerleave', function () {
    pointer = null;
  });
  window.addEventListener('blur', function () {
    pointer = null;
  });
  requestAnimationFrame(frame);
})();
