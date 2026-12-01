'use strict';
// Counterfeit Tycoon 2 — Hollow Purple as a tool you can use anywhere, like the Collector.
// You learn it by taking his Hollow Purple in The Outline (or from the dev menu). Pick it on the hotbar, F or click to cast.
// Blue and Red spin up at your sides, merge into a sphere, and it tears 14 tiles across the map:
// craters in the ground, trees and benches gone, buildings scorched and burning, cars wrecked.
// Everyone nearby gets a "!" and runs. If it hurts anybody, someone calls the cops, and armed officers
// chase you on foot and shoot. Lose them (get far away or duck inside somewhere) or get busted.
// All the art here is its own city-map set (tools/make_city_assets.py: city_purple), not the battle fx.

// nothing is ever held for Hollow Purple: its hand sprite is an empty image, so no stick-with-an-orb can show up
IMG['map/tool_purple'] = document.createElement('canvas');
CITY_ASSETS.push('map/hp_beam_0', 'map/hp_beam_1', 'map/hp_scorch', 'map/hp_wreck', 'map/hp_alert', 'map/hp_muzzle', 'map/hp_bullet',
  ...[0, 1, 2, 3].flatMap(f => [`map/hp_blue_${f}`, `map/hp_red_${f}`, `map/hp_orb_${f}`]),
  ...[0, 1, 2].flatMap(f => [`map/hp_spark_${f}`, `map/hp_crater_${f}`, `map/hp_fire_${f}`]),
  ...[0, 1, 2, 3, 4, 5].map(f => `map/hp_boom_${f}`), 'map/hp_down_0', 'map/hp_down_1',
  ...['down', 'up', 'left', 'right'].flatMap(d => [0, 1].map(f => `map/officer_${d}_${f}`)));

TOOLS.purple = { name: 'Hollow Purple', dmg: 80, reach: 1.3, knock: 3, color: '#d8b0ff', word: 'PURPLE!', noHold: true, hint: 'F or click to cast', cdKey: 'cityPurple', cd: 4 };
TOOL_ORDER.push('purple');
const HP_RANGE = 14, HP_SPEED = 32, HP_CD = 4, HP_FIRE = 1.0, HP_LIVES = 5;

// ------------------------------------------------------------------ learning it
function learnPurple(quiet) {
  if (!S) return;
  S.tools = S.tools || {};
  if (S.tools.purple) return;
  S.tools.purple = true; save();
  if (!quiet) toast('You remember exactly how he did it. You learned HOLLOW PURPLE! It’s on your hotbar: pick it, then F or click to cast.', 'good');
}
// taking his Hollow Purple teaches it to you
const _endBattle = endBattle;
endBattle = function () {
  const lost = !(battle && battle.caster === 'me');
  _endBattle();
  if (lost) setTimeout(() => learnPurple(false), 1600);
};
// casting it: F with the tool out (the maid + rubber duck version still works the old way)
const _attack = attack;
attack = function () {
  if (toolNow() === 'purple' && !uwuPurpleReady()) return castPurple();
  return _attack();
};

// the map you're really in: rooms and The Outline hang off the city they were entered from
function cityOf(m) { while (m && m.interior && m.outside) m = m.outside; return m && !m.interior ? m : null; }

function castPurple(aim) {
  const m = MAP, p = m && m.p;
  if (!p || $('mapView').hidden || talkOpen || m.open || (typeof chatOpen !== 'undefined' && chatOpen) || battle || driving() || m.fall) return;
  if (m.hp) return;
  S.cd = S.cd || {};
  if ((S.cd.cityPurple || 0) > S.time) return toast(`Hollow Purple is recharging… ${Math.ceil(S.cd.cityPurple - S.time)}s`, '');
  S.cd.cityPurple = S.time + (S.dev && S.devNoCd ? 0.3 : HP_CD);  // dev: no recharge
  m.pops = m.pops || [];
  m.path = [];
  m.hp = { t: 0, dist: 0, sparks: [], hurt: 0, wrecked: 0, knocked: 0, aim };
  S.stats.cityPurple = (S.stats.cityPurple || 0) + 1;
  m.pops.push({ x: p.x + 0.5, y: p.y - 0.9, txt: 'Blue…', t: 0, col: '#8fc8ff' });
  alertAround(m, p.x, p.y, 8);  // everybody feels it coming
}

