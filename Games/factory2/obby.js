'use strict';
// Counterfeit Tycoon 2 — The Obby: a long parkour course in The Outline, through the green gate in the lobby.
// Floating blocks over an abyss. Space jumps one-tile gaps, blue platforms move and carry you,
// yellow ones blink in and out. Fall and you're back at the last checkpoint flag.

CITY_ASSETS.push('map/if_abyss', 'map/if_plat', 'map/if_cp', 'map/if_fin', 'map/plat_move_0', 'map/plat_move_1', 'map/plat_blink',
  'map/plat_warn', 'map/plat_ghost', 'map/flag_off', 'map/flag_on_0', 'map/flag_on_1', 'map/trophy',
  ...[0, 1, 2, 3, 4, 5].map(f => `map/obby_gate_${f}`));

const inObby = () => !!(MAP && MAP.voidRoom === 'obby');

function buildObby() {
  const W = 96, H = 14, r = voidRoom('obby', W, H), room = r.room, G = room.grid;
  room.interior.title = 'The Outline · Obby';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) G[y][x] = 'if_abyss';
  const plat = (x0, y0, x1 = x0, y1 = y0, t = 'if_plat') => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) G[y][x] = t; };
  // start pad (the mat on its left edge takes you back to the lobby)
  plat(1, 5, 4, 9); G[7][0] = 'mat';
  // stepping stones: every gap is one tile, so jump (Space) over each one
  for (const [x, y] of [[6, 7], [8, 7], [8, 5], [10, 5], [12, 5], [12, 7], [12, 9], [14, 9], [16, 9]]) plat(x, y);
  // a skinny winding bridge
  plat(17, 9, 20, 9); plat(20, 4, 20, 8); plat(21, 4, 24, 4); plat(24, 5, 24, 7); plat(25, 7, 26, 7);
  room.cps = [];
  const cp = (x0, y0, x1, y1) => { plat(x0, y0, x1, y1, 'if_cp'); room.cps.push({ x0, y0, x1, y1, rx: x0 + 1, ry: y0 + 1 }); };
  cp(27, 6, 29, 8);
  // the ferry: a 2x2 platform sliding across a wide gap
  room.movers = [];
  const mover = (w, h, pts, speed, pause = 0.6) => room.movers.push({ w, h, pts, speed, pause, x: pts[0][0], y: pts[0][1] });
  mover(2, 2, [[30, 6], [36, 6]], 2.2);
  plat(38, 6, 40, 8);
  plat(42, 7); plat(44, 7);
  // elevators: ride one up or down, step off when it lines back up with the next stone
  mover(1, 1, [[45, 2], [45, 12]], 2.6, 0.3); plat(46, 7);
  mover(1, 1, [[47, 12], [47, 2]], 2.6, 0.3); plat(48, 7);
  mover(1, 1, [[49, 3], [49, 11]], 3.4, 0.2);
  cp(50, 6, 52, 8);
  // blinking bridge: the tiles take turns vanishing, orange means it's about to go
  room.blinks = [];
  for (let x = 53; x <= 62; x++) room.blinks.push({ x, y: 7, period: 3.2, on: 2.2, off: (x % 2) * 1.6 });
  cp(63, 6, 65, 8);
  // the big loop: a platform that goes up, all the way across, and back down
  mover(2, 2, [[66, 6], [66, 2], [76, 2], [76, 6]], 2.6, 0.8);
  plat(78, 5, 80, 9);
  plat(82, 7); plat(84, 7);
  // the last one is quick
  mover(1, 1, [[85, 7], [89, 7]], 3.6, 0.35);
  // the finish, with a trophy and the way out
  plat(90, 4, 94, 10, 'if_fin'); G[7][95] = 'mat';
  room.trophy = { x: 93, y: 7 };
  room.blocked.add(7 * W + 93);
  r.act(93, 7, () => toast(S.obbyBest ? `Your best: ${S.obbyBest.toFixed(1)}s` : 'Finish the course to set a time.', 'good'));
  room.fin = { x0: 90, y0: 4, x1: 94, y1: 10 };
  room.p = { x: 3, y: 7, tx: 3, ty: 7, dir: 'right', walkT: 0 };
  room.clock = 0; room.cpIdx = -1; room.falls = 0; room.run = null;
  obbyMove(room, 0);
  return room;
}
function enterObby() {
  const lobby = MAP, room = buildObby();
  room.backTo = { map: lobby, x: 14, y: 4 };
  room.warp = 0.7;
  room.outside = lobby.outside;
  MAP = room; keysDown.clear();
  S.stats.obbyTries = (S.stats.obbyTries || 0) + 1;
  toast('THE OBBY — Space to jump the gaps, ride the blue platforms, don’t fall. The mat takes you back.', 'good');
}

