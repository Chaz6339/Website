// Home page background: slow drifting dots joined by faint lines to near
// neighbours, drawn on a fixed full-viewport canvas behind the content. Added
// only when JS runs and prefers-reduced-motion is not "reduce".
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var COLOR = '74, 98, 163'; // rgb triplet, so alpha can vary per line
  var DENSITY = 1 / 12000; // particles per CSS pixel of viewport area
  var MAX_PARTICLES = 150;
  var LINK_DISTANCE = 120;
  var SPEED = 0.35; // max CSS px per frame, per axis
  var RADIUS = 2;

  var canvas = document.createElement('canvas');
  canvas.setAttribute('data-testid', 'particles');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'particles';
  document.body.prepend(canvas);
  var ctx = canvas.getContext('2d');

  var width = 0;
  var height = 0;
  var particles = [];

  function spawn() {
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() * 2 - 1) * SPEED,
      vy: (Math.random() * 2 - 1) * SPEED,
    };
  }

  function resize() {
    var dpr = window.devicePixelRatio || 1;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var target = Math.min(MAX_PARTICLES, Math.round(width * height * DENSITY));
    while (particles.length < target) particles.push(spawn());
    particles.length = target;
  }

  function frame() {
    ctx.clearRect(0, 0, width, height);
    var i, j, p, q, dx, dy, dist;

    for (i = 0; i < particles.length; i++) {
      p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > width) p.vx *= -1;
      if (p.y < 0 || p.y > height) p.vy *= -1;
    }

    ctx.lineWidth = 1;
    for (i = 0; i < particles.length; i++) {
      p = particles[i];
      for (j = i + 1; j < particles.length; j++) {
        q = particles[j];
        dx = p.x - q.x;
        dy = p.y - q.y;
        dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < LINK_DISTANCE) {
          ctx.strokeStyle = 'rgba(' + COLOR + ',' + 0.3 * (1 - dist / LINK_DISTANCE) + ')';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      }
    }

    ctx.fillStyle = 'rgba(' + COLOR + ',0.6)';
    for (i = 0; i < particles.length; i++) {
      p = particles[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }

    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
})();
