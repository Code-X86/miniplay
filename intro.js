'use strict';

/* Opening animation. One of sixteen plays, picked at random by the odds below, each
   time the page is opened or refreshed. It is skipped for reduced-motion
   visitors, and a click, tap, Escape, Space or Enter jumps to the reveal. */
(function () {
  var intro = document.getElementById('intro');
  var root = document.documentElement;
  if (!intro) return;
  if (root.classList.contains('no-intro')) {
    intro.remove();
    return;
  }

  /* Chances are percentages and add up to 100. */
  var ODDS = [['blocks', 7], ['arcade', 7], ['pong', 7], ['blockworld', 8], ['snake', 7], ['blaster', 7], ['mines', 7],
    ['bubbles', 7], ['flipboard', 7], ['paint', 7], ['tracer', 7], ['tetris', 5], ['racer', 5], ['slots', 4], ['fireworks', 3], ['legendary', 5]];
  var variants = {};

  var GLYPHS = {
    M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
    I: ['111', '010', '010', '010', '010', '010', '111'],
    N: ['10001', '11001', '11001', '10101', '10011', '10011', '10001'],
    P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
    L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
    A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
    Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100']
  };
  var bricks = [], cols = 0;
  'MINIPLAY'.split('').forEach(function (letter, index) {
    GLYPHS[letter].forEach(function (line, row) {
      for (var col = 0; col < line.length; col++) {
        if (line.charAt(col) === '1') bricks.push({ x: cols + col, y: row, letter: index });
      }
    });
    cols += GLYPHS[letter][0].length + 1;
  });
  cols -= 1;

  var api = {
    ctx: null, W: 0, H: 0, bricks: bricks, cols: cols,
    clamp: function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; },
    span: function (t, from, to) { return api.clamp((t - from) / (to - from)); },
    lerp: function (a, b, p) { return a + (b - a) * p; },
    outCubic: function (p) { return 1 - Math.pow(1 - p, 3); },
    noise: function (n) { var x = Math.sin(n * 91.73) * 43758.5453; return x - Math.floor(x); }
  };

  variants.blocks = function (I) {
var ctx = I.ctx;
var ACCENT = '#b8ff3d', INK = '#0a1000', BG = '#07090c', TEXT = '#f2f5f9';
var FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
var CELLS = 9;
var SNAP = 1050, WORD = 1180, EXIT = 2450, END = 3150; // milliseconds

var W = 0, H = 0, start = 0, frame = 0;

function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function span(t, from, to) { return clamp((t - from) / (to - from)); }
function outCubic(p) { return 1 - Math.pow(1 - p, 3); }
function inOut(p) { return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
function outBack(p) { var c = 1.9; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }
// Repeatable pseudo-random value, so every replay and frozen frame matches.
function noise(n) { var x = Math.sin(n * 91.73) * 43758.5453; return x - Math.floor(x); }


// The play triangle, in the mark's 24-unit coordinate space, centred on its centroid.
function triangle(cx, cy, unit) {
  ctx.beginPath();
  ctx.moveTo(cx - 4.333 * unit, cy - 7.5 * unit);
  ctx.lineTo(cx + 8.667 * unit, cy);
  ctx.lineTo(cx - 4.333 * unit, cy + 7.5 * unit);
  ctx.closePath();
}

function inTriangle(x, y) { // x, y relative to the centroid, in units
  return x >= -4.333 && Math.abs(y) <= 7.5 * (8.667 - x) / 13;
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function backdrop(t) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  var glow = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * .5);
  var heat = .07 + .13 * span(t, SNAP - 80, SNAP + 60) * (1 - .55 * span(t, SNAP + 60, SNAP + 700));
  glow.addColorStop(0, 'rgba(184,255,61,' + heat + ')');
  glow.addColorStop(1, 'rgba(184,255,61,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Dot grid that ripples outward when the mark locks together.
  var step = 42, wave = (t - SNAP) * .9;
  for (var x = (W / 2) % step; x < W; x += step) {
    for (var y = (H / 2) % step; y < H; y += step) {
      var d = Math.hypot(x - W / 2, y - H / 2);
      var hit = t > SNAP ? Math.max(0, 1 - Math.abs(d - wave) / 70) : 0;
      var s = 2 + hit * 3;
      ctx.fillStyle = hit > .02 ? 'rgba(184,255,61,' + (.15 + .6 * hit) + ')' : 'rgba(147,160,180,.13)';
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
  }
}

function blocks(t, cx, cy, size) {
  var cell = size / CELLS, left = cx - size / 2, top = cy - size / 2;
  var unit = size * .46 / 24;
  var triX = cx + size * .03, solid = span(t, SNAP - 90, SNAP);

  for (var row = 0; row < CELLS; row++) {
    for (var col = 0; col < CELLS; col++) {
      var corner = (row === 0 || row === CELLS - 1) && (col === 0 || col === CELLS - 1);
      if (corner) continue;
      var x = left + col * cell, y = top + row * cell;
      var delay = 60 + (CELLS - 1 - row) * 62 + noise(row * CELLS + col) * 150;
      var p = span(t, delay, delay + 360);
      if (p <= 0) continue;
      var fall = (1 - p * p) * (top + size);
      var squash = p >= 1 ? Math.sin(span(t, delay + 360, delay + 500) * Math.PI) * .22 : 0;
      var ink = inTriangle((x + cell / 2 - triX) / unit, (y + cell / 2 - cy) / unit);
      var gap = cell * .09 * (1 - solid);
      ctx.fillStyle = ink ? INK : ACCENT;
      if (ink && p < 1) ctx.fillStyle = '#4f7a12'; // visible against the background while falling
      ctx.fillRect(x + gap, y - fall + gap + cell * squash, cell - gap * 2 + .5, cell * (1 - squash) - gap * 2 + .5);
    }
  }
}

function mark(cx, cy, size) {
  ctx.save();
  ctx.shadowColor = 'rgba(184,255,61,.45)';
  ctx.shadowBlur = size * .45;
  ctx.fillStyle = ACCENT;
  roundRect(cx - size / 2, cy - size / 2, size, size, size * .28);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = INK;
  triangle(cx + size * .03, cy, size * .46 / 24);
  ctx.fill();
}

function burst(t, cx, cy, size) {
  var p = span(t, SNAP, SNAP + 620);
  if (p <= 0 || p >= 1) return;
  var e = outCubic(p);
  for (var i = 0; i < 46; i++) {
    var angle = noise(i + 7) * Math.PI * 2;
    var reach = size * .55 + e * size * (.5 + noise(i + 101) * 1.5);
    var s = size * .075 * (1 - p) * (.5 + noise(i + 33));
    ctx.fillStyle = noise(i + 5) > .75 ? TEXT : ACCENT;
    ctx.fillRect(cx + Math.cos(angle) * reach - s / 2, cy + Math.sin(angle) * reach + p * p * size * .6 - s / 2, s, s);
  }
  ctx.strokeStyle = 'rgba(184,255,61,' + (1 - p) * .8 + ')';
  ctx.lineWidth = 3 * (1 - p) + .5;
  var ring = size * (1 + e * 1.3);
  roundRect(cx - ring / 2, cy - ring / 2, ring, ring, ring * .28);
  ctx.stroke();
}

function word(t, x, cy, fontSize) {
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.beginPath();
  ctx.rect(x - 4, cy - fontSize * .72, W, fontSize * 1.44); // letters rise from behind this slot
  ctx.clip();
  var text = 'MiniPlay';
  for (var i = 0; i < text.length; i++) {
    var p = span(t, WORD + i * 48, WORD + i * 48 + 380);
    if (p > 0) {
      ctx.fillStyle = i < 4 ? TEXT : ACCENT;
      ctx.fillText(text[i], x + ctx.measureText(text.slice(0, i)).width, cy + (1 - outBack(p)) * fontSize * 1.1);
    }
  }
  ctx.restore();
}

function draw(t) {
  ctx.clearRect(0, 0, W, H);
  if (t >= END) return;

  var size = Math.max(64, Math.min(150, W * .17));
  var fontSize = size * .74, gap = size * .22;
  ctx.font = '850 ' + fontSize + 'px ' + FONT;
  var wordWidth = ctx.measureText('MiniPlay').width;
  var fit = Math.min(1, (W - 32) / (size + gap + wordWidth));
  size *= fit; fontSize *= fit; gap *= fit; wordWidth *= fit;
  ctx.font = '850 ' + fontSize + 'px ' + FONT;

  var slide = inOut(span(t, SNAP + 90, SNAP + 560));
  var cy = H / 2;
  var cx = W / 2 - slide * (gap + wordWidth) / 2;
  var exit = span(t, EXIT, END);

  backdrop(t);

  // The mark returns to centre as the reveal starts, so the opening grows from the middle.
  var home = inOut(span(t, EXIT, EXIT + 220));
  var mx = cx + (W / 2 - cx) * home;

  if (t < SNAP) {
    blocks(t, mx, cy, size);
  } else {
    var punch = 1 + .16 * Math.sin(span(t, SNAP, SNAP + 260) * Math.PI);
    ctx.globalAlpha = 1 - span(t, EXIT + 80, EXIT + 300);
    mark(mx, cy, size * punch);
    ctx.globalAlpha = 1 - span(t, EXIT, EXIT + 160);
    word(t, cx + size / 2 + gap, cy, fontSize);
    ctx.globalAlpha = 1;
    burst(t, mx, cy, size);
  }

  if (exit > 0) {
    // Cut the play triangle out of the overlay and scale it past the screen edges.
    var base = size * .46 / 24;
    var tx = mx + size * .03 * (1 - home);
    var full = Math.hypot(W, H) / (4.333 * base);
    var unit = base * Math.pow(full, Math.pow(exit, 1.6));
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    triangle(tx, cy, unit);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(184,255,61,' + (1 - exit) + ')';
    ctx.lineWidth = 4;
    triangle(tx, cy, unit);
    ctx.stroke();
  }
}
return { end: END, skipTo: EXIT, draw: function (t) { W = I.W; H = I.H; draw(t); } };
  };
  variants.arcade = function (I) {
var ctx = I.ctx;
var ACCENT = '#b8ff3d', BG = '#07090c', TEXT = '#f2f5f9', AMBER = '#ffb24a';
var GLYPHS = {
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  I: ['111', '010', '010', '010', '010', '010', '111'],
  N: ['10001', '11001', '11001', '10101', '10011', '10011', '10001'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100']
};

var BRICKS = [], COLS = 0;
'MINIPLAY'.split('').forEach(function (letter, index) {
  GLYPHS[letter].forEach(function (line, row) {
    for (var col = 0; col < line.length; col++) {
      if (line[col] === '1') BRICKS.push({ x: COLS + col, y: row, color: index < 4 ? TEXT : ACCENT });
    }
  });
  COLS += GLYPHS[letter][0].length + 1;
});
COLS -= 1;

var SERVE = 1150, WALL = 1500, HIT = 1850, END = 3050; // milliseconds

var W = 0, H = 0, start = 0, frame = 0;

function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function span(t, from, to) { return clamp((t - from) / (to - from)); }
function lerp(a, b, p) { return a + (b - a) * p; }
function outCubic(p) { return 1 - Math.pow(1 - p, 3); }
function noise(n) { var x = Math.sin(n * 91.73) * 43758.5453; return x - Math.floor(x); }


function layout() {
  var cell = Math.min(20, (W - 40) / COLS);
  return { cell: cell, left: (W - cell * COLS) / 2, top: H * .4 - cell * 3.5 };
}

function ballAt(t, l) {
  var r = l.cell * .55, floor = H * .82 - r;
  var from = { x: W * .3, y: floor };
  var wall = { x: W - r - 6, y: H * .66 };
  var hit = { x: W / 2, y: l.top + l.cell * 7 + r };
  if (t < SERVE) return { x: from.x, y: from.y, r: r };
  var a = t < WALL ? from : wall, b = t < WALL ? wall : hit;
  var p = t < WALL ? span(t, SERVE, WALL) : span(t, WALL, HIT);
  return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), r: r };
}

// Opaque screen before the impact; afterwards square tiles shrink away in a ring from the hit point.
function screen(t, hitY) {
  ctx.fillStyle = BG;
  if (t < HIT) { ctx.fillRect(0, 0, W, H); return; }
  var tile = 54;
  var far = Math.hypot(W / 2, Math.max(hitY, H - hitY)) + tile;
  for (var x = 0; x < W; x += tile) {
    for (var y = 0; y < H; y += tile) {
      var d = Math.hypot(x + tile / 2 - W / 2, y + tile / 2 - hitY);
      var begin = HIT + 90 + (d / far) * 620;
      var p = span(t, begin, begin + 360);
      if (p >= 1) continue;
      var s = (tile + 1) * (1 - p);
      ctx.fillStyle = p > 0 ? '#131c0a' : BG;
      ctx.fillRect(x + (tile - s) / 2, y + (tile - s) / 2, s, s);
    }
  }
}

function bricks(t, l, hitY) {
  var c = l.cell;
  for (var i = 0; i < BRICKS.length; i++) {
    var b = BRICKS[i];
    var x = l.left + b.x * c + c / 2, y = l.top + b.y * c + c / 2;
    var angle = 0, size = c * .88, alpha = 1;
    if (t < HIT) {
      // Rows slide in from alternating sides, bottom row first.
      var delay = 330 + (6 - b.y) * 65 + (b.y % 2 ? b.x : COLS - b.x) * 4;
      var p = span(t, delay, delay + 300);
      if (p <= 0) continue;
      x += (1 - outCubic(p)) * (b.y % 2 ? -W : W);
    } else {
      var s = (t - HIT) / 1000;
      var dx = x - W / 2, dy = y - (hitY + c * 2);
      var reach = Math.hypot(dx, dy) || 1;
      var speed = (260 + noise(i) * 520) / (1 + reach / (c * 22));
      x += dx / reach * speed * s + (noise(i + 9) - .5) * 160 * s;
      y += dy / reach * speed * s + 900 * s * s;
      angle = (noise(i + 4) - .5) * 14 * s;
      size *= 1 + noise(i + 21) * 1.4 * s; // some pieces tumble toward the viewer
      alpha = 1 - span(t, HIT + 650, HIT + 1100);
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = b.color;
    ctx.fillRect(-size / 2, -size / 2, size, size);
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.fillRect(-size / 2, size / 2 - size * .18, size, size * .18);
    ctx.restore();
  }
}

function paddleAndBall(t, l) {
  if (t < 850 || t >= HIT) return;
  var c = l.cell, w = c * 7, h = c * .7;
  var rise = outCubic(span(t, 850, 1080));
  var x = lerp(W * .3, W * .5, span(t, SERVE + 60, WALL + 100));
  ctx.fillStyle = ACCENT;
  ctx.fillRect(x - w / 2, H * .82 + (1 - rise) * H * .25, w, h);
  if (t < 980) return;
  for (var k = 7; k >= 0; k--) {
    var ball = ballAt(t - k * 16, l);
    ctx.globalAlpha = k ? .45 * (1 - k / 8) : 1;
    ctx.fillStyle = AMBER;
    var r = ball.r * (1 - k * .06);
    ctx.fillRect(ball.x - r, ball.y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
}

function impact(t, hitY) {
  var p = span(t, HIT, HIT + 420);
  if (p <= 0 || p >= 1) return;
  ctx.strokeStyle = 'rgba(255,178,74,' + (1 - p) + ')';
  ctx.lineWidth = 14 * (1 - p) + 1;
  var s = 30 + outCubic(p) * Math.max(W, H) * .9;
  ctx.strokeRect(W / 2 - s / 2, hitY - s / 2, s, s);
  ctx.fillStyle = 'rgba(255,255,255,' + .55 * Math.pow(1 - p, 3) + ')';
  ctx.fillRect(0, 0, W, H);
}

// Old-television switch-on: a bright line stretches across, then opens vertically.
function powerOn(t) {
  if (t >= 360) return;
  var wide = outCubic(span(t, 0, 160)), tall = outCubic(span(t, 160, 360));
  var w = W * wide, h = 3 + (H - 3) * tall;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, (H - h) / 2);
  ctx.fillRect(0, (H + h) / 2, W, (H - h) / 2);
  ctx.fillRect(0, (H - h) / 2, (W - w) / 2, h);
  ctx.fillRect((W + w) / 2, (H - h) / 2, (W - w) / 2, h);
  ctx.fillStyle = 'rgba(222,255,170,' + (1 - tall) + ')';
  ctx.fillRect((W - w) / 2, (H - h) / 2, w, h);
}

function draw(t) {
  ctx.clearRect(0, 0, W, H);
  if (t >= END) return;
  var l = layout();
  var hitY = l.top + l.cell * 7;

  ctx.save();
  var shake = t >= HIT ? 16 * (1 - span(t, HIT, HIT + 340)) : 0;
  screen(t, hitY);
  ctx.translate(Math.sin(t * .31) * shake, Math.cos(t * .43) * shake);
  bricks(t, l, hitY);
  paddleAndBall(t, l);
  ctx.restore();

  impact(t, hitY);

  // Scanlines, only where the overlay is still painted.
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  for (var y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1.5);
  ctx.restore();

  powerOn(t);
}
return { end: END, skipTo: HIT, draw: function (t) { W = I.W; H = I.H; draw(t); } };
  };
  variants.snake = function (I) {
var ctx = I.ctx;
var RUN = 750, DONE = 3200, END = 3300;

// A serpentine route in five bands. The middle band goes first and runs through the title.
function route() {
  var W = I.W, band = I.H / 5, L = -80, R = W + 80;
  function y(k) { return (k + .5) * band; }
  var points = [[L, y(2)], [R, y(2)], [R, y(1)], [L, y(1)], [L, y(0)], [R, y(0)], [R, y(3)], [L, y(3)], [L, y(4)], [R + 500, y(4)]];
  var total = 0, lengths = [0];
  for (var i = 1; i < points.length; i++) {
    total += Math.abs(points[i][0] - points[i - 1][0]) + Math.abs(points[i][1] - points[i - 1][1]);
    lengths.push(total);
  }
  return { points: points, lengths: lengths, total: total, band: band };
}

function pointAt(r, d) {
  var i = 1;
  while (i < r.points.length - 1 && r.lengths[i] < d) i++;
  var p = I.clamp((d - r.lengths[i - 1]) / (r.lengths[i] - r.lengths[i - 1]));
  return [I.lerp(r.points[i - 1][0], r.points[i][0], p), I.lerp(r.points[i - 1][1], r.points[i][1], p)];
}

function draw(t) {
  var W = I.W, H = I.H, r = route();
  var c = Math.min(20, (W - 40) / I.cols), left = (W - c * I.cols) / 2, top = H / 2 - c * 3.5;
  var d = r.total * Math.pow(I.span(t, RUN, DONE), 1.35);

  ctx.fillStyle = '#07090c';
  ctx.fillRect(0, 0, W, H);

  // The screen is cleared wherever the head has been.
  if (d > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = r.band + 2;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(r.points[0][0], r.points[0][1]);
    for (var i = 1; i < r.points.length && r.lengths[i - 1] < d; i++) {
      var end = pointAt(r, Math.min(d, r.lengths[i]));
      ctx.lineTo(end[0], end[1]);
    }
    ctx.stroke();
    ctx.restore();
  }

  var headX = r.points[0][0] + d, firstPass = d <= r.lengths[1];
  var eaten = 0;
  I.bricks.forEach(function (b, n) {
    var x = left + b.x * c, y = top + b.y * c;
    if (!firstPass || headX >= x) { if (b.y === 3 || b.y === 0) eaten++; return; }
    var pop = I.outCubic(I.span(t, 60 + b.letter * 55 + b.y * 18, 280 + b.letter * 55 + b.y * 18));
    var s = c * .88 * pop;
    ctx.fillStyle = b.letter < 4 ? '#f2f5f9' : '#b8ff3d';
    ctx.fillRect(x + (c - s) / 2, y + (c - s) / 2, s, s);
  });

  if (t < 450) return;
  var size = c * 2.1, gap = c * 2.2;
  var count = 7 + Math.floor(eaten / 3);
  var lead = d + Math.min(1, I.span(t, 450, RUN)) * 150;
  for (var k = count - 1; k >= 0; k--) {
    var pos = pointAt(r, Math.max(0, lead - k * gap));
    var s = size * (1 - k / count * .35);
    ctx.fillStyle = k === 0 ? '#d9ff8a' : (k % 2 ? '#5f9e12' : '#7cc41c');
    ctx.fillRect(pos[0] - s / 2, pos[1] - s / 2, s, s);
    if (k === 0) {
      var ahead = pointAt(r, lead + 4);
      var dir = ahead[0] >= pos[0] ? 1 : -1;
      ctx.fillStyle = '#0a1000';
      ctx.fillRect(pos[0] + dir * s * .18 - s * .08, pos[1] - s * .26, s * .16, s * .16);
      ctx.fillRect(pos[0] + dir * s * .18 - s * .08, pos[1] + s * .12, s * .16, s * .16);
    }
  }
}
return { end: END, skipTo: 2300, draw: draw };
  };
  variants.tetris = function (I) {
var ctx = I.ctx;
var TITLE = 1700, FLASH = 2650, CLEAR = 2850, END = 3950;
var CELL = 40;
var SHAPES = [
  [[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [0, 1], [0, 2], [0, 3]],
  [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [1, -1]], [[0, 0], [0, 1], [0, 2], [1, 2]],
  [[0, 0], [1, 0], [2, 0], [2, -1]], [[0, 0], [1, 0], [1, -1], [2, -1]],
  [[0, 0], [1, 0], [1, 1], [2, 1]]
];
var COLORS = ['#4fd8ff', '#4f84ff', '#ffb24a', '#ffe14a', '#6ee05a', '#b36bff', '#ff5d6c'];
var cache = null;

// Tile the whole screen with tetromino shapes, working up from the bottom row.
function board() {
  var cols = Math.ceil(I.W / CELL), rows = Math.ceil(I.H / CELL), key = cols + 'x' + rows;
  if (cache && cache.key === key) return cache;
  var used = {}, pieces = [], seed = 1;
  for (var row = rows - 1; row >= 0; row--) {
    for (var col = 0; col < cols; col++) {
      if (used[col + ',' + row]) continue;
      var cells = null, from = Math.floor(I.noise(seed++) * SHAPES.length);
      for (var k = 0; k < SHAPES.length && !cells; k++) {
        var shape = SHAPES[(from + k) % SHAPES.length];
        var fit = shape.map(function (o) { return [col + o[0], row - o[1]]; });
        if (fit.every(function (p) { return p[0] >= 0 && p[0] < cols && p[1] >= 0 && p[1] < rows && !used[p[0] + ',' + p[1]]; })) cells = fit;
      }
      cells = cells || [[col, row]];
      cells.forEach(function (p) { used[p[0] + ',' + p[1]] = true; });
      var delay = (rows - 1 - row) / rows * 1050 + I.noise(seed++) * 220;
      pieces.push({ cells: cells, delay: delay, color: COLORS[Math.floor(I.noise(seed++) * COLORS.length)] });
    }
  }
  cache = { key: key, cols: cols, rows: rows, pieces: pieces };
  return cache;
}

function block(x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, CELL, CELL);
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.fillRect(x + 2, y + 2, CELL - 4, 5);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.fillRect(x + 2, y + CELL - 8, CELL - 4, 6);
  ctx.strokeStyle = 'rgba(0,0,0,.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, CELL - 2, CELL - 2);
}

// 0 while the row is intact, 1 once it has been cleared. Bottom rows go first.
function cleared(t, row, rows) {
  var begin = CLEAR + (rows - 1 - row) / rows * 780;
  return I.span(t, begin, begin + 260);
}

function draw(t) {
  var W = I.W, H = I.H, b = board();

  // Backdrop and stack are removed row by row.
  for (var row = 0; row < b.rows; row++) {
    var p = cleared(t, row, b.rows);
    if (p >= 1) continue;
    ctx.fillStyle = '#07090c';
    ctx.fillRect(0, row * CELL, W, CELL + .5);
  }
  b.pieces.forEach(function (piece) {
    var fall = I.span(t, piece.delay, piece.delay + 330);
    if (fall <= 0) return;
    var offset = (1 - fall * fall) * H;
    offset = Math.ceil(offset / (CELL / 2)) * (CELL / 2); // fall in steps, like the game
    piece.cells.forEach(function (cell) {
      if (cleared(t, cell[1], b.rows) <= 0) block(cell[0] * CELL, cell[1] * CELL - offset, piece.color);
    });
  });
  for (var r = 0; r < b.rows; r++) {
    var q = cleared(t, r, b.rows);
    if (q <= 0 || q >= 1) continue;
    var half = W / 2 * (1 - I.outCubic(q));
    ctx.fillStyle = '#fff';
    ctx.fillRect(W / 2 - half, r * CELL + CELL * q / 2, half * 2, CELL * (1 - q));
  }

  var c = Math.min(20, (W - 40) / I.cols), left = (W - c * I.cols) / 2, top = H / 2 - c * 3.5;
  var plate = I.outCubic(I.span(t, TITLE - 150, TITLE + 100)) * (1 - I.span(t, CLEAR + 200, CLEAR + 520));
  if (plate > 0) {
    var h = c * 11 * plate;
    ctx.fillStyle = 'rgba(7,9,12,.94)';
    ctx.fillRect(0, H / 2 - h / 2, W, h);
    I.bricks.forEach(function (brick) {
      var drop = I.span(t, TITLE + brick.letter * 70, TITLE + 260 + brick.letter * 70);
      if (drop <= 0) return;
      ctx.globalAlpha = plate;
      ctx.fillStyle = brick.letter < 4 ? '#f2f5f9' : '#b8ff3d';
      var lift = Math.ceil((1 - drop) * 6) * c;
      ctx.fillRect(left + brick.x * c, top + brick.y * c - lift, c * .9, c * .9);
      ctx.globalAlpha = 1;
    });
  }

  var flash = I.span(t, FLASH, CLEAR);
  if (flash > 0 && flash < 1 && Math.floor(flash * 6) % 2 === 0) {
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.fillRect(0, 0, W, H);
  }
}
return { end: END, skipTo: FLASH, draw: draw };
  };
  variants.legendary = function (I) {
var ctx = I.ctx;
var SLAM = 1250, STEP = 105, HIT = 3350, BREAK = 3850, END = 5700;
// Warning strikes before the main one; x and y are fractions of the screen.
var STRIKES = [{ at: 2650, x: .2, y: .27, power: 6 }, { at: 3000, x: .78, y: .71, power: 9 }];
var shot = document.createElement('canvas'), shotKey = '', webKey = '', pane = null;

function title() {
  var c = Math.min(22, (I.W - 40) / I.cols);
  return { c: c, left: (I.W - c * I.cols) / 2, top: I.H / 2 - c * 3.5 };
}

// Everything on screen before the glass breaks, drawn into any context.
function scene(g, t) {
  var W = I.W, H = I.H, cx = W / 2, cy = H / 2, far = Math.hypot(cx, cy);
  g.fillStyle = '#060409';
  g.fillRect(0, 0, W, H);

  var lit = I.span(t, SLAM, SLAM + 900);
  var glow = g.createRadialGradient(cx, cy, 0, cx, cy, far);
  glow.addColorStop(0, 'rgba(255,190,50,' + (.1 + .3 * lit) + ')');
  glow.addColorStop(1, 'rgba(255,120,0,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  // Slowly turning rays behind the title.
  g.save();
  g.translate(cx, cy);
  g.rotate(t / 2600);
  g.fillStyle = 'rgba(255,200,70,' + .09 * lit + ')';
  for (var r = 0; r < 14; r++) {
    g.rotate(Math.PI * 2 / 14);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(far * 1.2, -far * .09);
    g.lineTo(far * 1.2, far * .09);
    g.fill();
  }
  g.restore();

  // Warp-speed stars.
  var travel = t < SLAM ? Math.pow(t / SLAM, 2.4) * 2.2 : 2.2 + (t - SLAM) / 5000;
  var stretch = .02 + .22 * I.span(t, 300, SLAM) * (1 - I.span(t, SLAM, SLAM + 350));
  g.lineCap = 'round';
  for (var i = 0; i < 220; i++) {
    var angle = I.noise(i) * Math.PI * 2;
    var depth = (I.noise(i + 300) + travel) % 1;
    var near = depth * depth, tail = Math.max(0, depth - stretch);
    g.strokeStyle = 'rgba(255,' + (200 + Math.floor(55 * I.noise(i + 7))) + ',150,' + Math.min(1, depth * 1.5) + ')';
    g.lineWidth = .5 + depth * 2.2;
    g.beginPath();
    g.moveTo(cx + Math.cos(angle) * far * tail * tail, cy + Math.sin(angle) * far * tail * tail);
    g.lineTo(cx + Math.cos(angle) * far * near, cy + Math.sin(angle) * far * near);
    g.stroke();
  }

  var l = title(), c = l.c;
  var shine = l.left - 200 + I.span(t, 2250, 2800) * (c * I.cols + 400);
  I.bricks.forEach(function (b) {
    var hit = SLAM + b.letter * STEP;
    var p = I.span(t, hit - 170, hit);
    if (p <= 0) return;
    var zoom = 1 + Math.pow(1 - p, 2) * 5;
    var x = cx + (l.left + b.x * c + c / 2 - cx) * zoom, y = cy + (l.top + b.y * c + c / 2 - cy) * zoom;
    var s = c * .92 * zoom;
    var white = Math.max(1 - I.span(t, hit, hit + 200), t > 2250 ? Math.max(0, 1 - Math.abs(x - y * .35 + 100 - shine) / 60) : 0);
    g.globalAlpha = p;
    g.fillStyle = 'rgb(255,' + Math.round(I.lerp(232 - b.y * 22, 255, white)) + ',' + Math.round(I.lerp(110 - b.y * 14, 255, white)) + ')';
    g.fillRect(x - s / 2, y - s / 2, s, s);
    g.fillStyle = 'rgba(120,60,0,.45)';
    g.fillRect(x - s / 2, y + s / 2 - s * .2, s, s * .2);
    g.globalAlpha = 1;
  });

  // Sparks as each letter lands, then falling confetti.
  for (var n = 0; n < 8; n++) {
    var age = I.span(t, SLAM + n * STEP, SLAM + n * STEP + 450);
    if (age <= 0 || age >= 1) continue;
    var lx = l.left + (n + .5) / 8 * c * I.cols;
    for (var k = 0; k < 16; k++) {
      var a = I.noise(n * 20 + k) * Math.PI * 2, reach = I.outCubic(age) * (60 + 130 * I.noise(n * 20 + k + 5));
      g.fillStyle = 'rgba(255,220,120,' + (1 - age) + ')';
      g.fillRect(lx + Math.cos(a) * reach, cy + Math.sin(a) * reach, 5, 5);
    }
  }
  var party = I.span(t, SLAM + 8 * STEP, SLAM + 8 * STEP + 200);
  if (party > 0) {
    var colors = ['#ffd34a', '#fff3c4', '#ff8a3d', '#b8ff3d'];
    for (var f = 0; f < 90; f++) {
      var s = (t - SLAM - 8 * STEP) / 1000;
      var fx = I.noise(f + 50) * W + Math.sin(s * 4 + f) * 18;
      var fy = -40 - I.noise(f + 60) * H * .8 + s * (260 + 260 * I.noise(f + 70));
      g.save();
      g.translate(fx, fy);
      g.rotate(s * 6 + f);
      g.fillStyle = colors[f % 4];
      g.fillRect(-4, -2, 9, 5);
      g.restore();
    }
  }
}

// The pane is a web of shared points around the main impact: spokes crossed by rings.
// Neighbouring shards use the same points, so the pieces fit together exactly.
function web() {
  var key = I.W + 'x' + I.H;
  if (webKey === key) return pane;
  var cx = I.W / 2, cy = I.H / 2, far = Math.hypot(cx, cy);
  var RADII = [0, .06, .12, .21, .34, .53, .79, 1.18], SPOKES = 18;
  var points = RADII.map(function (radius, ring) {
    var row = [];
    for (var s = 0; s < SPOKES; s++) {
      var a = (s + (I.noise(s + 5) - .5) * .5 + (I.noise(ring * 17 + s) - .5) * .22) / SPOKES * Math.PI * 2;
      var jitter = ring === RADII.length - 1 ? 1 : .86 + I.noise(ring * 31 + s) * .28;
      row.push([cx + Math.cos(a) * radius * far * jitter, cy + Math.sin(a) * radius * far * jitter]);
    }
    return row;
  });
  var shards = [], lines = [];
  function shard(corners, ring) {
    var xs = corners.map(function (p) { return p[0]; }), ys = corners.map(function (p) { return p[1]; });
    var sum = function (total, v) { return total + v; };
    shards.push({
      points: corners, ring: ring,
      x: xs.reduce(sum, 0) / xs.length, y: ys.reduce(sum, 0) / ys.length,
      left: Math.min.apply(null, xs), right: Math.max.apply(null, xs),
      top: Math.min.apply(null, ys), bottom: Math.max.apply(null, ys)
    });
  }
  for (var ring = 0; ring < RADII.length - 1; ring++) {
    for (var s = 0; s < SPOKES; s++) {
      var n = (s + 1) % SPOKES;
      var a = points[ring][s], b = points[ring + 1][s], c = points[ring + 1][n], d = points[ring][n];
      lines.push({ from: a, to: b, at: RADII[ring] * far, span: (RADII[ring + 1] - RADII[ring]) * far, width: 2.6 - ring * .27 });
      if (ring === 0) { shard([a, b, c], ring); continue; }
      lines.push({ from: a, to: d, at: RADII[ring] * far, span: 1, width: 1.8 - ring * .18 });
      if (I.noise(ring * 53 + s) > .55) {
        shard([a, b, c], ring);
        shard([a, c, d], ring);
        lines.push({ from: a, to: c, at: RADII[ring] * far, span: (RADII[ring + 1] - RADII[ring]) * far, width: .8 });
      } else {
        shard([a, b, c, d], ring);
      }
    }
  }
  webKey = key;
  pane = { shards: shards, lines: lines, far: far };
  return pane;
}

function outline(g, points) {
  g.beginPath();
  g.moveTo(points[0][0], points[0][1]);
  for (var i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
  g.closePath();
}

// A crack is a shadow with a bright edge beside it.
function crackLine(g, x1, y1, x2, y2, width) {
  g.lineWidth = width + 1.2;
  g.strokeStyle = 'rgba(0,0,0,.55)';
  g.beginPath();
  g.moveTo(x1 + 1.5, y1 + 1.5);
  g.lineTo(x2 + 1.5, y2 + 1.5);
  g.stroke();
  g.lineWidth = width;
  g.strokeStyle = 'rgba(235,248,255,.9)';
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

// The two warning strikes: small star-shaped fractures away from the centre.
function chips(g, t) {
  var size = Math.min(I.W, I.H);
  STRIKES.forEach(function (strike, k) {
    var grow = I.outCubic(I.span(t, strike.at, strike.at + 190));
    if (grow <= 0) return;
    var x = I.W * strike.x, y = I.H * strike.y;
    var rings = [[], []];
    for (var i = 0; i < 11; i++) {
      var a = (i + I.noise(k * 40 + i) * .6) / 11 * Math.PI * 2;
      var reach = size * (.1 + I.noise(k * 40 + i + 20) * .2) * grow;
      var bend = a + (I.noise(k * 40 + i + 7) - .5) * .5;
      var mx = x + Math.cos(bend) * reach * .5, my = y + Math.sin(bend) * reach * .5;
      crackLine(g, x, y, mx, my, 1.6);
      crackLine(g, mx, my, x + Math.cos(a) * reach, y + Math.sin(a) * reach, .8);
      rings[0].push([x + Math.cos(bend) * reach * .22, y + Math.sin(bend) * reach * .22]);
      rings[1].push([mx, my]);
    }
    rings.forEach(function (ring) {
      for (var j = 0; j < ring.length; j++) {
        if (I.noise(k * 9 + j) < .25) continue;
        var next = ring[(j + 1) % ring.length];
        crackLine(g, ring[j][0], ring[j][1], next[0], next[1], .7);
      }
    });
  });
}

// Cracks racing out from the main impact.
function fracture(g, t) {
  var w = web();
  var reach = I.outCubic(I.span(t, HIT, HIT + 260)) * w.far * 1.2;
  if (reach <= 0) return;
  w.lines.forEach(function (line) {
    var p = I.clamp((reach - line.at) / line.span);
    if (p <= 0) return;
    crackLine(g, line.from[0], line.from[1], I.lerp(line.from[0], line.to[0], p), I.lerp(line.from[1], line.to[1], p),
      Math.max(.6, line.width));
  });
}

// The picture on the glass, captured once at the moment of the main impact.
function snapshot(dpr) {
  var key = I.W + 'x' + I.H + '@' + dpr;
  if (shotKey === key) return;
  shot.width = Math.round(I.W * dpr);
  shot.height = Math.round(I.H * dpr);
  var g = shot.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  scene(g, HIT);
  chips(g, HIT);
  shotKey = key;
}

function piece(shard, dpr) {
  var x = Math.max(0, Math.floor(shard.left)), y = Math.max(0, Math.floor(shard.top));
  var w = Math.min(I.W, Math.ceil(shard.right)) - x, h = Math.min(I.H, Math.ceil(shard.bottom)) - y;
  if (w <= 0 || h <= 0) return;
  ctx.drawImage(shot, x * dpr, y * dpr, w * dpr, h * dpr, x, y, w, h);
}

// Time after the break, running in slow motion at first and then at full speed.
function slowed(ms) {
  return ms < 550 ? ms * .3 : 165 + (ms - 550) * 1.25;
}

function fly(t, dpr) {
  var cx = I.W / 2, cy = I.H / 2, w = web();
  var fade = 1 - I.span(t, END - 450, END);
  // Outer pieces first, so the ones nearest the viewer land on top.
  for (var i = w.shards.length - 1; i >= 0; i--) {
    var s = w.shards[i];
    var age = Math.max(0, slowed(t - BREAK) - s.ring * 26) / 1000;
    var dx = s.x - cx, dy = s.y - cy, dist = Math.hypot(dx, dy) || 1;
    var push = age * (150 + I.noise(i) * 260) + age * age * (500 + I.noise(i + 3) * 900);
    var lift = 1 - s.ring / 8;
    var grow = 1 + age * age * (.25 + lift * lift * 2.2 * I.noise(i + 9));
    var axis = I.noise(i + 12) * Math.PI;
    var turn = Math.cos(age * (3 + I.noise(i + 15) * 7));
    var settle = Math.min(1, age * 8);

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(s.x + dx / dist * push + s.settleX * (1 - settle),
      s.y + dy / dist * push + age * age * 900 + s.settleY * (1 - settle));
    ctx.rotate((I.noise(i + 4) - .5) * age * 4);
    ctx.scale(grow, grow);
    ctx.rotate(axis);
    ctx.scale(1, Math.abs(turn) < .06 ? .06 : turn);
    ctx.rotate(-axis);
    ctx.translate(-s.x, -s.y);

    // Thickness: the far face peeks out behind the near one.
    var depth = Math.min(1, age * 5) * 5;
    ctx.translate(depth, depth);
    outline(ctx, s.points);
    ctx.fillStyle = 'rgba(150,215,235,.55)';
    ctx.fill();
    ctx.translate(-depth, -depth);

    outline(ctx, s.points);
    ctx.save();
    ctx.clip();
    if (turn > 0) piece(s, dpr);
    else {
      ctx.fillStyle = 'rgba(120,175,200,.5)';
      ctx.fill();
    }
    var glint = Math.pow(Math.max(0, Math.sin(age * (5 + I.noise(i + 21) * 6) + I.noise(i + 22) * 6)), 6) * Math.min(1, age * 4);
    ctx.fillStyle = 'rgba(255,255,255,' + glint * .75 + ')';
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(225,246,255,.85)';
    ctx.lineWidth = 1.2 / grow;
    ctx.stroke();
    ctx.restore();
  }
}

// Splinters and glitter thrown out by the break.
function dust(t) {
  var age = slowed(t - BREAK) / 1000;
  if (age <= 0) return;
  var cx = I.W / 2, cy = I.H / 2;
  ctx.save();
  ctx.globalAlpha = 1 - I.span(t, END - 600, END - 100);
  for (var i = 0; i < 190; i++) {
    var a = I.noise(i + 600) * Math.PI * 2, speed = 120 + Math.pow(I.noise(i + 700), 2) * 1100;
    var x = cx + Math.cos(a) * (speed * age + I.noise(i + 800) * 60);
    var y = cy + Math.sin(a) * (speed * age + I.noise(i + 900) * 60) + age * age * 750;
    var size = 2 + I.noise(i + 950) * 7, spin = age * 9 + i;
    ctx.fillStyle = Math.sin(age * 14 + i * 2) > .6 ? '#ffffff' : (i % 3 ? '#bfe8f5' : '#ffd98a');
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(spin) * size, y + Math.sin(spin) * size);
    ctx.lineTo(x + Math.cos(spin + 2.4) * size * .5, y + Math.sin(spin + 2.4) * size * .5);
    ctx.lineTo(x + Math.cos(spin + 4) * size * .8, y + Math.sin(spin + 4) * size * .8);
    ctx.fill();
  }
  ctx.restore();
}

function shockwave(t) {
  var p = I.span(t, BREAK, BREAK + 600);
  if (p <= 0 || p >= 1) return;
  ctx.strokeStyle = 'rgba(255,240,200,' + (1 - p) * .8 + ')';
  ctx.lineWidth = 26 * (1 - p) + 1;
  ctx.beginPath();
  ctx.arc(I.W / 2, I.H / 2, I.outCubic(p) * web().far * 1.1, 0, Math.PI * 2);
  ctx.stroke();
}

function shaking(t) {
  var amount = 0;
  for (var n = 0; n < 8; n++) {
    var since = t - (SLAM + n * STEP);
    if (since >= 0 && since < 130) amount = 9 * (1 - since / 130);
  }
  STRIKES.concat([{ at: HIT, power: 20 }]).forEach(function (strike) {
    var after = t - strike.at;
    if (after >= 0 && after < 240) amount = strike.power * (1 - after / 240);
  });
  return [Math.sin(t * .37) * amount, Math.cos(t * .53) * amount];
}

function draw(t) {
  var W = I.W, H = I.H, dpr = ctx.canvas.width / W;

  if (t < BREAK) {
    var shake = shaking(t);
    ctx.fillStyle = '#060409';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(shake[0], shake[1]);
    if (t < HIT) {
      scene(ctx, t);
      chips(ctx, t);
    } else {
      // Time stops. The broken pieces shift apart a little before they fall.
      snapshot(dpr);
      var loosen = I.outCubic(I.span(t, HIT, BREAK));
      web().shards.forEach(function (s, i) {
        var near = 1 - s.ring / 8;
        s.settleX = (I.noise(i + 41) - .5) * 14 * near * loosen;
        s.settleY = (I.noise(i + 43) - .5) * 14 * near * loosen;
        ctx.save();
        ctx.translate(s.settleX, s.settleY);
        outline(ctx, s.points);
        ctx.clip();
        piece(s, dpr);
        ctx.fillStyle = 'rgba(255,255,255,' + I.noise(i + 47) * .16 * loosen + ')';
        ctx.fill();
        ctx.restore();
      });
      fracture(ctx, t);
    }
    ctx.restore();
  } else {
    snapshot(dpr);
    web().shards.forEach(function (s) { // set even when the intro was skipped past the crack
      s.settleX = s.settleX || 0;
      s.settleY = s.settleY || 0;
    });
    fly(t, dpr);
    shockwave(t);
    dust(t);
  }

  // One soft flash for the main impact and one for the break.
  var flash = Math.max(t >= HIT ? .45 * (1 - I.span(t, HIT, HIT + 220)) : 0,
    t >= BREAK ? .7 * (1 - I.span(t, BREAK, BREAK + 300)) : 0);
  if (flash > 0) {
    ctx.fillStyle = 'rgba(255,245,215,' + flash + ')';
    ctx.fillRect(0, 0, W, H);
  }
}
return { end: END, skipTo: HIT, draw: draw };
  };

  // Size and position of the pixel title, shared by the variants below.
  function titleBox(I, middle) {
    var c = Math.min(20, (I.W - 40) / I.cols);
    return { c: c, left: (I.W - c * I.cols) / 2, top: I.H * middle - c * 3.5 };
  }

  variants.pong = function (I) {
    var ctx = I.ctx;
    var SPLIT = 2400, END = 3250;

    function scene(t) {
      var W = I.W, H = I.H, l = titleBox(I, .5), c = l.c;
      var pw = Math.max(8, W * .012), ph = Math.max(60, H * .18), inset = Math.max(16, W * .04);
      var left = inset + pw + 7, right = W - inset - pw - 7;
      // [time, x, y]: the rally speeds up until the right paddle misses.
      var path = [[200, W / 2, H * .5], [700, right, H * .22], [1150, left, H * .78],
        [1550, right, H * .74], [1900, left, H * .24], [2300, W + 80, H * .7]];

      ctx.fillStyle = '#07090c';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#232a35';
      for (var y = 8; y < H; y += 34) ctx.fillRect(W / 2 - 3, y, 6, 18);

      var shown = I.span(t, 300, 1900) * (I.cols + 1);
      I.bricks.forEach(function (b) {
        if (b.x > shown) return;
        ctx.fillStyle = b.letter < 4 ? '#f2f5f9' : '#b8ff3d';
        ctx.fillRect(l.left + b.x * c, l.top + b.y * c, c * .88, c * .88);
      });

      function ballAt(time) {
        var i = 1;
        while (i < path.length - 1 && path[i][0] < time) i++;
        var p = I.span(time, path[i - 1][0], path[i][0]);
        return [I.lerp(path[i - 1][1], path[i][1], p), I.lerp(path[i - 1][2], path[i][2], p)];
      }
      var leftY = I.lerp(I.lerp(H * .5, H * .78, I.span(t, 700, 1150)), H * .24, I.span(t, 1550, 1900));
      var rightY = I.lerp(I.lerp(I.lerp(H * .5, H * .22, I.span(t, 200, 700)), H * .74, I.span(t, 1150, 1550)),
        H * .4, I.span(t, 1900, 2300));
      ctx.fillStyle = '#f2f5f9';
      ctx.fillRect(inset, leftY - ph / 2, pw, ph);
      ctx.fillRect(W - inset - pw, rightY - ph / 2, pw, ph);

      for (var k = 6; k >= 0; k--) {
        var ball = ballAt(t - k * 18), r = 8 * (1 - k * .08);
        ctx.fillStyle = 'rgba(255,178,74,' + (k ? .4 * (1 - k / 7) : 1) + ')';
        ctx.fillRect(ball[0] - r, ball[1] - r, r * 2, r * 2);
      }

      ctx.font = '700 34px Consolas, ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = t >= 2220 ? '#b8ff3d' : '#5b6675';
      ctx.fillText(t >= 2220 ? '1' : '0', W / 2 - 52, 52);
      ctx.fillStyle = '#5b6675';
      ctx.fillText('0', W / 2 + 52, 52);
    }

    function draw(t) {
      var W = I.W, H = I.H;
      var open = Math.pow(I.span(t, SPLIT, END), 2) * W / 2;
      if (open <= 0) return scene(t);
      // The court parts at the net.
      [-1, 1].forEach(function (side) {
        ctx.save();
        ctx.translate(side * open, 0);
        ctx.beginPath();
        ctx.rect(side < 0 ? 0 : W / 2, 0, W / 2, H);
        ctx.clip();
        scene(t);
        ctx.fillStyle = '#b8ff3d';
        ctx.fillRect(side < 0 ? W / 2 - 3 : W / 2, 0, 3, H);
        ctx.restore();
      });
    }
    return { end: END, skipTo: SPLIT, draw: draw };
  };

  variants.blaster = function (I) {
    var ctx = I.ctx;
    var FIRST = 1200, GAP = 120, FLIGHT = 140, END = 3000;
    var SHIP = ['000010000', '000111000', '000111000', '011111110', '111111111', '111111111'];
    var letters = [];
    I.bricks.forEach(function (b) {
      var l = letters[b.letter] || (letters[b.letter] = { from: b.x, to: b.x + 1 });
      l.from = Math.min(l.from, b.x);
      l.to = Math.max(l.to, b.x + 1);
    });
    function hitTime(n) { return FIRST + n * GAP; }
    function centre(n, l) { return l.left + (letters[n].from + letters[n].to) / 2 * l.c; }

    function draw(t) {
      var W = I.W, H = I.H, l = titleBox(I, .34), c = l.c, floor = H * .82;

      // Each hit breaks away the strip of screen under that letter.
      var tile = 48, edges = [0];
      for (var i = 1; i < letters.length; i++) edges.push(l.left + (letters[i].from - .5) * c);
      edges.push(W);
      for (var s = 0; s < letters.length; s++) {
        var from = edges[s], width = edges[s + 1] - from;
        for (var y = 0; y < H; y += tile) {
          var begin = hitTime(s) + 70 + Math.abs(y + tile / 2 - l.top - c * 3.5) / H * 380;
          var p = I.span(t, begin, begin + 300);
          if (p >= 1) continue;
          ctx.fillStyle = p > 0 ? '#16210b' : '#07090c';
          ctx.fillRect(from + width * p / 2, y + tile * p / 2, width * (1 - p) + 1, tile * (1 - p) + 1);
        }
      }

      I.bricks.forEach(function (b, n) {
        var hit = hitTime(b.letter);
        var x = l.left + b.x * c + c / 2, y = l.top + b.y * c + c / 2, angle = 0, alpha = 1;
        if (t < hit) {
          // March in, dropping and swaying in whole steps.
          var p = I.span(t, 300 + (b.letter % 2) * 90, 860 + (b.letter % 2) * 90);
          if (p <= 0) return;
          y -= (1 - Math.floor(p * 7) / 7) * (l.top + c * 9);
          if (t < 1080) x += (Math.floor(t / 150) % 2 ? 1 : -1) * c * .45;
        } else {
          var age = (t - hit) / 1000;
          x += (x - centre(b.letter, l)) * (3 + I.noise(n) * 5) * age;
          y += (y - l.top - c * 4.5) * (3 + I.noise(n + 2) * 5) * age + 800 * age * age;
          angle = (I.noise(n + 4) - .5) * 16 * age;
          alpha = 1 - I.span(t, hit + 250, hit + 650);
          if (alpha <= 0) return;
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.fillStyle = b.letter < 4 ? '#f2f5f9' : '#b8ff3d';
        ctx.fillRect(-c * .44, -c * .44, c * .88, c * .88);
        ctx.restore();
      });

      var shipX = W / 2;
      ctx.fillStyle = '#ffb24a';
      for (var n = 0; n < letters.length; n++) {
        var hit = hitTime(n), x = centre(n, l);
        shipX = I.lerp(shipX, x, I.span(t, n ? hitTime(n - 1) - FLIGHT : 860, hit - FLIGHT));
        if (t >= hit - FLIGHT && t < hit) {
          ctx.fillRect(x - c * .18, I.lerp(floor, l.top + c * 7, I.span(t, hit - FLIGHT, hit)), c * .36, c * 1.8);
        }
      }

      var rise = I.span(t, 700, 900);
      if (rise <= 0) return;
      var exit = I.span(t, hitTime(letters.length - 1) + 150, END - 250);
      var px = c * .7, top = floor + (1 - rise) * H * .25 - exit * exit * H;
      SHIP.forEach(function (line, row) {
        for (var col = 0; col < line.length; col++) {
          if (line.charAt(col) === '1') ctx.fillRect(shipX + (col - 4.5) * px, top + row * px, px + .5, px + .5);
        }
      });
    }
    return { end: END, skipTo: FIRST - FLIGHT, draw: draw };
  };

  variants.mines = function (I) {
    var ctx = I.ctx;
    var FLAGS = 1150, CLEAR = 2500, END = 3400;
    var NUMBERS = ['', '#4f9cff', '#6ee05a', '#ff5d6c', '#b36bff', '#ffb24a', '#4fd8ff', '#f2f5f9', '#93a0b4'];
    var mine = {};
    I.bricks.forEach(function (b) { mine[b.x + ',' + b.y] = b; });
    function around(x, y) {
      var n = 0;
      for (var dx = -1; dx <= 1; dx++) {
        for (var dy = -1; dy <= 1; dy++) if (mine[(x + dx) + ',' + (y + dy)]) n++;
      }
      return n;
    }

    function draw(t) {
      var W = I.W, H = I.H, l = titleBox(I, .5), c = l.c;
      var firstX = -Math.ceil(l.left / c), firstY = -Math.ceil(l.top / c);
      var far = Math.hypot(W, H) / 2;
      ctx.font = '700 ' + Math.round(c * .72) + 'px Consolas, ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (var gx = firstX; l.left + gx * c < W; gx++) {
        for (var gy = firstY; l.top + gy * c < H; gy++) {
          var x = l.left + gx * c, y = l.top + gy * c;
          var dist = Math.hypot(x + c / 2 - W / 2, y + c / 2 - H / 2) / far;
          var gone = I.span(t, CLEAR + dist * 600, CLEAR + dist * 600 + 280);
          if (gone >= 1) continue;
          var inset = c * gone / 2, size = c - inset * 2;
          var field = gx >= -2 && gx < I.cols + 2 && gy >= -2 && gy < 9;
          var open = field && t > 350 + Math.hypot(gx - I.cols / 2, (gy - 3) * 2) * 28;
          var b = mine[gx + ',' + gy];
          var flagged = b && t > FLAGS + b.letter * 80 + b.y * 25;

          ctx.fillStyle = '#07090c';
          ctx.fillRect(x + inset, y + inset, size + .5, size + .5);
          if (flagged) {
            ctx.fillStyle = b.letter < 4 ? '#f2f5f9' : '#b8ff3d';
            ctx.fillRect(x + inset + c * .06, y + inset + c * .06, size * .88, size * .88);
          } else if (open && !b) {
            ctx.fillStyle = '#10141a';
            ctx.fillRect(x + inset + .5, y + inset + .5, size - 1, size - 1);
            var n = around(gx, gy);
            if (n && gone <= 0) {
              ctx.fillStyle = NUMBERS[n];
              ctx.fillText(n, x + c / 2, y + c / 2 + 1);
            }
          } else {
            ctx.fillStyle = '#232b37';
            ctx.fillRect(x + inset + 1, y + inset + 1, size - 2, size - 2);
            ctx.fillStyle = '#323c4b';
            ctx.fillRect(x + inset + 1, y + inset + 1, size - 2, size * .14);
          }
        }
      }
      ctx.textBaseline = 'alphabetic';
    }
    return { end: END, skipTo: CLEAR, draw: draw };
  };

  variants.racer = function (I) {
    var ctx = I.ctx;
    var TITLE = 700, PORTAL = 2600, END = 3500;

    function draw(t) {
      var W = I.W, H = I.H, cx = W / 2, horizon = H * .56;

      var sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, '#07050f');
      sky.addColorStop(1, '#3a0f4d');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, horizon);
      ctx.fillStyle = '#0a0612';
      ctx.fillRect(0, horizon, W, H - horizon);

      // Striped sun on the horizon.
      var radius = Math.min(W, H) * .2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, horizon);
      ctx.clip();
      ctx.fillStyle = '#ff6a8a';
      ctx.beginPath();
      ctx.arc(cx, horizon - radius * .35, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a0f4d';
      for (var s = 0; s < 5; s++) ctx.fillRect(cx - radius, horizon - radius * .5 + s * radius * .12, radius * 2, 2 + s);
      ctx.restore();

      var travel = t / 1000 * .5 + Math.pow(t / 1000, 3) * .09;
      ctx.fillStyle = '#17131f';
      ctx.beginPath();
      ctx.moveTo(cx - 6, horizon);
      ctx.lineTo(cx + 6, horizon);
      ctx.lineTo(cx + W * .42, H);
      ctx.lineTo(cx - W * .42, H);
      ctx.fill();
      for (var i = 0; i < 10; i++) {
        var depth = (i / 10 + travel) % 1, near = depth * depth;
        var y = horizon + near * (H - horizon);
        ctx.fillStyle = 'rgba(184,255,61,' + depth + ')';
        ctx.fillRect(cx - 1 - near * 7, y, 2 + near * 14, 2 + near * 46);
        ctx.fillStyle = 'rgba(79,216,255,' + depth * .8 + ')';
        var edge = 6 + near * (W * .42 - 6);
        ctx.fillRect(cx - edge - 4 - near * 8, y, 4 + near * 8, 2 + near * 20);
        ctx.fillRect(cx + edge, y, 4 + near * 8, 2 + near * 20);
        ctx.fillStyle = 'rgba(179,107,255,.35)';
        ctx.fillRect(0, y, W, 1);
      }

      var l = titleBox(I, .24), c = l.c;
      I.bricks.forEach(function (b) {
        var p = I.outCubic(I.span(t, TITLE + b.letter * 90, TITLE + 380 + b.letter * 90));
        if (p <= 0) return;
        var x = l.left + b.x * c, y = l.top + b.y * c;
        ctx.globalAlpha = p;
        ctx.fillStyle = '#ff4fd8';
        ctx.fillRect(x + 3 - (1 - p) * W, y + 3, c * .88, c * .88);
        ctx.fillStyle = b.letter < 4 ? '#f2f5f9' : '#b8ff3d';
        ctx.fillRect(x - (1 - p) * W, y, c * .88, c * .88);
        ctx.globalAlpha = 1;
      });

      var size = Math.min(150, W * .24);
      var away = Math.pow(I.span(t, PORTAL - 350, PORTAL + 250), 2);
      var carY = I.lerp(H * .84, horizon + 4, away), w = size * (1 - away * .96);
      var carX = cx + Math.sin(t / 330) * W * .05 * (1 - away);
      ctx.fillStyle = '#05030a';
      ctx.fillRect(carX - w * .56, carY + w * .12, w * .2, w * .16);
      ctx.fillRect(carX + w * .36, carY + w * .12, w * .2, w * .16);
      ctx.fillStyle = '#b8ff3d';
      ctx.fillRect(carX - w / 2, carY - w * .08, w, w * .26);
      ctx.fillStyle = '#6f9e1f';
      ctx.fillRect(carX - w * .3, carY - w * .28, w * .6, w * .2);
      ctx.fillStyle = '#ff5d4a';
      ctx.fillRect(carX - w * .44, carY, w * .22, w * .07);
      ctx.fillRect(carX + w * .22, carY, w * .22, w * .07);

      // A ring opens at the vanishing point and swallows the screen.
      var open = I.span(t, PORTAL, END);
      if (open <= 0) return;
      var reach = Math.pow(open, 2) * Math.hypot(W, H);
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(cx, horizon, reach, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(79,216,255,' + (1 - open) + ')';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, horizon, reach, 0, Math.PI * 2);
      ctx.stroke();
    }
    return { end: END, skipTo: PORTAL, draw: draw };
  };

  variants.fireworks = function (I) {
    var ctx = I.ctx;
    var LAUNCH = 150, GAP = 150, RISE = 450, FALL = 2900, END = 3900;
    var COLORS = ['#ff5d6c', '#ffb24a', '#ffe14a', '#6ee05a', '#4fd8ff', '#4f84ff', '#b36bff', '#ff4fd8'];
    var middle = [], count = [];
    I.bricks.forEach(function (b) {
      middle[b.letter] = (middle[b.letter] || 0) + b.x + .5;
      count[b.letter] = (count[b.letter] || 0) + 1;
    });
    // Letters launch from the outside in.
    var ORDER = [0, 2, 4, 6, 7, 5, 3, 1];

    function draw(t) {
      var W = I.W, H = I.H, l = titleBox(I, .42), c = l.c;
      var fade = 1 - I.span(t, FALL + 150, END);
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#05060f';
      ctx.fillRect(0, 0, W, H);
      for (var s = 0; s < 90; s++) {
        ctx.fillStyle = 'rgba(255,255,255,' + (.15 + .35 * Math.abs(Math.sin(t / 400 + s))) + ')';
        ctx.fillRect(I.noise(s) * W, I.noise(s + 200) * H, 2, 2);
      }
      ctx.globalAlpha = 1;

      for (var n = 0; n < middle.length; n++) {
        var start = LAUNCH + ORDER[n] * GAP, burst = start + RISE;
        var bx = l.left + middle[n] / count[n] * c, by = l.top + c * 3.5;
        if (t >= start && t < burst) {
          var p = I.outCubic(I.span(t, start, burst));
          for (var k = 0; k < 8; k++) {
            ctx.fillStyle = 'rgba(255,220,150,' + (1 - k / 8) + ')';
            ctx.fillRect(bx - 2, I.lerp(H, by, p) + k * 9 * (1 - p * .7), 4, 6);
          }
        }
        var age = I.span(t, burst, burst + 800);
        if (age > 0 && age < 1) {
          var reach = I.outCubic(age) * Math.min(W, H) * .2;
          ctx.globalAlpha = 1 - age;
          ctx.fillStyle = COLORS[n];
          for (var i = 0; i < 34; i++) {
            var angle = i / 34 * Math.PI * 2, r = reach * (.55 + .45 * I.noise(n * 40 + i));
            ctx.fillRect(bx + Math.cos(angle) * r - 2.5, by + Math.sin(angle) * r + age * age * 70 - 2.5, 5, 5);
          }
          ctx.globalAlpha = 1;
        }
      }

      // Sparks settle into the letters, then drop out of the sky.
      I.bricks.forEach(function (b, n) {
        var burst = LAUNCH + ORDER[b.letter] * GAP + RISE;
        var p = I.outCubic(I.span(t, burst, burst + 500));
        if (p <= 0) return;
        var drop = Math.max(0, t - FALL - I.noise(n) * 250) / 1000;
        var x = I.lerp(l.left + middle[b.letter] / count[b.letter] * c, l.left + b.x * c, p)
          + (I.noise(n + 3) - .5) * 160 * drop;
        var y = I.lerp(l.top + c * 3.5, l.top + b.y * c, p) + 1400 * drop * drop;
        ctx.globalAlpha = fade;
        ctx.fillStyle = p < .8 ? COLORS[b.letter] : (b.letter < 4 ? '#f2f5f9' : '#b8ff3d');
        ctx.fillRect(x, y, c * .84, c * .84);
        ctx.globalAlpha = 1;
      });
    }
    return { end: END, skipTo: FALL, draw: draw };
  };

  // A blocky world with its own textures: terrain rises, the title drops in, TNT clears it.
  variants.blockworld = function (I) {
    var ctx = I.ctx;
    var BOOM = 3000, END = 4300;

    // An 8 x 8 texture; shade(x, y) returns the colour of one pixel.
    function texture(shade) {
      var tile = document.createElement('canvas');
      tile.width = tile.height = 8;
      var g = tile.getContext('2d');
      for (var x = 0; x < 8; x++) {
        for (var y = 0; y < 8; y++) {
          g.fillStyle = shade(x, y);
          g.fillRect(x, y, 1, 1);
        }
      }
      return tile;
    }
    function speckle(colors, seed) {
      return function (x, y) { return colors[Math.floor(I.noise(seed + x * 13 + y * 7.3) * colors.length)]; };
    }
    var soil = speckle(['#7a5233', '#8a5f3c', '#6b462b'], 3);
    var turf = speckle(['#5fae3a', '#6cc243', '#549c33'], 11);
    var DIRT = texture(soil);
    var GRASS = texture(function (x, y) { return y < 2 || (y === 2 && I.noise(x + 4) > .5) ? turf(x, y) : soil(x, y); });
    var STONE = texture(speckle(['#7d838c', '#8d939c', '#6e747d'], 23));
    var WHITE = texture(speckle(['#f2f5f9', '#e2e8f0', '#ffffff'], 31));
    var LIME = texture(speckle(['#b8ff3d', '#a5ea2b', '#cbff6e'], 41));
    var TNT = texture(function (x, y) {
      if (y === 3 || y === 4) return x % 3 === 1 ? '#222222' : '#f2f5f9';
      return x % 2 ? '#d8392b' : '#b92b20';
    });

    function block(tile, x, y, size) {
      ctx.drawImage(tile, x, y, size + .5, size + .5);
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      ctx.fillRect(x, y, size, size * .08);
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.fillRect(x, y + size * .9, size, size * .1);
      ctx.fillRect(x + size * .93, y, size * .07, size * .9);
    }

    function draw(t) {
      var W = I.W, H = I.H, B = Math.max(24, Math.min(48, W / 26));
      var cx = W / 2, blast = Math.max(0, t - BOOM) / 1000;
      var tntSize = B * 2.4, ground = H - B * 4;
      ctx.imageSmoothingEnabled = false;

      ctx.globalAlpha = 1 - I.span(t, BOOM + 120, BOOM + 800);
      var sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#5b9bf0');
      sky.addColorStop(1, '#bfe0ff');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff2a8';
      ctx.fillRect(W * .8, H * .08, B * 1.8, B * 1.8);
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      for (var k = 0; k < 4; k++) {
        var cloud = (I.noise(k + 60) * W + t * .03) % (W + B * 6) - B * 5;
        var high = H * (.05 + I.noise(k + 70) * .18);
        ctx.fillRect(cloud, high, B * 3.5, B * .8);
        ctx.fillRect(cloud + B * .8, high - B * .5, B * 1.8, B * .5);
      }
      ctx.globalAlpha = 1;

      // One block that is flung outward once the TNT goes off.
      function thrown(tile, x, y, size, seed) {
        var angle = 0;
        if (blast > 0) {
          var dx = x + size / 2 - cx, dy = y + size / 2 - (ground - tntSize / 2);
          var dist = Math.hypot(dx, dy) || 1;
          var speed = (500 + I.noise(seed) * 900) / (1 + dist / (W * .7));
          var age = Math.max(0, blast - dist / 4000);
          x += dx / dist * speed * age;
          y += (dy / dist * speed - 450) * age + 1300 * age * age;
          angle = (I.noise(seed + 5) - .5) * 10 * age;
          if (y > H + size || x < -size * 2 || x > W + size) return;
        }
        if (!angle) return block(tile, x, y, size);
        ctx.save();
        ctx.translate(x + size / 2, y + size / 2);
        ctx.rotate(angle);
        block(tile, -size / 2, -size / 2, size);
        ctx.restore();
      }

      var cols = Math.ceil(W / B) + 1, middle = cx / B;
      for (var col = 0; col < cols; col++) {
        var hill = Math.abs(col + .5 - middle) < 3 ? 0 : Math.round(Math.sin(col * .55) + Math.sin(col * .23 + 2));
        var height = 4 + hill;
        var rise = I.outCubic(I.span(t, 80 + col / cols * 500, 480 + col / cols * 500));
        if (rise <= 0) continue;
        for (var row = 0; row < height; row++) {
          var tile = row === 0 ? GRASS : row < 3 ? DIRT : STONE;
          thrown(tile, col * B, H - (height - row) * B + (1 - rise) * H * .4, B, col * 11 + row);
        }
      }

      var l = titleBox(I, .36), c = l.c;
      I.bricks.forEach(function (b, n) {
        var from = 700 + b.letter * 110 + (6 - b.y) * 35;
        var p = I.span(t, from, from + 320);
        if (p <= 0) return;
        var fall = (1 - p * p) * (l.top + c * 8);
        thrown(b.letter < 4 ? WHITE : LIME, l.left + b.x * c, l.top + b.y * c - fall, c, n + 300);
      });

      var drop = I.span(t, 2100, 2420);
      if (drop > 0 && blast <= 0) {
        var swell = 1 + .18 * I.span(t, 2750, BOOM);
        var size = tntSize * swell, y = I.lerp(-tntSize, ground - size, drop * drop);
        block(TNT, cx - size / 2, y, size);
        if (drop >= 1 && Math.floor((t - 2420) / 190) % 2 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,.7)';
          ctx.fillRect(cx - size / 2, y, size, size);
        }
      }

      if (blast > 0) {
        var puff = I.span(t, BOOM, BOOM + 650);
        for (var s = 0; s < 40 && puff < 1; s++) {
          var a = I.noise(s + 90) * Math.PI * 2, reach = I.outCubic(puff) * (B * 2 + I.noise(s + 91) * W * .3);
          var side = B * (.4 + I.noise(s + 92)) * (1 - puff);
          ctx.fillStyle = ['#ffffff', '#ffd34a', '#ff8a3d', '#8d939c'][s % 4];
          ctx.fillRect(cx + Math.cos(a) * reach - side / 2, ground - tntSize / 2 + Math.sin(a) * reach - side / 2, side, side);
        }
      }
      ctx.imageSmoothingEnabled = true;
    }
    return { end: END, skipTo: BOOM, draw: draw };
  };

  // Departure-board letters that spin to the title, then the whole wall flips away.
  variants.flipboard = function (I) {
    var ctx = I.ctx;
    var TURN = 2400, END = 3700, WORD = 'MINIPLAY', SPIN = 'ABCDEFGHKLMNPRSTUVXYZ0123456789';

    function tile(x, y, w, h, squash, face) {
      if (squash <= 0) return;
      var tall = h * squash, top = y + (h - tall) / 2;
      ctx.fillStyle = face;
      ctx.fillRect(x, top, w, tall);
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(x, y + h / 2 - 1, w, 2);
    }

    function draw(t) {
      var W = I.W, H = I.H, cell = Math.max(48, Math.min(96, W / 14));
      var cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
      for (var col = 0; col < cols; col++) {
        for (var row = 0; row < rows; row++) {
          var from = TURN + (col + row) / (cols + rows) * 900;
          var flip = I.span(t, from, from + 300);
          if (flip >= 1) continue;
          ctx.fillStyle = 'rgba(0,0,0,' + (1 - flip) + ')';
          if (flip <= 0) ctx.fillRect(col * cell, row * cell, cell + 1, cell + 1);
          tile(col * cell + 1, row * cell + 1, cell - 2, cell - 2, 1 - flip, flip > 0 ? '#2b3340' : '#10141a');
        }
      }

      var w = Math.min(92, (W - 24) / WORD.length), h = w * 1.5, left = (W - w * WORD.length) / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 ' + Math.round(w * .92) + 'px Consolas, ui-monospace, monospace';
      for (var i = 0; i < WORD.length; i++) {
        var appear = I.outCubic(I.span(t, 100 + i * 60, 400 + i * 60));
        var gone = I.span(t, TURN + i * 90, TURN + 320 + i * 90);
        var squash = appear * (1 - gone);
        if (squash <= 0) continue;
        var stop = 1100 + i * 150, spinning = t < stop;
        var letter = spinning ? SPIN.charAt(Math.floor(t / 75 + i * 5) % SPIN.length) : WORD.charAt(i);
        var x = left + i * w, y = H / 2 - h / 2;
        tile(x + 3, y, w - 6, h, squash, '#1d242f');
        ctx.save();
        ctx.translate(x + w / 2, H / 2);
        ctx.scale(1, squash * (spinning ? .7 + .3 * Math.abs(Math.cos(t / 75 * Math.PI)) : 1));
        ctx.fillStyle = spinning ? '#93a0b4' : (i < 4 ? '#f2f5f9' : '#b8ff3d');
        ctx.fillText(letter, 0, 2);
        ctx.fillStyle = 'rgba(0,0,0,.5)';
        ctx.fillRect(-w / 2 + 3, -1, w - 6, 2);
        ctx.restore();
      }
      ctx.textBaseline = 'alphabetic';
    }
    return { end: END, skipTo: TURN, draw: draw };
  };

  // Bubbles gather into the title, then the water pops open.
  variants.bubbles = function (I) {
    var ctx = I.ctx;
    var POP = 2300, END = 3600;

    function bubble(x, y, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.beginPath();
      ctx.arc(x - r * .32, y - r * .34, r * .24, 0, Math.PI * 2);
      ctx.fill();
    }

    function draw(t) {
      var W = I.W, H = I.H;
      var water = ctx.createLinearGradient(0, 0, 0, H);
      water.addColorStop(0, '#0b4a6e');
      water.addColorStop(1, '#03131f');
      ctx.fillStyle = water;
      ctx.fillRect(0, 0, W, H);

      for (var i = 0; i < 60; i++) {
        var r = 3 + I.noise(i + 20) * 14;
        var y = H - ((I.noise(i + 40) * H + t * (.05 + I.noise(i + 50) * .18)) % (H + 40)) + 20;
        var x = I.noise(i) * W + Math.sin(t / 420 + i) * 9;
        ctx.strokeStyle = 'rgba(190,235,255,.4)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      var l = titleBox(I, .5), c = l.c;
      I.bricks.forEach(function (b, n) {
        var from = 150 + I.noise(n + 7) * 700;
        var p = I.outCubic(I.span(t, from, from + 850));
        if (p <= 0) return;
        var x = l.left + (b.x + .5) * c + Math.sin(t / 220 + n) * (1 - p) * 26;
        var y = I.lerp(H + 30 + I.noise(n) * 200, l.top + (b.y + .5) * c, p) + Math.sin(t / 300 + b.x * .5) * 2.5;
        bubble(x, y, c * .52, b.letter < 4 ? '#e8f7ff' : '#b8ff3d');
      });

      // Circular holes open on a loose grid until nothing is left.
      var step = Math.max(110, Math.max(W, H) / 11);
      var holes = [];
      for (var gx = 0; gx <= Math.ceil(W / step); gx++) {
        for (var gy = 0; gy <= Math.ceil(H / step); gy++) {
          var seed = gx * 31 + gy;
          var begin = POP + I.noise(seed + 2) * 750;
          var grow = I.span(t, begin, begin + 450);
          if (grow <= 0) continue;
          holes.push([gx * step + (I.noise(seed) - .5) * step * .4, gy * step + (I.noise(seed + 1) - .5) * step * .4,
            I.outCubic(grow) * step * 1.05, grow]);
        }
      }
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      holes.forEach(function (hole) {
        ctx.beginPath();
        ctx.arc(hole[0], hole[1], hole[2], 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
      holes.forEach(function (hole) {
        if (hole[3] >= 1) return;
        ctx.strokeStyle = 'rgba(190,235,255,' + (1 - hole[3]) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(hole[0], hole[1], hole[2], 0, Math.PI * 2);
        ctx.stroke();
      });
    }
    return { end: END, skipTo: POP, draw: draw };
  };

  // Paint splats, the title is scrawled with a brush, and a bucket of white washes it all away.
  variants.paint = function (I) {
    var ctx = I.ctx;
    var WRITE = 1000, WRITTEN = 2600, BUCKET = 2900, POUR = 3200, DRAIN = 4100, END = 5000;
    var COLORS = ['#ff5d6c', '#ffb24a', '#4fd8ff', '#b36bff', '#6ee05a', '#ff4fd8', '#4f84ff'];
    var INK = '#ffee00';
    // Brush strokes for each letter: [width, strokes], in a box one unit tall.
    var LETTERS = {
      M: [1, [[[0, 1], [.06, 0], [.5, .62], [.94, 0], [1, 1]]]],
      I: [.3, [[[.18, 0], [.12, 1]]]],
      N: [.8, [[[0, 1], [.04, 0], [.76, 1], [.8, 0]]]],
      P: [.7, [[[.04, 1], [0, .02], [.5, 0], [.7, .2], [.54, .46], [.02, .55]]]],
      L: [.65, [[[.06, 0], [0, .98], [.65, .94]]]],
      A: [.9, [[[0, 1], [.46, 0], [.9, 1]], [[.16, .68], [.76, .6]]]],
      Y: [.85, [[[0, 0], [.42, .5], [.85, 0]], [[.42, .5], [.36, 1]]]]
    };
    var cache = null;

    // Lays the words out for this screen and shakes every stroke up.
    function writing() {
      var W = I.W, H = I.H, key = W + 'x' + H;
      if (cache && cache.key === key) return cache;
      var lines = W < H ? ['MINI', 'PLAY'] : ['MINI PLAY'];
      function wide(text) {
        return text.split('').reduce(function (sum, ch) { return sum + (ch === ' ' ? .35 : LETTERS[ch][0] + .32); }, -.32);
      }
      var widest = Math.max.apply(null, lines.map(wide));
      var size = Math.min(W * .88 / widest, H * .28 / lines.length);
      var strokes = [], total = 0, seed = 1;
      lines.forEach(function (text, row) {
        var x = (W - wide(text) * size) / 2;
        var top = H / 2 + (row - lines.length / 2) * size * 1.4 + size * .2;
        text.split('').forEach(function (ch) {
          if (ch === ' ') { x += .35 * size; return; }
          var tilt = (I.noise(seed++) - .5) * .26, drop = (I.noise(seed++) - .5) * .22, grow = .9 + I.noise(seed++) * .28;
          var mid = x + LETTERS[ch][0] * size / 2;
          LETTERS[ch][1].forEach(function (stroke) {
            var points = [];
            for (var i = 1; i < stroke.length; i++) {
              for (var k = i === 1 ? 0 : 1; k <= 7; k++) {
                var u = (I.lerp(stroke[i - 1][0], stroke[i][0], k / 7) - LETTERS[ch][0] / 2) * size * grow;
                var v = (I.lerp(stroke[i - 1][1], stroke[i][1], k / 7) - .5) * size * grow;
                u += (I.noise(seed++) - .5) * size * .075;
                v += (I.noise(seed++) - .5) * size * .075;
                points.push([mid + u * Math.cos(tilt) - v * Math.sin(tilt),
                  top + size * (.5 + drop) + u * Math.sin(tilt) + v * Math.cos(tilt)]);
              }
            }
            var lengths = [0];
            for (var j = 1; j < points.length; j++) {
              lengths.push(lengths[j - 1] + Math.hypot(points[j][0] - points[j - 1][0], points[j][1] - points[j - 1][1]));
            }
            strokes.push({ points: points, lengths: lengths, from: total });
            total += lengths[lengths.length - 1];
          });
          x += (LETTERS[ch][0] + .32) * size;
        });
      });
      cache = { key: key, size: size, strokes: strokes, total: total };
      return cache;
    }

    function dot(x, y, r) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    function splats(t) {
      var W = I.W, H = I.H, size = Math.min(W, H);
      for (var i = 0; i < 16; i++) {
        var hit = 60 + i * 62;
        var p = I.outCubic(I.span(t, hit, hit + 200));
        if (p <= 0) continue;
        var x = I.noise(i + 3) * W, y = I.noise(i + 13) * H, r = size * (.06 + I.noise(i + 23) * .09) * p;
        ctx.fillStyle = COLORS[i % COLORS.length];
        dot(x, y, r);
        for (var d = 0; d < 16; d++) {
          var a = d / 16 * Math.PI * 2 + I.noise(i * 20 + d);
          var reach = r * (.9 + I.noise(i * 20 + d + 4) * 1.1);
          dot(x + Math.cos(a) * reach, y + Math.sin(a) * reach, r * (.05 + I.noise(i * 20 + d + 8) * .2));
        }
        var run = I.span(t, hit + 180, hit + 1700) * r * 1.8;
        ctx.fillRect(x - r * .11, y, r * .22, run);
        dot(x, y + run, r * .12);
      }
    }

    // One pass of the brush over everything written so far.
    function trace(w, drawn, width, color, dx, dy) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      w.strokes.forEach(function (s) {
        var left = drawn - s.from;
        if (left <= 0) return;
        ctx.beginPath();
        ctx.moveTo(s.points[0][0] + dx, s.points[0][1] + dy);
        for (var i = 1; i < s.points.length; i++) {
          var p = I.clamp((left - s.lengths[i - 1]) / (s.lengths[i] - s.lengths[i - 1] || 1));
          ctx.lineTo(I.lerp(s.points[i - 1][0], s.points[i][0], p) + dx, I.lerp(s.points[i - 1][1], s.points[i][1], p) + dy);
          if (p < 1) break;
        }
        ctx.stroke();
      });
    }

    function scrawl(t) {
      var w = writing(), size = w.size;
      var drawn = I.span(t, WRITE, WRITTEN) * w.total;
      if (drawn <= 0) return;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      trace(w, drawn, size * .23, '#12101a', size * .03, size * .04);
      trace(w, drawn, size * .14, INK, 0, 0);
      trace(w, drawn, size * .045, INK, size * .075, -size * .035); // stray bristles
      trace(w, drawn, size * .025, INK, -size * .08, size * .05);

      // Flecks thrown off the brush, and drips that run from where it has been.
      ctx.fillStyle = INK;
      var n = 0;
      w.strokes.forEach(function (s) {
        for (var i = 0; i < s.points.length; i += 3, n++) {
          var reached = s.from + s.lengths[i];
          if (reached > drawn) continue;
          var x = s.points[i][0], y = s.points[i][1];
          if (I.noise(n + 200) > .45) {
            dot(x + (I.noise(n + 300) - .5) * size * .55, y + (I.noise(n + 400) - .5) * size * .55,
              size * (.008 + I.noise(n + 500) * .028));
          }
          if (I.noise(n + 600) < .7) continue;
          var when = WRITE + reached / w.total * (WRITTEN - WRITE);
          var run = I.outCubic(I.span(t, when, when + 1100)) * size * (.15 + I.noise(n + 700) * .5);
          ctx.fillRect(x - size * .022, y, size * .044, run);
          dot(x, y + run, size * .032);
        }
      });
    }

    // A wavy paint edge: fingers hang down further than the rest.
    function edge(x, seed) {
      var at = x / 34, i = Math.floor(at), mix = at - i;
      mix = mix * mix * (3 - 2 * mix);
      return I.lerp(Math.pow(I.noise(i + seed), 3), Math.pow(I.noise(i + seed + 1), 3), mix);
    }

    function curtain(depth) {
      var W = I.W;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      for (var x = 0; x < W + 9; x += 9) ctx.lineTo(x, Math.max(-10, depth(x)));
      ctx.lineTo(W + 9, -10);
      ctx.closePath();
      ctx.fill();
    }

    function bucket(t) {
      var W = I.W, H = I.H, size = Math.min(150, Math.min(W, H) * .24);
      var enter = I.outCubic(I.span(t, BUCKET - 300, BUCKET));
      var leave = I.span(t, DRAIN - 500, DRAIN - 150);
      if (enter <= 0 || leave >= 1) return;
      var tip = I.outCubic(I.span(t, BUCKET, POUR + 100)) * 2.25;
      var x = W * .5 - size * .5, y = I.lerp(-size, H * .16, enter) - leave * H * .4;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tip);
      ctx.lineWidth = size * .05;
      ctx.strokeStyle = '#aab4c3';
      ctx.beginPath();
      ctx.arc(0, -size * .45, size * .48, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#7f8a9b';
      ctx.beginPath();
      ctx.moveTo(-size * .5, -size * .45);
      ctx.lineTo(size * .5, -size * .45);
      ctx.lineTo(size * .38, size * .5);
      ctx.lineTo(-size * .38, size * .5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c4ccd8';
      ctx.fillRect(-size * .52, -size * .5, size * 1.04, size * .12);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-size * .46, -size * .47, size * .92, size * .07);
      ctx.fillRect(size * .12, -size * .45, size * .12, size * .4);
      dot(size * .18, -size * .05, size * .06);
      ctx.restore();

      // The stream leaving the lip.
      var flow = I.span(t, POUR - 80, POUR + 220);
      if (flow <= 0) return;
      var lipX = x + Math.cos(tip) * size * .5 + Math.sin(tip) * size * .45;
      var lipY = y + Math.sin(tip) * size * .5 - Math.cos(tip) * size * .45;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(lipX - size * .06, lipY - size * .1);
      ctx.quadraticCurveTo(lipX + size * .75, lipY, lipX + size * .62, I.lerp(lipY, H, flow));
      ctx.lineTo(lipX + size * .12, I.lerp(lipY, H, flow));
      ctx.quadraticCurveTo(lipX + size * .2, lipY + size * .3, lipX - size * .1, lipY + size * .12);
      ctx.fill();
    }

    function draw(t) {
      var W = I.W, H = I.H;
      ctx.fillStyle = '#12101a';
      ctx.fillRect(0, 0, W, H);
      splats(t);
      scrawl(t);

      var flood = I.span(t, POUR + 120, DRAIN - 150);
      if (flood > 0) {
        var fall = flood * flood * H * 1.7;
        ctx.fillStyle = '#ffffff';
        curtain(function (x) { return fall - Math.abs(x - W / 2) / W * H * .6 + edge(x, 40) * H * .22 * Math.min(1, flood * 4); });
      }
      bucket(t);

      // The white runs off the bottom of the screen, leaving the page behind it.
      var drain = I.span(t, DRAIN, END);
      if (drain > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000';
        curtain(function (x) { return Math.pow(drain, 1.5) * H * 1.45 - (1 - edge(x, 90)) * H * .35; });
        ctx.restore();
      }
    }
    return { end: END, skipTo: BUCKET, draw: draw };
  };

  // A revolver fires and the glowing trail behind the bullet lifts into the title.
  variants.tracer = function (I) {
    var ctx = I.ctx;
    var FIRE = 900, CROSS = 1500, SPLIT = 3300, END = 4150;

    function shape(points, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (var i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath();
      ctx.fill();
    }

    // Drawn with the muzzle at the origin, pointing right; s is the length of the gun.
    function revolver(s) {
      function box(x, y, w, h, color) {
        ctx.fillStyle = color;
        ctx.fillRect(x * s, y * s, w * s, h * s);
      }
      shape([[-.86, .06], [-.7, .08], [-.82, .52], [-1.06, .5], [-.98, .16]].map(function (p) {
        return [p[0] * s, p[1] * s];
      }), '#8a5230');
      shape([[-.84, .14], [-.75, .15], [-.85, .46], [-.98, .45]].map(function (p) { return [p[0] * s, p[1] * s]; }), '#a96a40');
      ctx.strokeStyle = '#6d7787';
      ctx.lineWidth = s * .025;
      ctx.beginPath();
      ctx.arc(-.66 * s, .12 * s, .09 * s, 0, Math.PI);
      ctx.stroke();
      box(-.66, .1, .025, .08, '#9aa5b6');
      box(-.62, -.07, .62, .11, '#9aa5b6');
      box(-.62, -.07, .62, .03, '#d5dce8');
      box(-.62, .04, .5, .05, '#6d7787');
      box(-.05, -.11, .04, .05, '#6d7787');
      box(-.92, -.1, .32, .22, '#6d7787');
      box(-.86, -.12, .24, .25, '#8791a2');
      box(-.86, -.065, .24, .03, '#566072');
      box(-.86, .035, .24, .03, '#566072');
      shape([[-.92, -.09], [-1.0, -.19], [-.94, -.2], [-.86, -.09]].map(function (p) { return [p[0] * s, p[1] * s]; }), '#9aa5b6');
    }

    function scene(t) {
      var W = I.W, H = I.H, l = titleBox(I, .5), c = l.c;
      var s = Math.min(280, W * .4), muzzle = s * 1.12, line = H / 2;
      var since = t - FIRE;

      var dusk = ctx.createLinearGradient(0, 0, 0, H);
      dusk.addColorStop(0, '#0a0c14');
      dusk.addColorStop(.5, '#1b1620');
      dusk.addColorStop(1, '#0a0c14');
      ctx.fillStyle = dusk;
      ctx.fillRect(0, 0, W, H);

      function bulletX(time) { return muzzle + I.span(time, FIRE, FIRE + CROSS) * (W + 140 - muzzle); }
      // The moment the bullet passes x; points behind the muzzle light up at the shot.
      function passed(x) { return FIRE + I.clamp((x - muzzle) / (W + 140 - muzzle)) * CROSS; }

      if (since > 0) {
        var x = bulletX(t), cool = 1 - I.span(t, FIRE + CROSS, FIRE + CROSS + 800);
        var glow = ctx.createLinearGradient(muzzle, 0, Math.max(muzzle + 1, x), 0);
        glow.addColorStop(0, 'rgba(255,120,40,0)');
        glow.addColorStop(1, 'rgba(255,220,130,' + cool + ')');
        ctx.fillStyle = glow;
        ctx.fillRect(muzzle, line - 3, Math.max(0, x - muzzle), 6);
        ctx.globalAlpha = .25;
        ctx.fillRect(muzzle, line - 11, Math.max(0, x - muzzle), 22);
        ctx.globalAlpha = 1;

        // Smoke left hanging along the path.
        for (var i = 0; i < 44; i++) {
          var px = muzzle + i / 43 * (W - muzzle);
          var age = (t - passed(px)) / 1000;
          if (age <= 0 || age > 1.6) continue;
          ctx.fillStyle = 'rgba(190,196,210,' + .2 * (1 - age / 1.6) + ')';
          ctx.beginPath();
          ctx.arc(px + (I.noise(i) - .5) * 20, line + (I.noise(i + 50) - .5) * 24 - age * 26 * I.noise(i + 90),
            6 + age * 22, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Sparks rise out of the trail and lock into letters.
      var fade = 1 - I.span(t, SPLIT - 250, SPLIT);
      I.bricks.forEach(function (b, n) {
        var tx = l.left + b.x * c, ty = l.top + b.y * c;
        var from = passed(tx) + 60 + I.noise(n) * 260;
        if (since <= 0 || t < passed(tx)) return;
        var p = I.outCubic(I.span(t, from, from + 520));
        var y = I.lerp(line - c / 2, ty, p);
        var x = tx + Math.sin(p * Math.PI) * (I.noise(n + 7) - .5) * c * 5;
        var size = I.lerp(c * .35, c * .9, p);
        var hot = 1 - I.span(t, from + 350, from + 800);
        var rest = b.letter < 4 ? [242, 245, 249] : [184, 255, 61];
        ctx.globalAlpha = fade;
        ctx.fillStyle = 'rgb(' + Math.round(I.lerp(rest[0], 255, hot)) + ',' + Math.round(I.lerp(rest[1], 170, hot)) + ','
          + Math.round(I.lerp(rest[2], 60, hot)) + ')';
        ctx.fillRect(x + (c * .9 - size) / 2, y + (c * .9 - size) / 2, size, size);
        ctx.globalAlpha = 1;
      });

      if (since > 0 && bulletX(t) < W + 100) {
        var bx = bulletX(t), r = Math.max(7, s * .045);
        ctx.fillStyle = '#c98a3a';
        ctx.fillRect(bx - r * 2, line - r * .75, r * 2, r * 1.5);
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath();
        ctx.arc(bx, line, r * .75, -Math.PI / 2, Math.PI / 2);
        ctx.fill();
        // Shock lines off the nose.
        ctx.strokeStyle = 'rgba(255,240,200,.55)';
        ctx.lineWidth = 2;
        for (var k = 1; k <= 3; k++) {
          ctx.beginPath();
          ctx.arc(bx - k * 22, line, 18 + k * 9, -.9, .9);
          ctx.stroke();
        }
      }

      // The gun slides in, kicks, then pulls back out of the way.
      var enter = I.outCubic(I.span(t, 0, 520)), leave = I.span(t, FIRE + 420, FIRE + 900);
      var kick = since > 0 ? Math.sin(I.span(t, FIRE, FIRE + 380) * Math.PI) : 0;
      if (leave < 1) {
        ctx.save();
        ctx.translate(muzzle - (1 - enter) * s * 1.4 - leave * leave * s * 1.7 - kick * s * .14, line - kick * s * .08);
        ctx.translate(-s * .9, s * .1);
        ctx.rotate(-kick * .42);
        ctx.translate(s * .9, -s * .1);
        revolver(s);
        ctx.restore();
      }

      var flash = 1 - I.span(t, FIRE, FIRE + 170);
      if (since >= 0 && flash > 0) {
        var spikes = [];
        for (var a = 0; a < 16; a++) {
          var reach = s * (a % 2 ? .1 : .26 + I.noise(a) * .24) * (.6 + .4 * flash);
          var turn = a / 16 * Math.PI * 2;
          spikes.push([muzzle + s * .08 + Math.cos(turn) * reach * 1.4, line + Math.sin(turn) * reach * .8]);
        }
        ctx.globalAlpha = flash;
        shape(spikes, '#ffb23d');
        ctx.fillStyle = '#fff6d0';
        ctx.beginPath();
        ctx.arc(muzzle + s * .08, line, s * .09, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // The spent case tumbles away.
      var out = since / 1000 - .1;
      if (out > 0 && out < 1.1) {
        ctx.save();
        ctx.translate(muzzle - s * .78 - out * s * .5, line - s * .15 - out * s * 1.5 + out * out * s * 3);
        ctx.rotate(out * 17);
        ctx.fillStyle = '#d9a648';
        ctx.fillRect(-s * .04, -s * .017, s * .08, s * .034);
        ctx.restore();
      }
    }

    function draw(t) {
      var W = I.W, H = I.H;
      var shake = t >= FIRE && t < FIRE + 260 ? 11 * (1 - (t - FIRE) / 260) : 0;
      var open = Math.pow(I.span(t, SPLIT, END), 2) * H / 2;
      if (open <= 0) {
        ctx.save();
        ctx.translate(Math.sin(t * .4) * shake, Math.cos(t * .55) * shake);
        scene(t);
        ctx.restore();
        return;
      }
      // The screen comes apart along the line of the shot.
      [-1, 1].forEach(function (side) {
        ctx.save();
        ctx.translate(0, side * open);
        ctx.beginPath();
        ctx.rect(0, side < 0 ? 0 : H / 2, W, H / 2);
        ctx.clip();
        scene(t);
        ctx.fillStyle = '#ffc86a';
        ctx.fillRect(0, side < 0 ? H / 2 - 4 : H / 2, W, 4);
        ctx.restore();
      });
    }
    return { end: END, skipTo: SPLIT, draw: draw };
  };

  // Eight reels stop on the title, coins pour out, and the cabinet opens.
  variants.slots = function (I) {
    var ctx = I.ctx;
    var WIN = 2300, OPEN = 2950, END = 3850, WORD = 'MINIPLAY';
    var COLORS = ['#ff5d6c', '#ffe14a', '#4fd8ff', '#6ee05a', '#b36bff'];

    function symbol(kind, size) {
      ctx.fillStyle = COLORS[kind];
      ctx.beginPath();
      if (kind % 3 === 0) ctx.arc(0, 0, size * .3, 0, Math.PI * 2);
      else if (kind % 3 === 1) { ctx.moveTo(0, -size * .34); ctx.lineTo(size * .32, 0); ctx.lineTo(0, size * .34); ctx.lineTo(-size * .32, 0); }
      else { ctx.moveTo(0, -size * .32); ctx.lineTo(size * .32, size * .26); ctx.lineTo(-size * .32, size * .26); }
      ctx.fill();
    }

    function scene(t) {
      var W = I.W, H = I.H;
      var w = Math.min(90, (W - 40) / WORD.length), h = w * 2.4, left = (W - w * WORD.length) / 2, top = H / 2 - h / 2;
      ctx.fillStyle = '#1a0710';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffc83d';
      ctx.fillRect(left - 14, top - 14, w * WORD.length + 28, h + 28);

      // Marquee bulbs, chasing slowly.
      var count = 24;
      for (var k = 0; k < count; k++) {
        var x = left - 14 + k / (count - 1) * (w * WORD.length + 28);
        ctx.fillStyle = (k + Math.floor(t / 220)) % 3 ? '#7a5320' : '#fff7d6';
        [top - 34, top + h + 34].forEach(function (y) {
          ctx.beginPath();
          ctx.arc(x, y, 6, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 ' + Math.round(w * .86) + 'px "Segoe UI", Arial, sans-serif';
      var step = w * 1.1;
      for (var i = 0; i < WORD.length; i++) {
        var stop = 900 + i * 170;
        var remaining = Math.max(0, stop - t) / 1000;
        var travel = remaining * remaining * 2600 + remaining * 300;
        ctx.save();
        ctx.beginPath();
        ctx.rect(left + i * w + 2, top, w - 4, h);
        ctx.clip();
        ctx.fillStyle = '#fbf6e9';
        ctx.fillRect(left + i * w + 2, top, w - 4, h);
        var offset = travel % step, passed = Math.floor(travel / step);
        for (var n = -2; n <= 2; n++) {
          var index = n - passed;
          ctx.save();
          ctx.translate(left + i * w + w / 2, H / 2 + n * step + offset);
          if (index === 0) {
            ctx.fillStyle = i < 4 ? '#1a0710' : '#3f8f12';
            ctx.fillText(WORD.charAt(i), 0, 3);
          } else {
            symbol(((index + i * 3) % 5 + 5) % 5, w);
          }
          ctx.restore();
        }
        var shade = ctx.createLinearGradient(0, top, 0, top + h);
        shade.addColorStop(0, 'rgba(0,0,0,.65)');
        shade.addColorStop(.3, 'rgba(0,0,0,0)');
        shade.addColorStop(.7, 'rgba(0,0,0,0)');
        shade.addColorStop(1, 'rgba(0,0,0,.65)');
        ctx.fillStyle = shade;
        ctx.fillRect(left + i * w + 2, top, w - 4, h);
        ctx.restore();
      }
      ctx.textBaseline = 'alphabetic';

      var age = (t - WIN) / 1000;
      if (age <= 0) return;
      for (var c = 0; c < 80; c++) {
        var cx = I.noise(c + 11) * W;
        var cy = -30 - I.noise(c + 12) * H * .7 + age * (500 + I.noise(c + 13) * 500);
        var wide = 11 * Math.max(.15, Math.abs(Math.cos(age * 9 + c)));
        ctx.fillStyle = '#ffc83d';
        ctx.fillRect(cx - wide, cy - 11, wide * 2, 22);
        ctx.fillStyle = '#fff0b0';
        ctx.fillRect(cx - wide * .4, cy - 6, wide * .8, 12);
      }
    }

    function draw(t) {
      var W = I.W, H = I.H;
      var open = Math.pow(I.span(t, OPEN, END), 2) * H / 2;
      if (open <= 0) return scene(t);
      [-1, 1].forEach(function (side) {
        ctx.save();
        ctx.translate(0, side * open);
        ctx.beginPath();
        ctx.rect(0, side < 0 ? 0 : H / 2, W, H / 2);
        ctx.clip();
        scene(t);
        ctx.fillStyle = '#ffc83d';
        ctx.fillRect(0, side < 0 ? H / 2 - 4 : H / 2, W, 4);
        ctx.restore();
      });
    }
    return { end: END, skipTo: WIN, draw: draw };
  };

  var canvas = intro.querySelector('canvas');
  var ctx = canvas && canvas.getContext('2d');
  var scene = null, startTime = 0, frame = 0, guard = 0, finished = false;

  function finish() {
    if (finished) return;
    finished = true;
    window.cancelAnimationFrame(frame);
    window.clearTimeout(guard);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onKey, true);
    root.classList.remove('intro-lock');
    intro.remove();
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    api.W = window.innerWidth;
    api.H = window.innerHeight;
    canvas.width = Math.round(api.W * dpr);
    canvas.height = Math.round(api.H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function loop(now) {
    var t = Math.max(0, now - startTime);
    if (t >= scene.end) return finish();
    try {
      ctx.clearRect(0, 0, api.W, api.H);
      scene.draw(t);
    } catch (error) {
      return finish(); // never leave the page covered
    }
    intro.classList.add('is-live');
    frame = window.requestAnimationFrame(loop);
  }

  function skip() {
    var now = performance.now();
    if (now - startTime < scene.skipTo) startTime = now - scene.skipTo;
  }

  function onKey(event) {
    if (event.key === 'Escape' || event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation(); // Escape must not also close a linked game
      skip();
    }
  }

  function pick() {
    var mark = Math.random() * 100;
    for (var i = 0; i < ODDS.length; i++) {
      mark -= ODDS[i][1];
      if (mark < 0) return ODDS[i][0];
    }
    return ODDS[0][0];
  }

  if (!ctx) return finish();
  api.ctx = ctx;
  root.classList.add('intro-lock');
  try {
    var name = pick();
    scene = variants[name](api);
    intro.setAttribute('data-variant', name);
  } catch (error) {
    return finish();
  }
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', onKey, true);
  intro.addEventListener('click', skip);
  startTime = performance.now();
  guard = window.setTimeout(finish, scene.end + 1500); // covers stalled frames
  frame = window.requestAnimationFrame(loop);
})();