// ------------------------------------------------------------------ platforms
// movers go back and forth along their points at a steady speed, waiting a moment at each end
function moverAt(mv, t) {
  const segs = [];
  let L = 0;
  for (let i = 1; i < mv.pts.length; i++) { const [ax, ay] = mv.pts[i - 1], [bx, by] = mv.pts[i]; const l = Math.hypot(bx - ax, by - ay); segs.push([ax, ay, bx, by, l]); L += l; }
  const P = mv.pause * mv.speed, cyc = 2 * L + 2 * P;
  let u = (t * mv.speed) % cyc;
  u = u < P ? 0 : u < P + L ? u - P : u < 2 * P + L ? L : cyc - u;
  for (const [ax, ay, bx, by, l] of segs) {
    if (u <= l) return [ax + (bx - ax) * u / l, ay + (by - ay) * u / l];
    u -= l;
  }
  return mv.pts[mv.pts.length - 1];
}
function obbyMove(m, dt, carry) {
  m.clock += dt;
  for (const mv of m.movers) {
    const [nx, ny] = moverAt(mv, m.clock), dx = nx - mv.x, dy = ny - mv.y;
    mv.x = nx; mv.y = ny;
    if (mv === carry) { const p = m.p; p.x += dx; p.tx += dx; p.y += dy; p.ty += dy; }  // you ride along
  }
  for (const b of m.blinks) {
    const ph = (m.clock + b.off) % b.period;
    b.solid = ph < b.on; b.warn = b.solid && b.on - ph < 0.6;
  }
}
// what's under the middle of your feet
function moverUnder(m, p) {
  const cx = p.x + 0.5, cy = p.y + 0.5;
  return m.movers.find(mv => cx > mv.x - 0.2 && cx < mv.x + mv.w + 0.2 && cy > mv.y - 0.2 && cy < mv.y + mv.h + 0.2) || null;
}
function obbySolid(m, p) {
  const tx = Math.floor(p.x + 0.5), ty = Math.floor(p.y + 0.5), t = tileAt(tx, ty);
  if (t && t !== 'if_abyss') return true;
  if (moverUnder(m, p)) return true;
  return m.blinks.some(b => b.solid && b.x === tx && b.y === ty);
}
const inRect = (p, R) => { const cx = p.x + 0.5, cy = p.y + 0.5; return cx >= R.x0 && cx < R.x1 + 1 && cy >= R.y0 && cy < R.y1 + 1; };

function obbyTick(dt) {
  const m = MAP;
  if (!inObby()) return;
  const p = m.p;
  m.path.length = 0;  // no click-to-walk out here, it would stroll you straight into the abyss
  if (m.fall) {  // tumbling into the void, then back to the last flag
    m.fall.t += dt; p.jumpT = 0; p.tx = p.x; p.ty = p.y; keysDown.clear();
    obbyMove(m, dt, null);
    if (m.fall.t > 0.75) {
      const c = m.cps[m.cpIdx], [rx, ry] = c ? [c.rx, c.ry] : [3, 7];
      p.x = p.tx = rx; p.y = p.ty = ry; p.dir = 'right'; p.walkT = 0;
      m.fall = null; m.warp = 0.3;
    }
    return;
  }
  const grounded = !(p.jumpT > 0);
  obbyMove(m, dt, grounded ? moverUnder(m, p) : null);
  if (grounded && !obbySolid(m, p)) {
    m.fall = { t: 0, x: p.x, y: p.y, dir: p.dir };
    m.falls++; S.stats.obbyFalls = (S.stats.obbyFalls || 0) + 1;
    if (m.falls === 1 || m.falls % 5 === 0) toast(['Into the void!', 'Down you go.', 'The abyss says hi.', 'Gravity: 1, You: 0.'][m.falls % 4], 'bad');
    return;
  }
  // stepped off a moving platform onto solid ground: settle back onto the grid
  if (grounded && !moverUnder(m, p) && p.x === p.tx && p.y === p.ty && (p.tx % 1 || p.ty % 1)) { p.tx = Math.round(p.tx); p.ty = Math.round(p.ty); }
  // the clock starts when you leave the start pad
  if (!m.run && p.x > 4.6) m.run = { t0: m.clock, falls0: m.falls };
  m.cps.forEach((c, i) => {
    if (i > m.cpIdx && inRect(p, c)) { m.cpIdx = i; toast(`Checkpoint ${i + 1}/${m.cps.length}!`, 'good'); }
  });
  if (m.run && !m.run.done && inRect(p, m.fin)) {
    const t = m.clock - m.run.t0, clean = m.falls === m.run.falls0;
    m.run.done = t;
    const best = !S.obbyBest || t < S.obbyBest;
    if (best) S.obbyBest = t;
    S.stats.obbyClears = (S.stats.obbyClears || 0) + 1;
    if (clean) S.stats.obbyFlawless = (S.stats.obbyFlawless || 0) + 1;
    toast(`FINISHED in ${t.toFixed(1)}s${best ? ' — new best!' : ''}${clean ? ' Not a single fall!' : ` (${m.falls - m.run.falls0} falls)`}`, 'good');
    m.confetti = 2.5;
  }
  if (m.confetti > 0) m.confetti -= dt;
}