// ------------------------------------------------------------------ people noticing, running, getting hurt
function alertAround(m, x, y, r) {
  for (const o of [...(m.peds || []), ...(m.strays || [])]) {
    if (o.inside || o.hurt || Math.hypot(o.x - x, o.y - y) > r) continue;
    if (!(o.alert > 0)) o.alert = 1.4;
    o.flee = { t: 4 + Math.random() * 3, fx: x, fy: y };
  }
}
// called from lifeTick for anyone with .flee: run directly away until the fear wears off
function pedFlee(o, dt) {
  const F = o.flee;
  F.t -= dt;
  if (F.t <= 0) {  // calm down and head back to your usual route
    o.flee = null;
    if (o.route && o.route.length) { const [rx, ry] = o.route[o.ri]; o.tx = rx; o.ty = ry; }
    return false;
  }
  let ux = o.x - F.fx, uy = o.y - F.fy;
  const d = Math.hypot(ux, uy) || 1; ux /= d; uy /= d;
  const sp = 3.3 * dt, ok = (x, y) => walkable(Math.round(x), Math.round(y));
  const nx = o.x + ux * sp, ny = o.y + uy * sp;
  if (ok(nx, ny)) { o.x = nx; o.y = ny; }
  else if (ok(nx, o.y)) o.x = nx;
  else if (ok(o.x, ny)) o.y = ny;
  else { F.fx = o.x - uy * 3; F.fy = o.y + ux * 3; }  // cornered: try running sideways
  o.d = Math.abs(ux) > Math.abs(uy) ? [Math.sign(ux), 0] : [0, Math.sign(uy)];
  o.walkT = (o.walkT || 0) + dt; o.pause = 0; o.tx = o.x; o.ty = o.y;
  return true;
}

