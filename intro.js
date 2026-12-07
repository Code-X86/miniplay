'use strict';

/* Opening animation. One of five plays, picked at random by the odds below. It
   runs once per tab session, is skipped for deep-linked games and reduced-motion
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
  var ODDS = [['blocks', 30], ['arcade', 30], ['snake', 25], ['tetris', 10], ['legendary', 5]];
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
var SLAM = 1250, STEP = 105, CRACK = 2950, BREAK = 3250, END = 4500;
var shot = document.createElement('canvas'), shotKey = '';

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

// Shards of the screen: rings of jittered points around the centre, split into triangles.
function shards() {
  var cx = I.W / 2, cy = I.H / 2, far = Math.hypot(cx, cy) + 60, spokes = 13;
  var radii = [0, far * .14, far * .32, far * .6, far * 1.12];
  function vertex(ring, spoke) {
    if (ring === 0) return [cx, cy];
    var s = spoke % spokes, jitter = ring === radii.length - 1 ? 1.08 : .8 + I.noise(ring * 31 + s) * .4;
    var a = (s + (I.noise(ring * 17 + s + 3) - .5) * .5) / spokes * Math.PI * 2;
    return [cx + Math.cos(a) * radii[ring] * jitter, cy + Math.sin(a) * radii[ring] * jitter];
  }
  var list = [];
  for (var ring = 0; ring < radii.length - 1; ring++) {
    for (var s = 0; s < spokes; s++) {
      var a = vertex(ring, s), b = vertex(ring + 1, s), c = vertex(ring + 1, s + 1), d = vertex(ring, s + 1);
      list.push({ ring: ring, points: [a, b, c] });
      if (ring > 0) list.push({ ring: ring, points: [a, c, d] });
    }
  }
  return list;
}

function path(points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  ctx.lineTo(points[1][0], points[1][1]);
  ctx.lineTo(points[2][0], points[2][1]);
  ctx.closePath();
}

function draw(t) {
  var W = I.W, H = I.H, cx = W / 2, cy = H / 2;

  if (t < BREAK) {
    var shake = 0;
    for (var n = 0; n < 8; n++) {
      var since = t - (SLAM + n * STEP);
      if (since >= 0 && since < 130) shake = 9 * (1 - since / 130);
    }
    ctx.save();
    ctx.translate(Math.sin(t * .37) * shake, Math.cos(t * .53) * shake);
    scene(ctx, t);
    ctx.restore();
    var crack = I.span(t, CRACK, BREAK);
    if (crack > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 1.5;
      var reach = crack * Math.hypot(cx, cy);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, reach, 0, Math.PI * 2);
      ctx.clip();
      shards().forEach(function (shard) { path(shard.points); ctx.stroke(); });
      ctx.restore();
    }
    return;
  }

  // Freeze the last frame once, then throw its pieces at the viewer.
  var key = W + 'x' + H;
  if (shotKey !== key) {
    shot.width = W;
    shot.height = H;
    scene(shot.getContext('2d'), BREAK);
    shotKey = key;
  }
  shards().forEach(function (shard, i) {
    var p = shard.points;
    var mx = (p[0][0] + p[1][0] + p[2][0]) / 3, my = (p[0][1] + p[1][1] + p[2][1]) / 3;
    var age = Math.max(0, t - BREAK - shard.ring * 55) / 1000;
    var dist = Math.hypot(mx - cx, my - cy) || 1;
    var push = age * age * (900 + I.noise(i) * 900);
    var grow = 1 + age * age * (.4 + I.noise(i + 9));
    ctx.save();
    ctx.globalAlpha = 1 - I.span(t, END - 350, END);
    ctx.translate(mx + (mx - cx) / dist * push, my + (my - cy) / dist * push + age * age * 500);
    ctx.rotate((I.noise(i + 4) - .5) * age * 5);
    ctx.scale(grow, grow);
    ctx.translate(-mx, -my);
    path(p);
    ctx.strokeStyle = 'rgba(255,240,200,.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.clip();
    ctx.drawImage(shot, 0, 0, W, H);
    ctx.restore();
  });
  var flash = 1 - I.span(t, BREAK, BREAK + 260);
  if (flash > 0) {
    ctx.fillStyle = 'rgba(255,245,215,' + flash * .8 + ')';
    ctx.fillRect(0, 0, W, H);
  }
}
return { end: END, skipTo: CRACK, draw: draw };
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
    window.removeEventListener('keydown', onKey);
    root.classList.remove('intro-lock');
    intro.remove();
    try { sessionStorage.setItem('miniplay.intro.v1', '1'); } catch (error) { /* private mode */ }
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
  window.addEventListener('keydown', onKey);
  intro.addEventListener('click', skip);
  startTime = performance.now();
  guard = window.setTimeout(finish, scene.end + 1500); // covers stalled frames
  frame = window.requestAnimationFrame(loop);
})();