// ------------------------------------------------------------------ drawing
function drawObby(g, items) {
  const m = MAP, f2 = Math.floor(mapAnim * 4) % 2;
  // the rails the movers ride on, then the platforms themselves (under everything else)
  g.strokeStyle = 'rgba(120,220,255,0.22)'; g.lineWidth = 2; g.setLineDash([4, 6]);
  for (const mv of m.movers) {
    g.beginPath();
    mv.pts.forEach(([x, y], i) => { const px = (x + mv.w / 2) * MT, py = (y + mv.h / 2) * MT; i ? g.lineTo(px, py) : g.moveTo(px, py); });
    g.stroke();
  }
  g.setLineDash([]);
  for (const b of m.blinks) {
    const k = !b.solid ? 'plat_ghost' : b.warn && Math.floor(mapAnim * 10) % 2 ? 'plat_warn' : 'plat_blink';
    g.drawImage(IMG[`map/${k}`], b.x * MT, b.y * MT);
  }
  for (const mv of m.movers) for (let i = 0; i < mv.w; i++) for (let j = 0; j < mv.h; j++)
    g.drawImage(IMG[`map/plat_move_${f2}`], Math.round((mv.x + i) * MT), Math.round((mv.y + j) * MT));
  // checkpoint flags and the trophy
  m.cps.forEach((c, i) => items.push({ y: c.y0, draw: () => g.drawImage(IMG[i <= m.cpIdx ? `map/flag_on_${f2}` : 'map/flag_off'], (c.x1) * MT, c.y0 * MT - 8) }));
  const T = m.trophy;
  items.push({ y: T.y, draw: () => {
    g.fillStyle = `rgba(255,220,90,${0.18 + 0.1 * Math.sin(mapAnim * 4)})`;
    g.beginPath(); g.ellipse(T.x * MT + 16, T.y * MT + 26, 20, 7, 0, 0, Math.PI * 2); g.fill();
    g.drawImage(IMG['map/trophy'], T.x * MT, T.y * MT - 4 + Math.round(Math.sin(mapAnim * 3) * 2));
  } });
  // falling: you shrink and spin away into the dark
  if (m.fall) {
    const F = m.fall, t = Math.min(1, F.t / 0.75), s = 1 - t, px = F.x * MT + 16, py = F.y * MT + 16 + t * 20;
    items.push({ y: -1, draw: () => {
      g.save(); g.globalAlpha = 1 - t * 0.6; g.translate(px, py); g.rotate(t * Math.PI * 3); g.scale(s, s);
      g.drawImage(IMG[`map/player_${fitNow()}_${F.dir}_0`], -16, -16, 32, 32);
      g.restore();
    } });
  }
  // confetti at the finish
  if (m.confetti > 0) {
    const cols = ['#f2c53d', '#e5534b', '#7fc46a', '#6fc3ff', '#ff78dc'];
    items.push({ y: 99, draw: () => {
      for (let i = 0; i < 60; i++) {
        const a = i * 2.39, sp = 40 + (i * 37) % 70, age = 2.5 - m.confetti;
        g.fillStyle = cols[i % 5];
        g.fillRect(Math.round(T.x * MT + 16 + Math.cos(a) * sp * age), Math.round(T.y * MT + Math.sin(a) * sp * age * 0.6 + age * age * 30), 4, 4);
      }
    } });
  }
}
function drawObbyHud(g) {
  const m = MAP;
  const t = m.run ? (m.run.done !== undefined ? m.run.done : m.clock - m.run.t0) : 0;
  const txt = `⏱ ${t.toFixed(1)}s  ·  Flags ${m.cpIdx + 1}/${m.cps.length}  ·  Falls ${m.falls}${S.obbyBest ? `  ·  Best ${S.obbyBest.toFixed(1)}s` : ''}`;
  g.font = '18px VT323, monospace'; g.textAlign = 'left'; g.textBaseline = 'middle';
  const w = g.measureText(txt).width + 14;
  g.fillStyle = '#000c'; g.fillRect(8, 30, w, 22);
  g.fillStyle = m.run && m.run.done !== undefined ? '#7fc46a' : '#ffe9a3'; g.fillText(txt, 15, 41);
  if (!m.run) {
    const hint = 'SPACE jumps a 1-tile gap · blue platforms carry you · orange = about to vanish';
    const hw = g.measureText(hint).width + 14;
    g.fillStyle = '#000b'; g.fillRect(mcv.width / 2 - hw / 2, mcv.height - 56, hw, 22);
    g.fillStyle = '#ffe9a3'; g.textAlign = 'center'; g.fillText(hint, mcv.width / 2, mcv.height - 45);
  }
}

ACH.push(
  ['obby', 'Parkour!', 'Finish the obby in The Outline.', () => (S.stats.obbyClears || 0) >= 1],
  ['flawless', 'Didn’t Even Wobble', 'Finish the obby without falling once.', () => (S.stats.obbyFlawless || 0) >= 1],
);