// ------------------------------------------------------------------ the blast
function purpleTick(dt) {
  const m = MAP;
  if (!m) return;
  if (S && S.stats && S.stats.hollowed >= 1) learnPurple(true);  // for saves that already fought him
  for (const o of [...(m.peds || []), ...(m.strays || [])]) {
    if (o.alert > 0) o.alert -= dt;
    if (o.hurt && S.time - o.hurt > 25) { o.hurt = 0; o.flee = { t: 5, fx: o.x - o.d[0], fy: o.y - o.d[1] }; o.alert = 1; }  // gets up and limps off fast
  }
  if (m.fires) { for (const f of m.fires) f.life -= dt; m.fires = m.fires.filter(f => f.life > 0); }
  const c = m.hp;
  if (c) castStep(m, c, dt);
  wantedTick(dt);
}
function castStep(m, c, dt) {
  const p = m.p, prevT = c.t;
  c.t += dt;
  if (prevT < 0.4 && c.t >= 0.4) m.pops.push({ x: p.x + 0.5, y: p.y - 0.9, txt: 'Red…', t: 0, col: '#ff9a93' });
  if (prevT < 0.85 && c.t >= 0.85) m.pops.push({ x: p.x + 0.5, y: p.y - 1.2, txt: 'HOLLOW PURPLE!', t: 0, col: '#d8b0ff', big: true });
  if (c.t < HP_FIRE) return;
  if (!c.fired) {  // fire from wherever you are now: at the cursor if you clicked, otherwise the way you're facing
    c.fired = true; c.ox = Math.round(p.x); c.oy = Math.round(p.y); c.dir = c.aim || DIR_V[p.dir]; c.done = 0;
    const [ax, ay] = c.dir, lim = (d, o, max) => d > 0 ? (max - o) / d : d < 0 ? o / -d : Infinity;
    c.maxD = Math.max(0, Math.min(HP_RANGE, lim(ax, c.ox, m.w - 1), lim(ay, c.oy, m.h - 1)));  // stops at the edge of the map
    m.shakeT = 0.3;
  }
  const [dx, dy] = c.dir;
  if (!c.done) {
    const prev = c.dist;
    c.dist = Math.min(c.maxD, c.dist + HP_SPEED * dt);
    // every half tile along the line, so diagonal shots leave a solid trench
    for (let k = Math.max(1, Math.ceil(prev * 2) / 2); k <= c.dist; k += 0.5) blastTile(m, c, c.ox + dx * k, c.oy + dy * k);
    blastThings(m, c);
    for (let i = 0; i < 4; i++) c.sparks.push({ x: c.ox + dx * c.dist + 0.5 + (Math.random() - 0.5) * 0.8, y: c.oy + dy * c.dist + 0.3 + (Math.random() - 0.5) * 0.8, vx: (Math.random() - 0.5) * 3 - dx * 2, vy: (Math.random() - 0.5) * 3 - dy * 2, life: 0.4 + Math.random() * 0.3 });
    if (c.dist >= c.maxD) { c.done = c.t; c.bx = c.ox + dx * c.dist; c.by = c.oy + dy * c.dist; m.shakeT = 0.5; afterBlast(m, c); }
  }
  for (const s of c.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
  c.sparks = c.sparks.filter(s => s.life > 0);
  if (c.done && c.t - c.done > 0.6) m.hp = null;
}
// one tile of the path, plus the tiles either side of it
function blastTile(m, c, x, y) {
  const [dx, dy] = c.dir;
  m.scars = m.scars || [];
  for (const o of [-1, 0, 1]) {  // the tile on the line and one either side of it
    const tx = Math.round(x - dy * o), ty = Math.round(y + dx * o), t = tileAt(tx, ty);
    if (!t || t === 'water') continue;
    if (m.scars.some(s => s.x === tx && s.y === ty)) continue;
    const onBuilding = !m.interior && m.blocks && blockAt(tx, ty);
    m.scars.push({ x: tx, y: ty, k: onBuilding || t.startsWith('iw_') ? 'scorch' : 'crater', v: (tx * 7 + ty * 3) % 3 });
    if ((onBuilding || Math.random() < 0.25) && !m.voidRoom) (m.fires = m.fires || []).push({ x: tx + Math.random() * 0.5, y: ty + 0.3 + Math.random() * 0.4, life: 10 + Math.random() * 14 });
    // trees, benches, lamps, furniture: gone
    if (!m.voidRoom) for (const d of [...m.deco.values()]) {
      if (tx < d.x || tx >= d.x + Math.max(1, d.sz) || ty < d.y || ty >= d.y + Math.max(1, d.sz)) continue;
      if (m.interact && m.interact.has(d.y * m.w + d.x)) continue;  // keep counters and doors working
      for (let i = 0; i < Math.max(1, d.sz); i++) for (let j = 0; j < Math.max(1, d.sz); j++) m.blocked.delete((d.y + j) * m.w + d.x + i);
      m.deco.delete(d.y * m.w + d.x); m.cache = null; c.knocked++;
    }
  }
  if (m.scars.length > 700) m.scars.splice(0, m.scars.length - 700);
}
// anything standing in the beam
function blastThings(m, c) {
  const [dx, dy] = c.dir;
  const inBeam = (x, y, w = 1.2) => { const a = (x - c.ox) * dx + (y - c.oy) * dy, off = Math.abs((x - c.ox) * dy - (y - c.oy) * dx); return a > 0.3 && a <= c.dist + 0.5 && off < w; };
  for (const o of m.peds || []) if (!o.inside && !o.hurt && inBeam(o.x, o.y)) {
    o.hurt = S.time; o.flee = null; o.alert = 0; c.hurt++;
    m.pops.push({ x: o.x + 0.5, y: o.y - 0.4, txt: 'OW!', t: 0, col: '#ff6b6b' });
    if (o.dog) o.dog.moving = false;
  }
  for (const o of m.strays || []) if (inBeam(o.x, o.y)) { o.flee = { t: 6, fx: o.x - dy, fy: o.y + dx }; o.alert = 1.5; }  // dogs get blown clear, just scared
  for (const list of ['cars', 'cops']) {
    if (!m[list]) continue;
    for (const car of [...m[list]]) if (inBeam(car.x, car.y, 1.3)) {
      m[list] = m[list].filter(q => q !== car);
      (m.scars = m.scars || []).push({ x: Math.round(car.x), y: Math.round(car.y), k: 'wreck', v: 0, top: true });
      (m.fires = m.fires || []).push({ x: car.x + 0.3, y: car.y + 0.2, life: 25 });
      c.hurt++; c.wrecked++;
      m.pops.push({ x: car.x + 0.5, y: car.y - 0.3, txt: list === 'cops' ? 'COP CAR!' : 'CRASH!', t: 0, col: '#ffb15c' });
    }
  }
  if (m.birds) for (const b of m.birds) if (b.state === 'ground' && inBeam(b.x, b.y, 2.5)) { b.state = 'fly'; b.t = 0; b.vx = dx * 5; b.vy = dy * 5 - 2; b.flyFor = 2; S.stats.birds++; }
  if (m.fighters) for (const f of m.fighters) {  // in The Outline it hits like the real thing
    if (f.down > 0 || (c.hitF && c.hitF.has(f)) || !inBeam(f.x, f.y)) continue;
    (c.hitF = c.hitF || new Set()).add(f);
    if (f.kind === 'collector') { m.hp = null; return startHollowPurple(TOOLS.duck, 'me'); }
    hitFighter(f, TOOLS.purple, dx, dy);
  }
}
function afterBlast(m, c) {
  alertAround(m, c.bx, c.by, 12);
  alertAround(m, c.ox, c.oy, 10);
  const city = cityOf(m);
  S.stats.purpleHurt = (S.stats.purpleHurt || 0) + c.hurt;
  if (c.hurt > 0 && city === m) {  // hurt somebody in the city: that's a 911 call
    cs().heat = Math.min(99, cs().heat + 12);
    startWanted(m, c.hurt);
  } else if (c.knocked || c.wrecked) toast('That left a mark.', '');
}

// ------------------------------------------------------------------ the police: armed officers on foot
function startWanted(m, n) {
  const fresh = !m.wanted;
  if (fresh) m.wanted = { t: 0, hits: 0, officers: [], bullets: [], calm: 0, flash: 0 };
  const W = m.wanted, p = m.p, want = Math.min(7, W.officers.length + 2 + Math.min(4, n));
  W.calm = 0;
  for (let tries = 0; tries < 400 && W.officers.length < want; tries++) {
    const a = Math.random() * Math.PI * 2, r = 9 + Math.random() * 7;
    const x = Math.round(p.x + Math.cos(a) * r), y = Math.round(p.y + Math.sin(a) * r);
    if (!walkable(x, y) || W.officers.some(o => o.x === x && o.y === y)) continue;
    W.officers.push({ x, y, path: [], repath: Math.random() * 0.5, cd: 2 + Math.random() * 1.5, dir: 'down', walkT: 0, flash: 0 });
  }
  S.stats.wanted = (S.stats.wanted || 0) + 1;
  toast(fresh ? '🚨 Somebody called 911! Armed officers are coming for you. RUN — or hide inside somewhere.' : '🚨 More officers are on the way!', 'bad');
}
// shortest walking route for an officer (breadth-first, capped so it stays cheap on big maps)
function officerPath(m, sx, sy, gx, gy) {
  const K = (x, y) => y * m.w + x, prev = new Map([[K(sx, sy), -1]]), q = [[sx, sy]];
  for (let i = 0; i < q.length && i < 2500; i++) {
    const [x, y] = q[i];
    if (x === gx && y === gy) {
      const path = []; let k = K(x, y);
      while (k !== -1 && k !== K(sx, sy)) { path.unshift([k % m.w, Math.floor(k / m.w)]); k = prev.get(k); }
      return path;
    }
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ax, ny = y + ay;
      if (prev.has(K(nx, ny)) || !walkable(nx, ny)) continue;
      prev.set(K(nx, ny), K(x, y)); q.push([nx, ny]);
    }
  }
  return [];
}
function wantedTick(dt) {
  const city = cityOf(MAP), W = city && city.wanted;
  if (!W) return;
  const here = MAP === city, p = city.p;
  W.t += dt; W.flash = Math.max(0, W.flash - dt);
  if (!here) W.calm += dt * 1.6;  // hiding indoors: they lose track of you faster
  else {
    let nearest = 99;
    for (const o of W.officers) {
      const dxp = p.x - o.x, dyp = p.y - o.y, d = Math.hypot(dxp, dyp);
      nearest = Math.min(nearest, d);
      o.flash = Math.max(0, o.flash - dt); o.cd -= dt; o.repath -= dt;
      if (o.repath <= 0) { o.repath = 0.6; o.path = officerPath(city, Math.round(o.x), Math.round(o.y), Math.round(p.x), Math.round(p.y)); }
      if (d > 2.2 && o.path.length) {  // close in
        const [nx, ny] = o.path[0], mx = nx - o.x, my = ny - o.y, md = Math.hypot(mx, my);
        const st = Math.min(md, 3.4 * dt);
        if (md > 0.001) { o.x += mx / md * st; o.y += my / md * st; o.dir = Math.abs(mx) > Math.abs(my) ? (mx > 0 ? 'right' : 'left') : (my > 0 ? 'down' : 'up'); }
        if (md <= 0.02) o.path.shift();
        o.walkT += dt;
      } else o.walkT = 0;
      if (d < 7.5 && o.cd <= 0) {  // stop, aim, fire
        o.cd = 1.7 + Math.random() * 1.2; o.flash = 0.12;
        o.dir = Math.abs(dxp) > Math.abs(dyp) ? (dxp > 0 ? 'right' : 'left') : (dyp > 0 ? 'down' : 'up');
        const sp = 11, lead = (Math.random() - 0.5) * 2.2;  // not great shots
        W.bullets.push({ x: o.x + 0.5, y: o.y + 0.35, vx: (dxp + lead) / d * sp, vy: (dyp + lead) / d * sp, life: d / sp + 0.4 });
      }
    }
    W.calm = nearest > 12 ? W.calm + dt : 0;
    for (const b of W.bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life > 0 && !(p.jumpT > 0) && !(S.dev && S.devGod) && Math.hypot(b.x - (p.x + 0.5), b.y - (p.y + 0.35)) < 0.45) {  // jumping dodges bullets
        b.life = 0; W.hits++; W.flash = 0.35; city.shakeT = 0.25;
        (city.pops = city.pops || []).push({ x: p.x + 0.5, y: p.y - 0.4, txt: 'HIT!', t: 0, col: '#ff4a4a', big: true });
        if (W.hits >= HP_LIVES) return busted(city);
      }
    }
    W.bullets = W.bullets.filter(b => b.life > 0);
  }
  if (W.calm >= 10 || W.t > 150) {
    city.wanted = null;
    toast(here ? 'You lost the cops. For now.' : 'The sirens fade away. They lost you.', 'good');
    S.stats.escapes = (S.stats.escapes || 0) + 1;
  }
}
function busted(city) {
  const fine = Math.round(S.cash * 0.1);
  S.cash -= fine; city.wanted = null;
  cs().heat = Math.min(99, cs().heat + 20);
  toast(`BUSTED! The officers cuff you, confiscate ${fmt(fine)}, and let you go "with a warning".`, 'bad');
  S.stats.busted = (S.stats.busted || 0) + 1;
  save();
}

