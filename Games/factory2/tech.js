'use strict';
// Counterfeit Tycoon 2 — five special techniques, on the hotbar next to Hollow Purple.
//   Slash      eight lightning-fast bright cuts in front of you: people drop, cars get carved up, officers go down.
//              Next to the Collector in the Arena it starts the cutscene fight instead.
//   Teleport   click anywhere nearby: white shimmer over you, a flash where you were, a flash where you land.
//   Blue       a pulling orb at the cursor: people, birds and dropped cash get dragged in; you pocket the cash.
//   Red        a red orb that flies to the cursor and bursts, knocking everything back (hurts people: cops).
//   Domain     Domain Expansion: Infinite Void. A starry void spreads around you and everyone in it freezes.
// The Architect in The Outline teaches them once you've learned Hollow Purple (or use the dev menu).
// Art: techniques_art() in tools/make_city_assets.py.

CITY_ASSETS.push('fx/cut_0', 'fx/cut_1', 'fx/cut_2', 'map/tech_slash', 'map/tech_teleport', 'map/tech_blue', 'map/tech_red', 'map/tech_domain',
  ...[0, 1, 2, 3].map(f => `map/tp_flash_${f}`), ...[0, 1, 2].map(f => `map/tp_spark_${f}`), ...[0, 1, 2, 3, 4].map(f => `map/red_burst_${f}`));

Object.assign(TOOLS, {
  slash: { name: 'Slash', dmg: 12, reach: 2.5, knock: 0.6, color: '#9fe6ff', word: 'SLASH!', fx: 'slash', noHold: true, tech: true, hint: 'F or click: eight cuts', cdKey: 'slash', cd: 1.1 },
  teleport: { name: 'Teleport', noHold: true, tech: true, hint: 'click where to go (F: forward)', cdKey: 'tp', cd: 0.7 },
  blue: { name: 'Blue', noHold: true, tech: true, hint: 'click to pull everything in', cdKey: 'blue', cd: 6 },
  red: { name: 'Red', noHold: true, tech: true, hint: 'click to blast them away', cdKey: 'red', cd: 4 },
  domain: { name: 'Domain Expansion', noHold: true, tech: true, hint: 'F or click: Infinite Void', cdKey: 'domain', cd: 20 },
});
const TECHS = ['slash', 'teleport', 'blue', 'red', 'domain'];
TOOL_ORDER.push(...TECHS);

function learnTechniques(quiet) {
  S.tools = S.tools || {};
  if (TECHS.every(t => S.tools[t])) return;
  for (const t of TECHS) S.tools[t] = true;
  save();
  if (!quiet) toast('You learned 5 techniques: Slash, Teleport, Blue, Red and Domain Expansion! They’re on your hotbar.', 'good');
}
// the Architect teaches them, once you've taken (and learned) Hollow Purple
const _buildLobby = buildLobby;
buildLobby = function () {
  const room = _buildLobby(), k = 3 * room.w + 3, orig = room.interact.get(k);
  room.interact.set(k, () => {
    if (!(S.tools && S.tools.purple) || TECHS.every(t => S.tools[t])) return orig();
    openTalk('The Architect', 'assets/buyers/architect.png', [
      'You took his Hollow Purple and stood back up. Then you learned it.', 'Nobody has ever done that.',
      'I drew five more things for him, a long time ago. He never used them.', 'A cut so fast it happens eight times.',
      'A step that skips the space in between.', 'Blue, which pulls. Red, which pushes.', 'And a room with nothing in it but everything.',
      'Take them. They’re on your hotbar.'], () => learnTechniques(false));
  });
  return room;
};

