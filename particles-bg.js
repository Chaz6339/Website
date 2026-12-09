// Home page background: a quiet scatter of little fish, coding symbols and
// lightbulbs drifting on a slow, shifting flow field, on their own (no pointer
// interaction). Fish swim along the flow and face where they're going; symbols
// and bulbs just float and turn gently. Drawn with canvas paths and text on a
// fixed full-viewport canvas behind the content. Added only when JS runs and
// prefers-reduced-motion is not "reduce".
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var BLUE = '74, 98, 163'; // rgb triplets, so alpha can vary
  var VIOLET = '138, 99, 210';
  var ALPHA = 0.28; // subtle: these sit behind the text
  var DENSITY = 1 / 26000; // shapes per CSS pixel of viewport area
  var MAX_SHAPES = 50;
  var SPEED = 0.3; // CSS px per frame, scaled per shape
  var FIELD_SCALE = 0.003; // smaller = wider, calmer swirls
  var FIELD_DRIFT = 0.0002; // how fast the swirls themselves change
  var SYMBOLS = ['</>', '{ }', ';', '( )', '=>', '[ ]', '#', '//', '&&', '0 1'];
  // Roughly 2 fish : 2 symbols : 1 bulb.
  var KINDS = ['fish', 'fish', 'code', 'code', 'bulb'];

  var canvas = document.createElement('canvas');
  canvas.setAttribute('data-testid', 'particles');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'particles';
  document.body.prepend(canvas);
  var ctx = canvas.getContext('2d');

  var width = 0;
  var height = 0;
  var shapes = [];
  var count = 0; // spawn counter: cycles KINDS so every kind is always present

  function spawn() {
    var kind = KINDS[count++ % KINDS.length];
    return {
      kind: kind,
      x: Math.random() * width,
      y: Math.random() * height,
      vx: 0,
      vy: 0,
      heading: Math.random() * Math.PI * 2,
      // Fish swim a little faster than things that merely float.
      speed: (kind === 'fish' ? 1 : 0.5) * (0.6 + Math.random() * 0.8),
      rgb: Math.random() < 0.3 ? VIOLET : BLUE,
      size: kind === 'code' ? 15 + Math.random() * 7 : 9 + Math.random() * 6,
      tilt: (Math.random() - 0.5) * 0.6,
      text: SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)],
      phase: Math.random() * Math.PI * 2, // fish tail wag offset
    };
  }

  function resize() {
    var dpr = window.devicePixelRatio || 1;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var target = Math.min(MAX_SHAPES, Math.max(KINDS.length, Math.round(width * height * DENSITY)));
    while (shapes.length < target) shapes.push(spawn());
    shapes.length = target;
    canvas.setAttribute('data-kinds', kindsPresent());
  }

  function kindsPresent() {
    var seen = {};
    shapes.forEach(function (s) { seen[s.kind] = true; });
    return Object.keys(seen).sort().join(',');
  }

  function move(s, t) {
    var angle =
      (Math.sin(s.x * FIELD_SCALE + t * FIELD_DRIFT) +
        Math.cos(s.y * FIELD_SCALE * 1.3 - t * FIELD_DRIFT * 0.8)) *
      Math.PI;
    // Ease toward the field's direction instead of snapping to it.
    s.vx += (Math.cos(angle) * s.speed * SPEED - s.vx) * 0.04;
    s.vy += (Math.sin(angle) * s.speed * SPEED - s.vy) * 0.04;
    s.x += s.vx;
    s.y += s.vy;
    if (s.kind === 'fish') {
      // Turn smoothly toward the direction of travel (shortest way round).
      var want = Math.atan2(s.vy, s.vx);
      var diff = Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading));
      s.heading += diff * 0.08;
    }

    // Wrap around the edges (with room so shapes leave fully before reappearing).
    if (s.x < -30) s.x = width + 30;
    else if (s.x > width + 30) s.x = -30;
    if (s.y < -30) s.y = height + 30;
    else if (s.y > height + 30) s.y = -30;
  }

  // Each draw function works in a local frame centred on the shape, size = unit.
  function drawFish(s, t) {
    var u = s.size;
    var wag = Math.sin(t * 0.006 + s.phase) * 0.25 * u;
    ctx.beginPath();
    ctx.ellipse(0, 0, u, u * 0.5, 0, 0, Math.PI * 2); // body
    ctx.moveTo(-u * 0.8, 0); // tail
    ctx.lineTo(-u * 1.6, -u * 0.55 + wag);
    ctx.lineTo(-u * 1.6, u * 0.55 + wag);
    ctx.closePath();
    ctx.fill();
  }

  function drawBulb(s) {
    var u = s.size * 0.6;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    // Glass: a circle open at the bottom, narrowing into the neck.
    ctx.arc(0, -u * 0.3, u, Math.PI * 0.72, Math.PI * 2.28);
    ctx.lineTo(u * 0.45, u * 1.05);
    ctx.lineTo(-u * 0.45, u * 1.05);
    ctx.closePath();
    ctx.stroke();
    // Screw base.
    ctx.beginPath();
    ctx.moveTo(-u * 0.4, u * 1.4);
    ctx.lineTo(u * 0.4, u * 1.4);
    ctx.moveTo(-u * 0.25, u * 1.75);
    ctx.lineTo(u * 0.25, u * 1.75);
    ctx.stroke();
  }

  function drawCode(s) {
    ctx.font = '500 ' + s.size + 'px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.text, 0, 0);
  }

  function frame(t) {
    ctx.clearRect(0, 0, width, height);
    for (var i = 0; i < shapes.length; i++) {
      var s = shapes[i];
      move(s, t);
      var style = 'rgba(' + s.rgb + ',' + ALPHA + ')';
      ctx.fillStyle = style;
      ctx.strokeStyle = style;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.kind === 'fish' ? s.heading : s.tilt + Math.sin(t * 0.0004 + s.phase) * 0.15);
      if (s.kind === 'fish') drawFish(s, t);
      else if (s.kind === 'bulb') drawBulb(s);
      else drawCode(s);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
})();