// ------------------------------------------------------------------ drawing
const _drawDecals = drawDecals;
drawDecals = function (g) {
  _drawDecals(g);
  const m = MAP;
  if (m.scars) for (const s of m.scars) {
    if (s.k === 'wreck') g.drawImage(IMG['map/hp_wreck'], s.x * MT, s.y * MT);
    else g.drawImage(IMG[s.k === 'scorch' ? 'map/hp_scorch' : `map/hp_crater_${s.v}`], s.x * MT, s.y * MT);
  }
};
const _drawVoid = drawVoid;
drawVoid = function (g, items) {
  _drawVoid(g, items);
  const m = MAP, f2 = Math.floor(mapAnim * 4) % 2;
  // people knocked flat, and the "!" over anyone who noticed
  for (const o of m.peds || []) if (o.hurt && !o.inside) items.push({ y: o.y, draw: () => g.drawImage(IMG[`map/hp_down_${f2}`], Math.round(o.x * MT), Math.round(o.y * MT), 32, 32) });
  for (const o of [...(m.peds || []), ...(m.strays || [])]) if (o.alert > 0 && !o.inside) items.push({ y: o.y + 0.05, draw: () => {
    const bob = Math.round(Math.abs(Math.sin(o.alert * 9)) * 3);
    g.drawImage(IMG['map/hp_alert'], Math.round(o.x * MT) + 9, Math.round(o.y * MT) - 26 - bob, 14, 22);
  } });
  if (m.fires) for (const f of m.fires) items.push({ y: f.y, draw: () => {
    g.globalAlpha = Math.min(1, f.life / 3);
    g.drawImage(IMG[`map/hp_fire_${Math.floor(mapAnim * 8 + f.x * 3) % 3}`], Math.round(f.x * MT) + 8, Math.round(f.y * MT) - 6, 16, 24);
    g.globalAlpha = 1;
  } });
  // the police
  const W = m.wanted;
  if (W) {
    for (const o of W.officers) items.push({ y: o.y, draw: () => {
      const px = Math.round(o.x * MT), py = Math.round(o.y * MT) - 4;
      g.drawImage(IMG[`map/officer_${o.dir}_${o.walkT > 0 ? Math.floor(o.walkT * 8) % 2 : 0}`], px, py, 32, 32);
      if (o.flash > 0) { const [ax, ay] = DIR_V[o.dir]; g.drawImage(IMG['map/hp_muzzle'], px + 10 + ax * 14, py + 12 + ay * 12, 12, 12); }
    } });
    items.push({ y: 996, draw: () => { for (const b of W.bullets) g.drawImage(IMG['map/hp_bullet'], Math.round(b.x * MT) - 3, Math.round(b.y * MT) - 3, 6, 6); } });
  }
  // the cast itself
  const c = m.hp;
  if (c) items.push({ y: 997, draw: () => drawPurpleCast(g, m, c) });
}
function drawPurpleCast(g, m, c) {
  const p = m.p, tick = Math.floor(c.t * 12), f4 = tick % 4;
  const at = (k, x, y, s = 2) => { const im = IMG[k]; if (im) g.drawImage(im, Math.round(x - im.width * s / 4), Math.round(y - im.height * s / 4), im.width * s / 2, im.height * s / 2); };
  if (!c.fired) {  // Blue on one side, Red on the other, spiralling in over your head
    const px = p.x * MT + 16, py = p.y * MT + 2 - (typeof jumpHeight === 'function' ? jumpHeight(p) : 0);
    const k = Math.min(1, c.t / 0.85), r = 30 * (1 - Math.max(0, (k - 0.45) / 0.55)), spin = c.t * 7;
    at(`map/hp_blue_${f4}`, px + Math.cos(spin) * r, py + Math.sin(spin) * r * 0.45 - 6);
    if (c.t > 0.4) at(`map/hp_red_${f4}`, px - Math.cos(spin) * r, py - Math.sin(spin) * r * 0.45 - 6);
    if (c.t > 0.85) {
      g.fillStyle = `rgba(216,176,255,${0.35 * Math.sin((c.t - 0.85) * 20) ** 2})`;
      g.beginPath(); g.arc(px, py - 6, 26, 0, Math.PI * 2); g.fill();
      at(`map/hp_orb_${f4}`, px, py - 6, 2.5);
    }
    return;
  }
  const [dx, dy] = c.dir, ox = c.ox * MT + 16, oy = c.oy * MT + 12;
  const ex = (c.ox + dx * c.dist) * MT + 16, ey = (c.oy + dy * c.dist) * MT + 12, len = Math.hypot(ex - ox, ey - oy);
  const fade = c.done ? Math.max(0, 1 - (c.t - c.done) / 0.6) : 1;
  if (len > 2) {  // the beam
    g.save(); g.globalAlpha = fade; g.translate(ox, oy); g.rotate(Math.atan2(dy, dx));
    g.drawImage(IMG[`map/hp_beam_${Math.floor(c.t * 20) % 2}`], 0, -14, len, 28);
    g.restore();
  }
  for (const s of c.sparks) at(`map/hp_spark_${Math.floor(s.life * 10) % 3}`, s.x * MT, s.y * MT, 2);
  if (!c.done) at(`map/hp_orb_${f4}`, ex, ey, 3);
  else {
    const bf = Math.floor((c.t - c.done) * 12);
    if (bf < 6) at(`map/hp_boom_${bf}`, ex, ey, 4);
  }
}
const _drawVoidHud = drawVoidHud;
drawVoidHud = function (g) {
  _drawVoidHud(g);
  const city = cityOf(MAP), W = city && city.wanted;
  if (toolNow() === 'purple') {  // recharge meter under the tool name
    const left = Math.max(0, (S.cd && S.cd.cityPurple || 0) - S.time);
    g.fillStyle = '#000b'; g.fillRect(8, mcv.height - 46, 150, 16);
    g.fillStyle = '#3a2350'; g.fillRect(12, mcv.height - 42, 142, 8);
    g.fillStyle = left > 0 ? '#9b59d0' : '#d8b0ff'; g.fillRect(12, mcv.height - 42, 142 * (1 - left / HP_CD), 8);
  }
  if (!W) return;
  const on = Math.floor(mapAnim * 6) % 2;
  if (W.flash > 0) { g.fillStyle = `rgba(255,40,40,${W.flash})`; g.fillRect(0, 0, mcv.width, mcv.height); }
  g.lineWidth = 6; g.strokeStyle = on ? 'rgba(230,40,50,0.7)' : 'rgba(60,110,240,0.7)'; g.strokeRect(3, 3, mcv.width - 6, mcv.height - 6);
  const txt = `🚨 WANTED  ${'♥'.repeat(Math.max(0, HP_LIVES - W.hits))}${'♡'.repeat(Math.min(HP_LIVES, W.hits))}  ${MAP === city ? (W.calm > 0 ? `losing them… ${Math.ceil(10 - W.calm)}` : 'RUN!') : 'hiding…'}`;
  g.font = '20px VT323, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(txt).width + 20;
  g.fillStyle = on ? '#5a0f14ee' : '#0f1d5aee'; g.fillRect(mcv.width / 2 - w / 2, 32, w, 24);
  g.fillStyle = '#fff'; g.fillText(txt, mcv.width / 2, 45);
};
const _voidTick = voidTick;
voidTick = function (dt) { _voidTick(dt); purpleTick(dt); };