// ------------------------------------------------------------------ using them
const techCdLeft = t => Math.max(0, ((S.cd && S.cd[TOOLS[t].cdKey]) || 0) - S.time);
function techReady(t) {
  S.cd = S.cd || {};
  const left = techCdLeft(t);
  if (left > 0) { toast(`${TOOLS[t].name} is recharging… ${left < 1 ? left.toFixed(1) : Math.ceil(left)}s`, ''); return false; }
  S.cd[TOOLS[t].cdKey] = S.time + (S.dev && S.devNoCd ? 0.2 : TOOLS[t].cd);
  return true;
}
function techBlocked() {
  const m = MAP;
  return !m || !m.p || $('mapView').hidden || talkOpen || m.open || (typeof chatOpen !== 'undefined' && chatOpen) || battle || driving() || m.fall;
}
// aim: a point on the map in tile units (same units as your position), or null = straight ahead
function useTech(t, aim) {
  if (techBlocked()) return;
  const m = MAP, p = m.p;
  if (aim) { const ax = aim[0] - p.x, ay = aim[1] - p.y; if (Math.hypot(ax, ay) > 0.3) p.dir = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : (ay > 0 ? 'down' : 'up'); }
  const [fx, fy] = DIR_V[p.dir];
  if (t === 'slash') {
    const col = m.fighters && m.fighters.find(f => f.kind === 'collector');
    if (col && Math.hypot(col.x - p.x, col.y - p.y) < 3) return startHollowPurple(TOOLS.slash);  // the real fight
    if (m.slash) return;
    let dx = fx, dy = fy;
    if (aim) { dx = aim[0] - p.x; dy = aim[1] - p.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; }
    if (!techReady(t)) return;
    m.pops = m.pops || [];  // the city has no floating-text list until something makes one
    m.slash = { t: 0, dx, dy, done: 0, cuts: [], hurt: 0, carHits: new Map() };
    S.stats.slashes = (S.stats.slashes || 0) + 1;
    return;
  }
  if (t === 'teleport') {
    let to = null;
    if (aim) {
      const tx = Math.round(aim[0]), ty = Math.round(aim[1]);
      if (Math.hypot(tx - p.x, ty - p.y) > 14) return toast('Too far to teleport. Pick somewhere closer.', '');
      if (!walkable(tx, ty)) return toast('You can’t teleport there.', '');
      to = [tx, ty];
    } else {  // straight ahead, as far as there's floor (up to 6 tiles)
      for (let k = 6; k >= 1 && !to; k--) { const tx = Math.round(p.x) + fx * k, ty = Math.round(p.y) + fy * k; if (walkable(tx, ty)) to = [tx, ty]; }
      if (!to) return toast('Nowhere to teleport ahead of you.', '');
    }
    if (!techReady(t)) return;
    m.tp = { t: 0, from: [p.x, p.y], to, moved: false };
    m.path = []; keysDown.clear();
    S.stats.teleports = (S.stats.teleports || 0) + 1;
    return;
  }
  if (t === 'blue') {
    if (m.blueOrb) return;
    const at = aim || [p.x + fx * 4, p.y + fy * 4];
    if (!techReady(t)) return;
    m.blueOrb = { t: 0, x: at[0], y: at[1], got: 0 };
    (m.pops = m.pops || []).push({ x: at[0] + 0.5, y: at[1] - 0.8, txt: 'Cursed Technique Lapse: BLUE', t: 0, col: '#8fc8ff' });
    return;
  }
  if (t === 'red') {
    if (m.redOrb) return;
    let dx = fx, dy = fy, max = 8;
    if (aim) { dx = aim[0] - p.x; dy = aim[1] - p.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; max = Math.min(10, Math.max(2, d)); }
    if (!techReady(t)) return;
    m.redOrb = { t: 0, ox: p.x, oy: p.y, dx, dy, dist: 0, max, trail: [] };
    (m.pops = m.pops || []).push({ x: p.x + 0.5, y: p.y - 0.9, txt: 'Reversal: RED', t: 0, col: '#ff9a93' });
    return;
  }
  if (t === 'domain') {
    if (m.domain) return;
    if (!techReady(t)) return;
    m.domain = { t: 0, x: p.x + 0.5, y: p.y + 0.5, r: 0, stars: Array.from({ length: 140 }, () => ({ a: Math.random() * Math.PI * 2, d: Math.sqrt(Math.random()), tw: Math.random() * 6, big: Math.random() < 0.12 })) };
    (m.pops = m.pops || []).push({ x: p.x + 0.5, y: p.y - 0.9, txt: 'Domain Expansion…', t: 0, col: '#e8e0ff' });
    S.stats.domains = (S.stats.domains || 0) + 1;
  }
}
// F key and clicks go to the technique you have out
const _techAttack = attack;
attack = function () {
  const t = toolNow();
  if (t && TOOLS[t].tech) return useTech(t, null);
  return _techAttack();
};
mcv.addEventListener('mousedown', e => {
  if (e.button !== 0 || !MAP || !S) return;
  const t = toolNow();
  if (!t || !TOOLS[t].tech || MAP.open) return;
  const tile = mapTileFromEvent(e);
  if (tile.mini) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const pt = mapPointFromEvent(e);
  useTech(t, [(pt.x + MAP.cam.x) / MT - 0.5, (pt.y + MAP.cam.y) / MT - 0.5]);
}, true);

// ------------------------------------------------------------------ holding people still (Blue pulls them, the Domain freezes them)
const _pedFlee = pedFlee;
pedFlee = function (o, dt) {
  if (o.hold > S.time) return true;  // not moving on their own
  if (o.flee && o.flee.t > 500) o.flee.t = 3 + Math.random() * 2;  // released: now they run
  return _pedFlee(o, dt);
};
function holdPerson(o, cx, cy, secs) {
  o.hold = S.time + secs;
  if (!o.flee || o.flee.t < 500) o.flee = { t: 999, fx: cx, fy: cy };
  o.alert = Math.max(o.alert || 0, 0.8);
}
const inDomain = (m, x, y) => m.domain && m.domain.t < 5.2 && Math.hypot(x + 0.5 - m.domain.x, y + 0.5 - m.domain.y) < m.domain.r;
// cars, patrol cars and police don't move inside the Domain
const _techLifeTick = lifeTick;
lifeTick = function (dt) {
  const m = MAP, keep = [];
  if (m.domain) for (const c of m.cars) if (inDomain(m, c.x, c.y)) keep.push([c, c.x, c.y, c.tx, c.ty, c.ri, c.d]);
  _techLifeTick(dt);
  for (const [c, x, y, tx, ty, ri, d] of keep) Object.assign(c, { x, y, tx, ty, ri, d });
};
const _techMapTick = mapTick;
mapTick = function (dt) {
  const m = MAP, keep = [];
  if (m && m.domain) for (const c of m.cops) if (inDomain(m, c.x, c.y)) keep.push([c, c.x, c.y, c.tx, c.ty, c.ri, c.d]);
  _techMapTick(dt);
  for (const [c, x, y, tx, ty, ri, d] of keep) Object.assign(c, { x, y, tx, ty, ri, d });
};
const _techWantedTick = wantedTick;
wantedTick = function (dt) {
  const city = cityOf(MAP), W = city && city.wanted;
  if (W && city === MAP && MAP.domain) {  // officers inside are frozen mid-step; you slip away faster
    const frozen = W.officers.filter(o => inDomain(MAP, o.x, o.y)).map(o => [o, o.x, o.y, o.cd]);
    W.bullets = W.bullets.filter(b => !inDomain(MAP, b.x - 0.5, b.y - 0.5));
    _techWantedTick(dt);
    for (const [o, x, y, cd] of frozen) { o.x = x; o.y = y; o.cd = Math.max(cd, 0.5); o.walkT = 0; }
    if (city.wanted) city.wanted.calm += dt;
    return;
  }
  _techWantedTick(dt);
};