ACH.push(
  ['citypurple', 'Throughout Gary, I Alone', 'Cast Hollow Purple out in a city.', () => (S.stats.cityPurple || 0) >= 1],
  ['escaped', 'Smooth Criminal', 'Lose the cops after using Hollow Purple on the street.', () => (S.stats.escapes || 0) >= 1],
);

// ------------------------------------------------------------------ aiming with the mouse
// With Hollow Purple out, a click fires it at the cursor at any angle. You only turn to face the
// general direction (left/right/up/down). Clicks on the minimap still work normally.
mcv.addEventListener('mousedown', e => {
  if (e.button !== 0 || !MAP || !S || toolNow() !== 'purple' || MAP.open) return;
  const t = mapTileFromEvent(e);
  if (t.mini) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const pt = mapPointFromEvent(e), p = MAP.p;
  const wx = (pt.x + MAP.cam.x) / MT - 0.5, wy = (pt.y + MAP.cam.y) / MT - 0.5;  // cursor, in the same tile units as you
  let ax = wx - p.x, ay = wy - p.y;
  const len = Math.hypot(ax, ay);
  if (len < 0.3) return;
  ax /= len; ay /= len;
  if (MAP.hp || (S.cd && (S.cd.cityPurple || 0) > S.time)) return castPurple();  // just shows the recharge message
  MAP.path = []; MAP.pendingAct = null;
  p.dir = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : (ay > 0 ? 'down' : 'up');
  castPurple([ax, ay]);
}, true);