// ------------------------------------------------------------------ per-frame
function techTick(dt) {
  const m = MAP;
  if (!m || !m.p) return;
  const p = m.p;
  m.tpSparks = m.tpSparks || [];
  // Teleport: shimmer, then blink across
  const tp = m.tp;
  if (tp) {
    tp.t += dt;
    const [sx, sy] = tp.moved ? tp.to : tp.from;
    const spawn = tp.moved ? (tp.t < 0.45 ? 3 : 0) : 4;
    for (let i = 0; i < spawn; i++) m.tpSparks.push({ x: sx + 0.5 + (Math.random() - 0.5) * 0.9, y: sy + 0.2 + (Math.random() - 0.3) * 1.1, vy: -0.8 - Math.random(), life: 0.35 + Math.random() * 0.25 });
    if (!tp.moved && tp.t >= 0.2) {
      tp.moved = true; tp.at = tp.t;
      p.x = p.tx = tp.to[0]; p.y = p.ty = tp.to[1]; p.walkT = 0; m.path = [];
      if (typeof leaveFootprint === 'function') leaveFootprint();
      for (const [x, y] of [tp.from, tp.to]) alertAround(m, x, y, 3);
    }
    if (tp.moved && tp.t - tp.at > 0.5) m.tp = null;
  }
  for (const s of m.tpSparks) { s.life -= dt; s.y += s.vy * dt; }
  m.tpSparks = m.tpSparks.filter(s => s.life > 0);
  // Blue: pull everything nearby into the orb for a couple of seconds
  const b = m.blueOrb;
  if (b) {
    b.t += dt;
    const R = 6, pull = (o, sp) => { const dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy); if (d > 0.05) { const st = Math.min(d, sp * dt); o.x += dx / d * st; o.y += dy / d * st; } return d; };
    if (b.t < 2.4) {
      for (const o of [...(m.peds || []), ...(m.strays || [])]) {
        if (o.inside || o.hurt || Math.hypot(o.x - b.x, o.y - b.y) > R) continue;
        holdPerson(o, b.x, b.y, 0.2);
        const d = pull(o, 2.2); if (d > 0.8) { o.tx = o.x; o.ty = o.y; } o.walkT = (o.walkT || 0) + dt;
      }
      for (const c of [...(m.cash || [])]) if (Math.hypot(c.x - b.x, c.y - b.y) < R + 3 && pull(c, 5) < 0.35) { b.got += c.v; m.cash = m.cash.filter(q => q !== c); }
      if (m.birds) for (const bd of m.birds) if (Math.hypot(bd.x - b.x, bd.y - b.y) < R && bd.state === 'ground') { bd.state = 'fly'; bd.t = 0; bd.vx = (b.x - bd.x) * 2; bd.vy = (b.y - bd.y) * 2 - 1; bd.flyFor = 1.5; }
    } else if (!b.released) {
      b.released = true;
      for (const o of [...(m.peds || []), ...(m.strays || [])]) if (!o.inside && Math.hypot(o.x - b.x, o.y - b.y) < 2.5) { o.hold = 0; o.flee = { t: 4, fx: b.x, fy: b.y }; o.alert = 1.4; }
      if (b.got) { S.cash += b.got; S.stats.found = (S.stats.found || 0) + b.got; m.pops.push({ x: b.x + 0.5, y: b.y - 0.6, txt: `+${fmt(b.got)}`, t: 0, col: '#7fc46a', big: true }); toast(`Blue pulled in ${fmt(b.got)} of dropped cash.`, 'good'); }
    }
    if (b.t > 2.8) m.blueOrb = null;
  }
  // Red: fly, then burst
  const r = m.redOrb;
  if (r) {
    r.t += dt;
    if (!r.burst) {
      r.dist = Math.min(r.max, r.dist + 26 * dt);
      const x = r.ox + r.dx * r.dist, y = r.oy + r.dy * r.dist;
      r.trail.push({ x, y, life: 0.3 });
      if (r.dist >= r.max) { r.burst = r.t; r.bx = x; r.by = y; redBurst(m, r); }
    }
    for (const q of r.trail) q.life -= dt;
    r.trail = r.trail.filter(q => q.life > 0);
    if (r.burst && r.t - r.burst > 0.55) m.redOrb = null;
  }
  // Domain: grow, hold everyone still, collapse
  const D = m.domain;
  if (D) {
    D.t += dt;
    D.r = D.t < 0.5 ? 8 * (D.t / 0.5) ** 0.7 : D.t < 4.6 ? 8 : Math.max(0, 8 * (1 - (D.t - 4.6) / 0.5));
    if (D.t > 0.6 && !D.named) { D.named = true; m.pops.push({ x: D.x, y: D.y - 1.8, txt: 'INFINITE VOID', t: 0, col: '#ffffff', big: true }); m.shakeT = 0.3; }
    for (const o of [...(m.peds || []), ...(m.strays || [])]) if (!o.inside && inDomain(m, o.x, o.y)) { holdPerson(o, D.x - 0.5, D.y - 0.5, 0.25); o.frozenAt = S.time; }
    if (D.t >= 5.1) {
      for (const o of [...(m.peds || []), ...(m.strays || [])]) if (o.frozenAt && S.time - o.frozenAt < 0.5) { o.hold = S.time + 1.2; o.alert = 1.6; }  // dazed a moment, then they run
      m.domain = null;
    }
  }
}
function redBurst(m, r) {
  const R = 3.2;
  let hurt = 0;
  m.shakeT = 0.45;
  for (const o of [...(m.peds || []), ...(m.strays || [])]) {
    if (o.inside || o.hurt) continue;
    const dx = o.x - r.bx, dy = o.y - r.by, d = Math.hypot(dx, dy);
    if (d > R) continue;
    const k = (R - d) / R * 2.2 + 0.4, ux = d ? dx / d : 0, uy = d ? dy / d : 1, nx = o.x + ux * k, ny = o.y + uy * k;
    if (walkable(Math.round(nx), Math.round(ny))) { o.x = nx; o.y = ny; }
    if (m.peds && m.peds.includes(o)) { o.hurt = S.time - 15; o.flee = null; o.hold = 0; hurt++; m.pops.push({ x: o.x + 0.5, y: o.y - 0.4, txt: 'OOF!', t: 0, col: '#ff6b6b' }); }
    else { o.flee = { t: 5, fx: r.bx, fy: r.by }; o.alert = 1.4; }
  }
  for (const c of m.cars || []) if (Math.hypot(c.x - r.bx, c.y - r.by) < R) { c.wait = -3; m.pops.push({ x: c.x + 0.5, y: c.y - 0.3, txt: 'SCREECH!', t: 0, col: '#ffb15c' }); }
  if (m.birds) for (const bd of m.birds) if (bd.state === 'ground' && Math.hypot(bd.x - r.bx, bd.y - r.by) < R + 1) { bd.state = 'fly'; bd.t = 0; bd.vx = (bd.x - r.bx) * 4; bd.vy = (bd.y - r.by) * 4 - 2; bd.flyFor = 2; }
  if (m.fighters) for (const f of m.fighters) if (!(f.down > 0) && f.kind !== 'collector' && Math.hypot(f.x - r.bx, f.y - r.by) < R) {
    const d = Math.hypot(f.x - r.bx, f.y - r.by) || 1; hitFighter(f, { dmg: 25, knock: 3, color: '#ff9a93', word: 'RED!' }, (f.x - r.bx) / d, (f.y - r.by) / d);
  }
  alertAround(m, r.bx, r.by, 9);
  const city = cityOf(m);
  if (hurt && city === m) { cs().heat = Math.min(99, cs().heat + 6); startWanted(m, hurt); }
}
// ------------------------------------------------------------------ Slash out in the world: eight cuts, one every 0.06s
function slashTick(m, dt) {
  const s = m.slash, p = m.p;
  s.t += dt;
  while (s.done < 8 && s.t >= s.done * 0.06) {
    const i = s.done++, reach = 1.4;
    const cx = p.x + s.dx * reach + (Math.random() - 0.5) * 0.8, cy = p.y + s.dy * reach + (Math.random() - 0.5) * 0.8;
    s.cuts.push({ x: cx, y: cy, a: Math.atan2(s.dy, s.dx) + Math.PI / 2 + [-0.6, 0.7, -1.2, 0.2, 1.1, -0.3, 0.9, -0.9][i], age: 0 });
    slashHit(m, s, cx, cy);
  }
  for (const c of s.cuts) c.age += dt;
  if (s.done >= 8 && s.t > 0.8) {
    m.slash = null;
    const city = cityOf(m);
    if (s.hurt && city === m) { cs().heat = Math.min(99, cs().heat + 5); startWanted(m, s.hurt); }
  }
}
function slashHit(m, s, cx, cy) {
  const R = 1.5, near = o => Math.hypot(o.x - cx, o.y - cy) < R;
  m.shakeT = Math.max(m.shakeT || 0, 0.08);
  for (const o of m.peds || []) if (!o.inside && !o.hurt && near(o)) {  // down they go
    o.hurt = S.time; o.flee = null; o.hold = 0; o.alert = 0; s.hurt++;
    if (o.dog) o.dog.moving = false;
    m.pops.push({ x: o.x + 0.5, y: o.y - 0.4, txt: 'SLASH!', t: 0, col: '#9fe6ff' });
  }
  for (const o of m.strays || []) if (near(o)) { o.flee = { t: 5, fx: cx, fy: cy }; o.alert = 1.4; }  // dogs just bolt
  for (const list of ['cars', 'cops']) for (const car of [...(m[list] || [])]) if (near(car)) {  // three cuts and it's scrap
    const n = (s.carHits.get(car) || 0) + 1;
    s.carHits.set(car, n);
    if (n < 3) continue;
    m[list] = m[list].filter(q => q !== car);
    (m.scars = m.scars || []).push({ x: Math.round(car.x), y: Math.round(car.y), k: 'wreck', v: 0 });
    m.pops.push({ x: car.x + 0.5, y: car.y - 0.3, txt: list === 'cops' ? 'COP CAR, SLICED!' : 'SLICED!', t: 0, col: '#9fe6ff' });
    s.hurt++;
  }
  const city = cityOf(m), W = city === m && m.wanted;
  if (W) for (const o of [...W.officers]) if (near(o)) {  // officers chasing you get taken out of the fight
    W.officers = W.officers.filter(q => q !== o);
    (m.downed = m.downed || []).push({ x: o.x, y: o.y, t: S.time });
    m.pops.push({ x: o.x + 0.5, y: o.y - 0.4, txt: 'K.O.!', t: 0, col: '#ffd84a', big: true });
    S.stats.officersDown = (S.stats.officersDown || 0) + 1;
    if (!W.officers.length) W.calm = Math.max(W.calm, 7);  // nobody left chasing you
  }
  if (m.fighters) for (const f of m.fighters) if (!(f.down > 0) && f.kind !== 'collector' && near(f)) hitFighter(f, TOOLS.slash, s.dx, s.dy);
  if (m.birds) for (const bd of m.birds) if (bd.state === 'ground' && Math.hypot(bd.x - cx, bd.y - cy) < 3) { bd.state = 'fly'; bd.t = 0; bd.vx = (bd.x - cx) * 4; bd.vy = -3; bd.flyFor = 2; }
  alertAround(m, cx, cy, 6);
}
const _techVoidTick = voidTick;
voidTick = function (dt) {
  _techVoidTick(dt); techTick(dt);
  const m = MAP;
  if (m && m.slash) slashTick(m, dt);
  if (m && m.downed) m.downed = m.downed.filter(o => S.time - o.t < 30);
};

// ------------------------------------------------------------------ drawing
const _techDrawVoid = drawVoid;
drawVoid = function (g, items) {
  _techDrawVoid(g, items);
  const m = MAP, p = m.p, at = (k, x, y, sc = 1) => { const im = IMG[k]; if (im) g.drawImage(im, Math.round(x - im.width * sc / 2), Math.round(y - im.height * sc / 2), im.width * sc, im.height * sc); };
  // the Domain goes down first, under everyone standing in it
  const D = m.domain;
  if (D && D.r > 0.05) items.push({ y: -5, draw: () => drawDomain(g, m, D) });
  // teleport: white shimmer over your body, a flash at both ends, a streak of light between
  const tp = m.tp;
  if (tp) items.push({ y: p.y + 0.03, draw: () => {
    if (!tp.moved || tp.t - tp.at < 0.25) {  // your body flashes white
      const [x, y] = tp.moved ? tp.to : tp.from, img = IMG[`map/player_${fitNow()}_${p.dir}_0`];
      g.save(); g.globalAlpha = tp.moved ? 0.7 * (1 - (tp.t - tp.at) / 0.25) : 0.35 + 0.5 * Math.abs(Math.sin(tp.t * 40));
      g.filter = 'brightness(0) invert(1)'; g.drawImage(img, Math.round(x * MT), Math.round(y * MT) - 4, 32, 32); g.restore();
    }
    if (tp.moved) {
      const k = (tp.t - tp.at) / 0.5, fr = Math.min(3, Math.floor(k * 4));
      const [ax, ay] = tp.from, [bx, by] = tp.to, x1 = ax * MT + 16, y1 = ay * MT + 12, x2 = bx * MT + 16, y2 = by * MT + 12;
      g.save(); g.globalAlpha = Math.max(0, 1 - k * 1.6);
      g.strokeStyle = '#9fe6ff'; g.lineWidth = 8; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.restore();
      at(`map/tp_flash_${fr}`, x1, y1, 1.6); at(`map/tp_flash_${fr}`, x2, y2, 1.6);
    }
  } });
  if (m.tpSparks && m.tpSparks.length) items.push({ y: p.y + 0.04, draw: () => { for (const s of m.tpSparks) at(`map/tp_spark_${Math.floor(s.life * 12) % 3}`, s.x * MT, s.y * MT, 1.2); } });
  // Blue: the orb, a pull ring, specks spiralling in
  const b = m.blueOrb;
  if (b) items.push({ y: b.y + 0.5, draw: () => {
    const cx = b.x * MT + 16, cy = b.y * MT + 12, f4 = Math.floor(b.t * 12) % 4, fade = b.t > 2.4 ? Math.max(0, 1 - (b.t - 2.4) / 0.4) : 1;
    g.save(); g.globalAlpha = fade;
    g.strokeStyle = `rgba(120,180,255,${0.25 + 0.15 * Math.sin(b.t * 10)})`; g.lineWidth = 2; g.setLineDash([4, 6]);
    g.beginPath(); g.arc(cx, cy, 6 * MT * (1 - (b.t * 0.8) % 1) + 10, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    for (let i = 0; i < 28; i++) {
      const a = i * 2.4 + b.t * 3, d = ((i * 37 + b.t * 90) % 170) , k = 1 - d / 170;
      g.fillStyle = i % 3 ? '#8fc8ff' : '#ffffff';
      g.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d * 0.8), k > 0.5 ? 3 : 2, k > 0.5 ? 3 : 2);
    }
    const glow = g.createRadialGradient(cx, cy, 2, cx, cy, 34); glow.addColorStop(0, 'rgba(120,180,255,0.55)'); glow.addColorStop(1, 'rgba(60,130,255,0)');
    g.fillStyle = glow; g.fillRect(cx - 36, cy - 36, 72, 72);
    at(`map/hp_blue_${f4}`, cx, cy, 2.6 + 0.3 * Math.sin(b.t * 14));
    g.restore();
  } });
  // Red: the orb and its trail, then the burst
  const r = m.redOrb;
  if (r) items.push({ y: 996, draw: () => {
    for (const q of r.trail) { g.fillStyle = `rgba(255,120,110,${(q.life / 0.3 * 0.7).toFixed(2)})`; g.fillRect(Math.round(q.x * MT) + 12, Math.round(q.y * MT) + 8, 8, 8); }
    if (!r.burst) { const x = r.ox + r.dx * r.dist, y = r.oy + r.dy * r.dist; at(`map/hp_red_${Math.floor(r.t * 14) % 4}`, x * MT + 16, y * MT + 12, 2.4); }
    else { const fr = Math.floor((r.t - r.burst) / 0.11); if (fr < 5) at(`map/red_burst_${fr}`, r.bx * MT + 16, r.by * MT + 12, 3.2); }
  } });
  // Slash: the bright cuts, and officers you've knocked out
  const sl = m.slash;
  if (sl) items.push({ y: 996, draw: () => {
    for (const c of sl.cuts) {
      const f = c.age < 0.03 ? 0 : c.age < 0.15 ? 1 : 2, alpha = c.age < 0.15 ? 1 : Math.max(0, 1 - (c.age - 0.15) / 0.35);
      if (alpha <= 0) continue;
      const x = c.x * MT + 16, y = c.y * MT + 12, st = Math.min(1, (c.age + 0.02) / 0.05);
      g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(c.a); g.drawImage(IMG[`fx/cut_${f}`], -43 * st, -5, 86 * st, 11); g.restore();
      if (c.age < 0.1) { g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.fill(); }
    }
  } });
  for (const o of m.downed || []) items.push({ y: o.y, draw: () => g.drawImage(IMG[`map/hp_down_${Math.floor(mapAnim * 4) % 2}`], Math.round(o.x * MT), Math.round(o.y * MT), 32, 32) });
  // "…" over anyone frozen in the Domain
  if (D) for (const o of m.peds || []) if (!o.inside && !o.hurt && inDomain(m, o.x, o.y)) items.push({ y: o.y + 0.06, draw: () => {
    g.font = '18px VT323, monospace'; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText('…', o.x * MT + 17, o.y * MT - 9); g.fillStyle = '#fff'; g.fillText('…', o.x * MT + 16, o.y * MT - 10);
  } });
};
function drawDomain(g, m, D) {
  const cx = D.x * MT, cy = D.y * MT, R = D.r * MT;
  g.save();
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
  const bg = g.createRadialGradient(cx, cy, 0, cx, cy, R);  // deep space, a purple nebula at the heart
  bg.addColorStop(0, 'rgba(70,40,140,0.92)'); bg.addColorStop(0.35, 'rgba(22,12,52,0.95)'); bg.addColorStop(1, 'rgba(4,2,14,0.96)');
  g.fillStyle = bg; g.fillRect(cx - R, cy - R, R * 2, R * 2);
  for (const s of D.stars) {  // stars streaming slowly outward
    const d = ((s.d + D.t * 0.05) % 1) * 8 * MT, x = cx + Math.cos(s.a) * d, y = cy + Math.sin(s.a) * d;
    const tw = 0.5 + 0.5 * Math.sin(D.t * 5 + s.tw);
    g.fillStyle = `rgba(255,255,255,${(0.35 + tw * 0.65).toFixed(2)})`;
    const sz = s.big ? 3 : tw > 0.8 ? 2 : 1; g.fillRect(Math.round(x), Math.round(y), sz, sz);
  }
  g.restore();
  g.save();  // the bright edge of the domain
  g.lineWidth = 4; g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 10; g.strokeStyle = 'rgba(180,160,255,0.25)'; g.beginPath(); g.arc(cx, cy, R + 4, 0, Math.PI * 2); g.stroke();
  g.restore();
}

// ------------------------------------------------------------------ the battle: Slash's eight cuts
const _techBattleFx = battleFx;
battleFx = function (kind) {
  if (kind !== 'slash') return _techBattleFx(kind);
  const el = document.getElementById('battle'), g = document.getElementById('bfx').getContext('2d'), them = document.getElementById('bThem');
  const hp = document.getElementById('bThemHp');
  const ANG = [-0.55, 0.6, -1.15, 0.15, 1.05, -0.25, 0.85, -0.9], cx = 176, cy = 46;
  const cuts = ANG.map((a, i) => ({ a, x: cx + ((i * 37) % 21) - 10, y: cy + ((i * 23) % 25) - 12, start: i * 3 }));
  battle.busy = true;
  let tick = 0;
  g.imageSmoothingEnabled = false;
  const frame = () => {
    if (!battle) return;
    g.clearRect(0, 0, 240, 135);
    let flash = false;
    cuts.forEach((c, i) => {
      const age = tick - c.start;
      if (age < 0) return;
      if (age === 0) {  // each cut lands: he flinches, his HP drops, a white flash
        flash = true;
        them.classList.remove('hit'); void them.offsetWidth; them.classList.add('hit');
        hp.classList.add('drain'); hp.style.width = `${100 - (i + 1) * 7}%`;
      }
      const f = age < 1 ? 0 : age < 4 ? 1 : 2, alpha = age < 4 ? 1 : Math.max(0, 1 - (age - 4) / 10);
      if (alpha <= 0) return;
      const img = IMG[`fx/cut_${f}`], stretch = Math.min(1, (age + 1) / 2);
      g.save(); g.globalAlpha = alpha; g.translate(c.x, c.y); g.rotate(c.a);
      g.drawImage(img, -36 * stretch, -4, 72 * stretch, 9); g.restore();
      if (age < 3) for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#9fe6ff' : '#ffffff'; g.fillRect(c.x + Math.cos(c.a + k * 1.6) * (4 + age * 5), c.y + Math.sin(c.a + k * 1.6) * (4 + age * 5), 2, 2); }
    });
    if (flash) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 0, 240, 135); el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 120); }
    tick++;
    if (tick < cuts[cuts.length - 1].start + 16) setTimeout(frame, 33);
    else { g.clearRect(0, 0, 240, 135); battle.busy = false; }
  };
  frame();
};

ACH.push(
  ['techniques', 'The Honored One', 'Learn all five techniques from the Architect.', () => TECHS.every(t => S.tools && S.tools[t])],
  ['domain', 'Infinite Void', 'Expand your domain.', () => (S.stats.domains || 0) >= 1],
);
