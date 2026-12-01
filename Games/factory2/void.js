'use strict';
// Counterfeit Tycoon 2 — The Outline: a post-game place that only appears on the road map after you win.
// A blank white lobby with people to talk to and a rack of fun tools, and an arena where you can fight
// (F or click to attack, 1-9 or the hotbar to switch tools). Do not attack the Collector.

const OUTLINE_COST = 999999999;
LOC.outline = { id: 'outline', name: 'The Outline', desc: '' };  // a place, but not on any city map
CITY_ASSETS.push('map/if_void', 'map/iw_void', 'map/dummy', 'map/d_i_portal', 'map/d_i_toolrack', 'map/d_i_wardrobe_r', 'map/d_i_wardrobe_r_open', 'map/d_i_wardrobe_l', 'map/d_i_wardrobe_l_open',
  ...[0, 1, 2, 3, 4, 5].map(f => `map/portal_big_${f}`),
  ...['sword', 'bat', 'hammer', 'pan', 'fish', 'chicken', 'laser', 'duck'].map(t => `map/tool_${t}`));

// ------------------------------------------------------------------ tools
const TOOLS = {
  sword: { name: 'Sword', dmg: 12, reach: 1.5, knock: 0.7, color: '#e8f0ff' },
  bat: { name: 'Baseball Bat', dmg: 10, reach: 1.4, knock: 1.4, color: '#f0d8a0', word: 'CRACK!' },
  hammer: { name: 'Sledgehammer', dmg: 22, reach: 1.4, knock: 2.2, color: '#c8ccd8', slow: true, word: 'BOOM!' },
  pan: { name: 'Frying Pan', dmg: 8, reach: 1.3, knock: 0.6, color: '#909098', word: 'BONK!' },
  fish: { name: 'Fish', dmg: 3, reach: 1.3, knock: 0.3, color: '#a0d0f0', word: 'SLAP!' },
  chicken: { name: 'Rubber Chicken', dmg: 1, reach: 1.3, knock: 0.2, color: '#fff080', word: 'squeak!' },
  laser: { name: 'Laser Sword', dmg: 25, reach: 1.9, knock: 1, color: '#ff78dc', word: 'VWOOM!' },
  duck: { name: 'Rubber Duck', dmg: 1, reach: 1.3, knock: 0.2, color: '#ffd84a', word: 'quack!' },
};
const TOOL_ORDER = ['sword', 'bat', 'hammer', 'pan', 'fish', 'chicken', 'laser', 'duck'];
const RACK_TOOLS = TOOL_ORDER.filter(t => t !== 'duck');  // the duck comes from somewhere else entirely
const toolNow = () => (S && S.tool && S.tools && S.tools[S.tool] ? S.tool : null);
function cycleTool() {
  const owned = TOOL_ORDER.filter(t => S.tools && S.tools[t]);
  if (!owned.length) return toast('You don’t have any tools. The Outline’s Weaponsmith has a whole rack.', '');
  const list = [null, ...owned], i = list.indexOf(toolNow());
  S.tool = list[(i + 1) % list.length];
  toast(S.tool ? `Equipped: ${TOOLS[S.tool].name}. F or click to swing.` : 'Tools put away.', '');
}

// ------------------------------------------------------------------ the rooms
const inVoid = () => !!(MAP && MAP.voidRoom);
const inArena = () => !!(MAP && MAP.voidRoom === 'arena');
function voidRoom(kind, w, h) {
  const r = makeRoom('outline', w, h, 'void', 'void');
  r.room.voidRoom = kind;
  r.room.interior.title = kind === 'arena' ? 'The Outline · Arena' : 'The Outline';
  r.room.special = []; r.room.fighters = []; r.room.pops = [];
  return r;
}
function buildLobby() {
  const r = voidRoom('lobby', 18, 12), room = r.room;
  const person = (x, y, img, name, portrait, lines, opts = {}) => {
    room.blocked.add(y * room.w + x);
    room.special.push({ x, y, img, scale: opts.scale || 1, bob: opts.bob });
    r.act(x, y, () => openTalk(name, portrait, typeof lines === 'function' ? lines() : lines, opts.after));
  };
  person(3, 3, 'map/ped_5_down_0', 'The Architect', 'assets/buyers/architect.png', [
    'Ah. You made it past the edge of the map.', 'Everything out there? I drew it first. Every road, every block, every pigeon.',
    'This place I never finished. It’s just the outline.', 'You paid nine hundred ninety-nine million dollars for a sketch.', 'Respect.']);
  person(11, 6, 'map/player_classic_down_0', 'Your Past Self', 'assets/map/player_classic_down_0.png', () => [
    'Whoa. Is that... me?', 'Last thing I remember, I was pushing a rusty van to a gas station in Gary.',
    `You’re telling me we earn ${fmt(S.earned)}? And we’re wearing THAT?`, 'Okay. Okay. I trust you. I think.', 'Go easy on the Collector. Trust me.']);
  person(13, 3, 'map/ped_1_down_0', 'The Creator', 'assets/buyers/creator.png', [
    'Oh hey! You actually found this place.', 'I’m Austin. I made this game. Well, me and an AI named Claude.',
    'We kept adding things. Cities. Pigeons. A maid outfit. A cheat code for a princess.', 'At some point I said: what if there was a place after the ending?',
    'So here it is. Grab a sword from the rack, go hit some dummies in the arena.', 'Just... don’t hit the guy in the hat. I’m serious.', 'Thanks for playing. Really.']);
  person(4, 8, 'map/bird_pigeon_stand_0', 'A Very Large Pigeon', null, () => S.tools && S.tools.duck
    ? ['Coo.', '*it glances at the duck, then back at you, approvingly*', 'Coo.']
    : ['Coo.', '...', 'Coo coo.', '*it stares into your soul*', '*it drops something at your feet*'], { scale: 2.5, after: giveDuck });
  // the Weaponsmith and the tool rack
  person(13, 8, 'map/ped_2_down_0', 'The Weaponsmith', 'assets/buyers/smith.png', () => {
    const had = RACK_TOOLS.every(t => S.tools && S.tools[t]);
    return had ? ['Back again? You already have everything I make.', 'Pick a tool on the hotbar (or press 1-9), F or click to swing.', 'The arena’s through the purple door. Have fun.']
      : ['Welcome, welcome! Out here nobody sells anything. It’s all free.', 'Swords, bats, a sledgehammer, a frying pan.', 'A fish. A rubber chicken. And my favorite: a laser sword.',
        'Take them all. They’re on your hotbar: press 1-9 or click one, then F or click to swing.', 'The arena’s through the purple door. Go hit something.'];
  }, { after: giveTools });
  r.put(15, 8, 'toolrack'); r.act(15, 8, () => { giveTools(); toast('You grab everything off the rack. Pick one on the hotbar (1-9), F to swing.', 'good'); });
  // a closet against the left wall, turned sideways; its doors swing open while you're changing
  r.put(1, 5, 'wardrobe_r'); r.act(1, 5, () => openWardrobe(), 1, 2);
  room.closet = room.deco.get(5 * room.w + 1);
  // the big portal to the arena, against the back wall: 3x4 tiles, animated, with a floor glow and sparkles drifting in
  room.portal = { x: 7, y: 1, w: 3, h: 4 };
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) room.blocked.add((1 + j) * room.w + 7 + i);
  r.act(7, 1, () => enterArena(), 3, 4);
  // the green gate on the right wall leads to the obby
  room.gate = { x: 15, y: 3 };
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) room.blocked.add((3 + j) * room.w + 15 + i);
  r.act(15, 3, () => enterObby(), 2, 3);
  room.sparks = [];
  r.row('rope', 10, 6, 7); r.row('rope', 10, 10, 11);
  return room;
}
function buildArena() {
  const r = voidRoom('arena', 20, 14), room = r.room;
  // training dummies on the left, sparring partners roam the middle, the Collector waits at the back
  for (const [x, y] of [[3, 3], [3, 6], [3, 9]]) room.fighters.push({ kind: 'dummy', name: 'Training Dummy', x, y, hx: x, hy: y, hp: 50, max: 50, flash: 0, vx: 0, vy: 0, regen: 0 });
  for (const [x, y, look] of [[10, 7, 3], [14, 9, 6]]) room.fighters.push({ kind: 'sparrer', name: 'Sparring Partner', x, y, hx: x, hy: y, look, hp: 60, max: 60, flash: 0, vx: 0, vy: 0, cd: 1, dir: 'down', walkT: 0, down: 0 });
  room.fighters.push({ kind: 'collector', name: 'The Collector', x: 10, y: 2, hx: 10, hy: 2, hp: Infinity, max: Infinity, flash: 0, vx: 0, vy: 0 });
  r.row('rope', 3, 7, 9); r.row('rope', 3, 11, 13);
  room.special.push({ x: 16, y: 11, img: 'map/ped_4_down_0', scale: 1 });  // the referee
  room.blocked.add(11 * room.w + 16);
  r.act(16, 11, () => openTalk('The Referee', null, ['Welcome to the arena!', 'Dummies on the left don’t hit back. The sparring partners do.',
    'Your health is up in the corner. If it hits zero, you just get back up. No hard feelings.', 'And the guy in the hat at the back...', '...he’s not part of the program. I’d leave him alone.']));
  room.playerHp = 100; room.hurt = 0;
  return room;
}
function giveTools() {
  S.tools = S.tools || {};
  for (const t of RACK_TOOLS) S.tools[t] = true;
  if (!toolNow()) S.tool = 'sword';
  save();
}
function enterOutline() {
  if (!S.outlineOwned) return;
  $('cityModal').hidden = true;
  switchTab('map'); ensureMap();
  const city = MAP.voidRoom ? MAP.outside : MAP;
  const lobby = buildLobby();
  lobby.outside = city; MAP = lobby; keysDown.clear();
  S.stats.visited.outline = true;
  toast('You step off the edge of the map...', 'good');
}
function enterArena() {
  const lobby = MAP, arena = buildArena();
  arena.backTo = { map: lobby, x: 8, y: 5 };
  arena.warp = 0.7;  // purple warp flash as you come through
  arena.outside = lobby.outside;
  MAP = arena; keysDown.clear();
}
function voidAct(what) {
  if (what === 'buy') {
    if (S.outlineOwned || S.cash < OUTLINE_COST) return;
    S.cash -= OUTLINE_COST; S.outlineOwned = true; save();
    toast('You bought... the outline of a city. It’s beautiful.', 'good');
    renderRoadMap();
  } else if (what === 'enter') enterOutline();
}
// road-map node for The Outline (only after the credits)
function outlineNodeHtml(x, y) {
  const owned = S.outlineOwned;
  const act = owned ? `<button class="btn small" data-act="void:enter">Walk in</button>`
    : `<button class="btn small gold" data-act="void:buy" ${S.cash < OUTLINE_COST ? 'disabled' : ''}>Move in ${fmt(OUTLINE_COST)}</button>`;
  return `<div class="rmnode outline ${owned ? 'owned' : ''}" style="left:${x}px;top:${y}px"><img src="assets/map/rm_outline.png" alt=""><div class="rmlabel">` +
    `<div class="cn">${owned ? 'The Outline' : '???'}</div><div class="cd">Nobody has built here yet.</div>${act}</div></div>`;
}

// ------------------------------------------------------------------ talk box (Pokémon-style text box on the map)
let talkOpen = false, talk = null;
function openTalk(name, portrait, lines, after) {
  talkOpen = true; keysDown.clear();
  if (MAP) MAP.path = [];
  let el = document.getElementById('talkBox');
  if (!el) {
    el = document.createElement('div'); el.id = 'talkBox';
    el.innerHTML = `<img id="talkPor" alt=""><div class="tb"><div id="talkName"></div><div id="talkText"></div><div id="talkNext">▼</div></div>`;
    $('mapView').appendChild(el);
    el.addEventListener('click', () => talkNext());
  }
  el.hidden = false;
  $('talkPor').hidden = !portrait; if (portrait) $('talkPor').src = portrait;
  $('talkName').textContent = name;
  talk = { lines: [...lines], i: -1, timer: null, after };
  talkNext();
}
function talkNext() {
  if (!talk) return;
  const box = $('talkText');
  if (talk.timer) { clearInterval(talk.timer); talk.timer = null; box.textContent = talk.lines[talk.i]; $('talkNext').hidden = false; return; }
  talk.i++;
  if (talk.i >= talk.lines.length) { const after = talk.after; closeTalk(); if (after) after(); return; }
  const line = talk.lines[talk.i];
  let n = 0; box.textContent = ''; $('talkNext').hidden = true;
  talk.timer = setInterval(() => { box.textContent = line.slice(0, ++n); if (n >= line.length) { clearInterval(talk.timer); talk.timer = null; $('talkNext').hidden = false; } }, 24);
}
function closeTalk() {
  if (talk && talk.timer) clearInterval(talk.timer);
  talk = null; talkOpen = false;
  const el = document.getElementById('talkBox'); if (el) el.hidden = true;
}

// ------------------------------------------------------------------ combat
const DIR_V = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const DIR_ANG = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };
function attack() {
  const m = MAP, p = m && m.p;
  if (!p || $('mapView').hidden || talkOpen || m.open || (typeof chatOpen !== 'undefined' && chatOpen) || driving()) return;
  const tool = toolNow(), T = tool ? TOOLS[tool] : { name: 'Fists', dmg: 4, reach: 1.2, knock: 0.4, color: '#fff', word: '' };
  if (uwuPurpleReady()) return castHollowPurple();  // maid + rubber duck = Hollow Purple
  if (p.atkT > 0) return;
  p.atkT = 0.0001; p.atkHit = false; p.atkTool = T;
  S.stats.swings = (S.stats.swings || 0) + 1;
}
function atkTick(dt) {
  const m = MAP, p = m && m.p;
  if (!p || !(p.atkT > 0)) return;
  const T = p.atkTool, dur = T.slow ? 0.42 : 0.26;
  p.atkT += dt;
  if (!p.atkHit && p.atkT > dur * 0.4) {
    p.atkHit = true;
    const [dx, dy] = DIR_V[p.dir];
    if (m.fighters) for (const f of m.fighters) {
      if (f.down > 0) continue;
      const ox = f.x - p.x, oy = f.y - p.y, dist = Math.hypot(ox, oy);
      if (dist > T.reach || (dist > 0.2 && (ox * dx + oy * dy) / dist < 0.2)) continue;  // must be in front of you
      if (f.kind === 'collector') return startHollowPurple(T);
      hitFighter(f, T, dx, dy);
    }
    // out in the city a swing just startles the birds
    if (m.birds) for (const b of m.birds) if (b.state === 'ground' && Math.hypot(b.x - p.x, b.y - p.y) < 2.5) { b.state = 'fly'; b.t = 0; b.vx = (b.x - p.x) * 3; b.vy = -3; b.flyFor = 2; S.stats.birds++; }
  }
  if (p.atkT >= dur) p.atkT = 0;
}
function hitFighter(f, T, dx, dy) {
  const dmg = Math.max(1, Math.round(T.dmg * (0.85 + Math.random() * 0.3) * (typeof bigScale === 'function' ? bigScale() : 1)));
  f.hp = Math.max(0, f.hp - dmg); f.flash = 0.15; f.regen = 2.5;
  f.vx += dx * T.knock * 6; f.vy += dy * T.knock * 6;
  MAP.pops.push({ x: f.x + 0.5, y: f.y, txt: T.word ? `${T.word} ${dmg}` : `${dmg}`, t: 0, col: T.color });
  if (f.hp <= 0 && f.kind === 'sparrer') {
    f.down = 6; S.stats.kos = (S.stats.kos || 0) + 1;
    MAP.pops.push({ x: f.x + 0.5, y: f.y - 0.6, txt: 'K.O.!', t: 0, col: '#ffd84a', big: true });
  }
}
const floorOk = (x, y) => walkable(Math.round(x), Math.round(y));
function fightTick(dt) {
  const m = MAP;
  if (!m || !m.fighters) return;
  const p = m.p;
  for (const f of m.fighters) {
    f.flash = Math.max(0, f.flash - dt);
    // knockback slides them, walls stop them
    if (f.vx || f.vy) {
      const nx = f.x + f.vx * dt, ny = f.y + f.vy * dt;
      if (floorOk(nx, f.y)) f.x = nx; else f.vx = 0;
      if (floorOk(f.x, ny)) f.y = ny; else f.vy = 0;
      f.vx *= Math.pow(0.02, dt); f.vy *= Math.pow(0.02, dt);
      if (Math.abs(f.vx) < 0.05) f.vx = 0; if (Math.abs(f.vy) < 0.05) f.vy = 0;
    }
    if (f.kind === 'dummy') {  // dummies wobble back to their post and heal up
      f.x += (f.hx - f.x) * Math.min(1, dt * 3); f.y += (f.hy - f.y) * Math.min(1, dt * 3);
      f.regen -= dt; if (f.regen <= 0) f.hp = f.max;
    } else if (f.kind === 'sparrer') {
      if (f.down > 0) { f.down -= dt; if (f.down <= 0) { f.hp = f.max; f.x = f.hx; f.y = f.hy; m.pops.push({ x: f.x + 0.5, y: f.y, txt: 'Back up!', t: 0, col: '#9fd6ff' }); } continue; }
      const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy);
      f.cd -= dt;
      if (d > 0.9 && d < 9) {  // close in on you
        const sp = 1.7 * dt, nx = f.x + dx / d * sp, ny = f.y + dy / d * sp;
        if (floorOk(nx, f.y)) f.x = nx; if (floorOk(f.x, ny)) f.y = ny;
        f.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); f.walkT += dt;
      } else f.walkT = 0;
      if (d <= 1.0 && f.cd <= 0) {  // punch
        f.cd = 1.3;
        const dmg = 6 + Math.floor(Math.random() * 5);
        m.playerHp = Math.max(0, m.playerHp - dmg); m.hurt = 0.25;
        m.pops.push({ x: p.x + 0.5, y: p.y - 0.3, txt: `-${dmg}`, t: 0, col: '#ff6b6b' });
        if (m.playerHp <= 0) {
          toast('You got knocked out! You dust yourself off and get back up.', 'bad');
          m.playerHp = 100; p.x = p.tx = 10; p.y = p.ty = 12; m.path = [];
          for (const g of m.fighters) if (g.kind === 'sparrer') { g.x = g.hx; g.y = g.hy; g.cd = 2; }
        }
      }
    }
  }
  m.hurt = Math.max(0, (m.hurt || 0) - dt);
  if (m.pops) { for (const q of m.pops) q.t += dt; m.pops = m.pops.filter(q => q.t < 1); }
}
// drawing: the people in the Outline, fighters with health bars, your tool, slash arcs, damage numbers
function drawVoid(g, items) {
  const m = MAP, f6 = Math.floor(mapAnim * 6) % 2;
  if (m.voidRoom === 'obby') drawObby(g, items);
  if (m.gate) {
    const G = m.gate;
    items.push({ y: G.y + 2, draw: () => {
      g.fillStyle = `rgba(90,220,120,${0.16 + 0.1 * Math.sin(mapAnim * 3)})`;
      g.beginPath(); g.ellipse(G.x * MT + 32, G.y * MT + 92, 40, 11, 0, 0, Math.PI * 2); g.fill();
      g.drawImage(IMG[`map/obby_gate_${Math.floor(mapAnim * 9) % 6}`], G.x * MT, G.y * MT);
    } });
  }
  if (m.portal) {  // the big portal: floor glow, the animated arch, and sparkles being pulled in
    const P = m.portal, px = P.x * MT, py = P.y * MT, pulse = 0.5 + 0.5 * Math.sin(mapAnim * 3);
    items.push({ y: P.y + P.h - 1, draw: () => {
      g.fillStyle = `rgba(155,89,208,${0.18 + pulse * 0.14})`;
      g.beginPath(); g.ellipse(px + 48, py + P.h * MT - 4, 70 + pulse * 8, 18 + pulse * 3, 0, 0, Math.PI * 2); g.fill();
      g.drawImage(IMG[`map/portal_big_${Math.floor(mapAnim * 10) % 6}`], px, py);
      for (const s of m.sparks) { g.fillStyle = s.life > 0.5 ? '#ffffff' : '#d8b0ff'; g.fillRect(Math.round(s.x), Math.round(s.y), 3, 3); }
    } });
  }
  if (m.special) for (const s of m.special) {
    const img = IMG[s.img], sz = 32 * s.scale;
    items.push({ y: s.y, draw: () => g.drawImage(img, s.x * MT + 16 - sz / 2, s.y * MT + 28 - sz, sz, sz) });
  }
  if (m.fighters) for (const f of m.fighters) {
    if (f.down > 0 && f.kind === 'sparrer') continue;
    items.push({ y: f.y, draw: () => {
      const px = Math.round(f.x * MT), py = Math.round(f.y * MT);
      let img, sz = 32;
      if (f.kind === 'dummy') img = IMG['map/dummy'];
      else if (f.kind === 'collector') { img = IMG[`map/stranger_${Math.floor(mapAnim * 1.5) % 2}`]; sz = 40; }
      else img = IMG[`map/ped_${f.look}_${f.dir}_${f.walkT > 0 ? f6 : 0}`];
      g.save();
      if (f.flash > 0) g.filter = 'brightness(3)';
      g.drawImage(img, px + 16 - sz / 2, py + 28 - sz, sz, sz);
      g.restore();
      if (f.max !== Infinity && f.hp < f.max) {  // health bar
        g.fillStyle = '#000a'; g.fillRect(px + 4, py - 8, 24, 5);
        g.fillStyle = f.hp / f.max > 0.5 ? '#7fc46a' : f.hp / f.max > 0.2 ? '#f2c53d' : '#e5534b'; g.fillRect(px + 5, py - 7, 22 * f.hp / f.max, 3);
      }
    } });
  }
  // your tool, swung in an arc in front of you
  const p = m.p, tool = toolNow(), swinging = p.atkT > 0;
  // Hollow Purple isn't something you hold: nothing in your hands, it just happens (purple.js)
  if ((tool && !TOOLS[tool].noHold) || swinging) items.push({ y: p.y + 0.02, draw: () => {
    const T = swinging ? p.atkTool : TOOLS[tool];
    const key = swinging ? Object.keys(TOOLS).find(k => TOOLS[k] === p.atkTool) : tool;
    const jh = typeof jumpHeight === 'function' ? jumpHeight(p) : 0;
    const hx = p.x * MT + 16 + (p.dir === 'right' ? 5 : p.dir === 'left' ? -5 : p.dir === 'down' ? 6 : -6), hy = p.y * MT + 16 - jh;
    const base = DIR_ANG[p.dir] || 0, dur = T && T.slow ? 0.42 : 0.26, t = swinging ? Math.min(1, p.atkT / dur) : 0;
    const ang = swinging ? base - 1.7 + t * 2.9 : base - 1.0;
    if (swinging && t > 0.15 && t < 0.8) {  // slash arc
      g.strokeStyle = T.color; g.globalAlpha = 0.55 * (1 - Math.abs(t - 0.45) * 2); g.lineWidth = 4;
      g.beginPath(); g.arc(hx, hy, T.reach * 22, base - Math.PI / 2 - 1.7, base - Math.PI / 2 - 1.7 + t * 2.9); g.stroke(); g.globalAlpha = 1;
    }
    if (!key) return;
    g.save(); g.translate(hx, hy); g.rotate(ang);
    g.drawImage(IMG[`map/tool_${key}`], -16, -30, 32, 32);
    g.restore();
  } });
  // damage numbers float up and fade
  if (m.cast) items.push({ y: 998, draw: () => drawCast(g) });
  if (m.pops) items.push({ y: 999, draw: () => {
    g.textAlign = 'center';
    for (const q of m.pops) {
      g.globalAlpha = 1 - q.t; g.font = `${q.big ? 26 : 18}px VT323, monospace`;
      g.fillStyle = '#000'; g.fillText(q.txt, q.x * MT + 1, q.y * MT - q.t * 24 + 1);
      g.fillStyle = q.col; g.fillText(q.txt, q.x * MT, q.y * MT - q.t * 24);
    }
    g.globalAlpha = 1;
  } });
}
function drawVoidHud(g) {
  const m = MAP;
  if (m.warp > 0) {  // warp-in: a purple flash that shrinks down to a pixel iris
    const t = m.warp / 0.7, r = (1 - t) * Math.hypot(mcv.width, mcv.height);
    g.fillStyle = `rgba(155,89,208,${Math.min(1, t * 1.4)})`;
    g.beginPath(); g.rect(0, 0, mcv.width, mcv.height); g.arc(mcv.width / 2, mcv.height / 2, Math.max(0, r), 0, Math.PI * 2, true); g.fill();
  }
  if (m.voidRoom === 'obby') drawObbyHud(g);
  const tool = toolNow();
  if (tool || inVoid()) {
    g.font = '16px VT323, monospace'; g.textAlign = 'left'; g.textBaseline = 'middle';
    const txt = tool && TOOLS[tool].hint ? `${TOOLS[tool].name} · ${TOOLS[tool].hint}` : `${tool ? TOOLS[tool].name : 'Fists'} · F/click swing`;
    const w = g.measureText(txt).width + 12;
    g.fillStyle = '#000b'; g.fillRect(8, mcv.height - 26, w, 20); g.fillStyle = '#ffe9a3'; g.fillText(txt, 14, mcv.height - 15);
  }
  if (inArena()) {
    g.fillStyle = '#000c'; g.fillRect(8, 30, 130, 22);
    g.fillStyle = '#333'; g.fillRect(12, 38, 100, 8);
    g.fillStyle = m.playerHp > 50 ? '#7fc46a' : m.playerHp > 20 ? '#f2c53d' : '#e5534b'; g.fillRect(12, 38, m.playerHp, 8);
    g.font = '15px VT323, monospace'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(`${m.playerHp}`, 116, 42);
    if (m.hurt > 0) { g.fillStyle = `rgba(255,0,0,${m.hurt * 0.8})`; g.fillRect(0, 0, mcv.width, mcv.height); }
  }
}
function voidTick(dt) {
  atkTick(dt); castTick(dt); fightTick(dt); obbyTick(dt);
  const m = MAP;
  if (m && m.warp > 0) m.warp -= dt;
  if (m && m.portal) {  // sparkles spiral into the portal's centre
    const P = m.portal, cx = P.x * MT + 48, cy = P.y * MT + 72;
    if (m.sparks.length < 40 && Math.random() < dt * 30) {
      const a = Math.random() * Math.PI * 2, r = 70 + Math.random() * 40;
      m.sparks.push({ x: cx + Math.cos(a) * r, y: cy + Math.abs(Math.sin(a)) * r * 0.9 - 20, life: 1 });  // from the room side, not the wall
    }
    for (const s of m.sparks) {
      const dx = cx - s.x, dy = cy - s.y, d = Math.hypot(dx, dy) || 1;
      s.x += (dx / d * 55 - dy / d * 40) * dt; s.y += (dy / d * 55 + dx / d * 40) * dt; s.life -= dt * 0.8;
      if (d < 10) s.life = 0;
    }
    m.sparks = m.sparks.filter(s => s.life > 0);
  }
}
// ------------------------------------------------------------------ your own Hollow Purple (maid outfit + rubber duck)
// Blue and Red appear at your sides, spiral together over your head, then a sphere and a beam fire the way you face.
const uwuPurpleReady = () => fitNow() === 'maid' && toolNow() === 'duck';
function giveDuck() {
  S.tools = S.tools || {};
  if (S.tools.duck) return;
  S.tools.duck = true; save();
  toast('The pigeon drops a rubber duck at your feet. It squeaks ominously.', 'good');
}
function castHollowPurple() {
  const m = MAP, p = m.p;
  if (m.cast) return;
  if ((S.cd.uwuPurple || 0) > S.time) return toast('Your cursed energy is still recharging... uwu', '');
  S.cd.uwuPurple = S.time + 3;
  m.pops = m.pops || [];  // out in the city there's no floating text list yet
  m.cast = { t: 0, dir: p.dir, x: p.x, y: p.y, hit: new Set() };
  S.stats.uwuPurple = (S.stats.uwuPurple || 0) + 1;
  m.pops.push({ x: p.x + 0.5, y: p.y - 0.8, txt: 'Cursed Technique Lapse: BLUE', t: 0, col: '#8fc8ff' });
}
function castTick(dt) {
  const m = MAP, c = m && m.cast;
  if (m && m.pops && !m.fighters) { for (const q of m.pops) q.t += dt; m.pops = m.pops.filter(q => q.t < 1); }  // arenas age these in fightTick
  if (!c) return;
  const prevT = c.t;
  c.t += dt;
  if (prevT < 0.35 && c.t >= 0.35) m.pops.push({ x: c.x + 0.5, y: c.y - 0.8, txt: 'Reversal: RED', t: 0, col: '#ff9a93' });
  if (prevT < 0.75 && c.t >= 0.75) m.pops.push({ x: c.x + 0.5, y: c.y - 1.1, txt: 'HOLLOW PURPLE!', t: 0, col: '#d8b0ff', big: true });
  if (prevT < 1.0 && c.t >= 1.0) m.shakeT = 0.45;
  if (c.t >= 1.0) {  // the sphere flies up to 9 tiles, hitting everything along the beam
    const [dx, dy] = DIR_V[c.dir], dist = Math.min(9, (c.t - 1.0) * 60), sx = c.x + dx * dist, sy = c.y + dy * dist;  // near-instant
    c.sx = sx; c.sy = sy;
    if (m.fighters) for (const f of m.fighters) {
      if (c.hit.has(f) || f.down > 0) continue;
      const along = (f.x - c.x) * dx + (f.y - c.y) * dy, off = Math.abs((f.x - c.x) * dy - (f.y - c.y) * dx);
      if (along < 0 || along > dist || off > 1.1) continue;
      c.hit.add(f);
      if (f.kind === 'collector') { m.cast = null; return startHollowPurple(TOOLS.duck, 'me'); }
      hitFighter(f, { name: 'Hollow Purple', dmg: 60, knock: 3, color: '#d8b0ff', word: 'PURPLE!' }, dx, dy);
    }
    if (m.birds) for (const b of m.birds) if (b.state === 'ground' && Math.hypot(b.x - sx, b.y - sy) < 2.5) { b.state = 'fly'; b.t = 0; b.vx = dx * 5; b.vy = dy * 5 - 2; b.flyFor = 2; S.stats.birds++; }
  }
  if (c.t >= 1.9) m.cast = null;
}
// drawn on the map with the same fx frames, doubled like every other sprite
function drawCast(g) {
  const m = MAP, c = m.cast;
  if (!c) return;
  const img = k => IMG[`fx/${k}`], tick = Math.floor(c.t * 30), f4 = tick % 4, f2 = Math.floor(tick / 2) % 2;
  const at = (im, x, y) => { if (im) g.drawImage(im, Math.round(x - im.width), Math.round(y - im.height), im.width * 2, im.height * 2); };
  const px = c.x * MT + 16, py = c.y * MT + 4;  // just above your head
  const [dx, dy] = DIR_V[c.dir];
  if (c.t < 1.0) {  // Blue and Red at your sides, spiralling together
    const grow = Math.min(3, Math.floor(c.t * 8)), spin = Math.max(0, c.t - 0.5) * 6, r = 34 * (c.t < 0.5 ? 1 : Math.max(0, 1 - (c.t - 0.5) * 2));
    at(img(`blue_${grow}_${f4}`), px + Math.cos(spin) * r, py + Math.sin(spin) * r * 0.5);
    if (c.t >= 0.35) at(img(`red_${Math.min(3, Math.floor((c.t - 0.35) * 8))}_${f4}`), px - Math.cos(spin) * r, py - Math.sin(spin) * r * 0.5);
    if (c.t >= 0.75) at(img(`purple_${Math.min(4, Math.floor((c.t - 0.75) * 16))}_${f2}`), px, py);
    return;
  }
  const ex = c.sx * MT + 16, ey = c.sy * MT + 4, len = Math.hypot(ex - px, ey - py), beam = img(`beam_${f2}`);
  if (beam && len > 4) {  // the beam from you to the sphere
    g.save(); g.translate(px, py); g.rotate(Math.atan2(dy, dx)); g.globalAlpha = c.t > 1.6 ? Math.max(0, (1.9 - c.t) / 0.3) : 1;
    g.drawImage(beam, 0, -28, len, 56); g.restore();
  }
  if (c.t < 1.75) at(img(`hollow_1_${f2}`), ex, ey);
}


// ------------------------------------------------------------------ the Collector fights back: HOLLOW PURPLE
let battle = null;
function battleEl() {
  let el = document.getElementById('battle');
  if (el) return el;
  el = document.createElement('div'); el.id = 'battle'; el.hidden = true;
  el.innerHTML = `<div class="bscene"><img class="bbg" src="assets/ui/battle_bg.png" alt=""><canvas id="bfx" width="240" height="135"></canvas>
    <img id="bThem" src="assets/ui/collector_big.png" alt="">
    <img id="bMe" alt="">
    <div class="hpbox them"><div class="nm">THE COLLECTOR <span>Lv.100</span></div><div class="bar"><span>HP</span><div class="fill"><div id="bThemHp"></div></div></div></div>
    <div class="hpbox me"><div class="nm">YOU <span>Lv.5</span></div><div class="bar"><span>HP</span><div class="fill"><div id="bMeHp"></div></div></div><div class="num" id="bMeNum">100/100</div></div>
    <div class="dlg"><div id="bText"></div><div id="bNext">▼</div></div></div>`;
  document.getElementById('app').appendChild(el);
  el.addEventListener('click', () => battleNext());
  return el;
}
function startHollowPurple(T, caster = 'them') {
  const el = battleEl(), fit = fitNow();
  MAP.path = []; keysDown.clear();
  el.querySelector('#bMe').src = `assets/ui/player_front_${fit}.png`;
  el.querySelector('#bMe').classList.remove('caster');
  el.querySelector('#bThemHp').style.width = '100%'; el.querySelector('#bMeHp').style.width = '100%';
  el.querySelector('#bMeHp').classList.remove('drain'); el.querySelector('#bThemHp').classList.remove('drain');
  el.querySelector('#bMeNum').textContent = '100/100';
  const cv = el.querySelector('#bfx'); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
  el.classList.remove('flash', 'shake'); el.hidden = false;
  const move = T.name === 'Fists' ? 'a PUNCH' : `the ${T.name.toUpperCase()}`;
  const yours = caster === 'me';
  battle = {
    i: -1, timer: null, anim: null, caster,
    steps: yours ? [  // the maid with the rubber duck turns it around
      { text: 'You challenged THE COLLECTOR!' },
      { text: 'You squeezed the RUBBER DUCK. *squeak*' },
      { text: 'THE COLLECTOR: "...Is that a duck?"' },
      { text: 'You: "UwU!"' },
      { text: 'Cursed Technique Lapse: BLUE.', fx: 'blue' },
      { text: 'Cursed Technique Reversal: RED.', fx: 'red' },
      { text: 'Imaginary Technique...', fx: 'merge' },
      { text: 'HOLLOW PURPLE!', fx: 'purple' },
      { text: 'It’s super effective!' },
      { text: 'THE COLLECTOR endured the hit!' },
      { text: 'THE COLLECTOR: "...Impressive."' },
      { text: 'THE COLLECTOR: "...uwu."' },
      { text: 'THE COLLECTOR tipped his hat to you and vanished into the dark.', fx: 'vanish' },
    ] : [
      { text: 'You challenged THE COLLECTOR!' },
      { text: `You swung ${move}!`, fx: 'hitThem' },
      { text: '...It had no effect.' },
      { text: 'THE COLLECTOR tipped his hat.', fx: 'hatTip' },
      { text: 'THE COLLECTOR: "Throughout heaven and earth... I alone am the honored one."' },
      { text: 'Cursed Technique Lapse: BLUE.', fx: 'blue' },
      { text: 'Cursed Technique Reversal: RED.', fx: 'red' },
      { text: 'Imaginary Technique...', fx: 'merge' },
      { text: 'HOLLOW PURPLE!', fx: 'purple' },
      { text: 'It’s super effective!' },
      { text: 'You fainted!', fx: 'faint' },
      { text: 'THE COLLECTOR: "...You were never here."' },
    ],
  };
  if (!yours && T.fx === 'slash') battle.steps.splice(1, 2,  // the Slash technique: eight bright cuts before he gets serious
    { text: 'You used SLASH!' },
    { text: 'Eight cuts in the blink of an eye!', fx: 'slash' },
    { text: 'It’s super effective!' },
    { text: 'THE COLLECTOR: "...You cut my coat."' });
  if (yours) S.stats.honored = (S.stats.honored || 0) + 1; else S.stats.hollowed = (S.stats.hollowed || 0) + 1;
  battleNext();
}
function battleNext() {
  const b = battle;
  if (!b || b.busy) return;
  const box = document.getElementById('bText');
  if (b.timer) { clearInterval(b.timer); b.timer = null; box.textContent = b.steps[b.i].text; document.getElementById('bNext').hidden = false; return; }
  b.i++;
  if (b.i >= b.steps.length) return endBattle();
  const st = b.steps[b.i];
  let n = 0; box.textContent = ''; document.getElementById('bNext').hidden = true;
  b.timer = setInterval(() => { box.textContent = st.text.slice(0, ++n); if (n >= st.text.length) { clearInterval(b.timer); b.timer = null; document.getElementById('bNext').hidden = false; } }, 30);
  if (st.fx) battleFx(st.fx);
}
// the effects are pre-rendered sprite frames in assets/fx (see hollow_purple_fx() in tools/make_city_assets.py),
// played on a 240x135 canvas that's scaled up 4x with hard pixels like the rest of the game
CITY_ASSETS.push(
  ...['blue', 'red'].flatMap(c => [0, 1, 2, 3].flatMap(s => [0, 1, 2, 3].map(f => `fx/${c}_${s}_${f}`))),
  ...[0, 1, 2, 3, 4].flatMap(s => [0, 1].map(f => `fx/purple_${s}_${f}`)),
  ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap(s => [0, 1].map(f => `fx/hollow_${s}_${f}`)),
  'fx/bolt_0', 'fx/bolt_1', 'fx/bolt_2', 'fx/trail_0', 'fx/trail_1', 'fx/beam_0', 'fx/beam_1', ...[0, 1, 2, 3, 4, 5, 6, 7].map(f => `fx/impact_${f}`),
);
const fxImg = k => IMG[`fx/${k}`];
function fxAt(g, img, x, y) { if (img) g.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2)); }
function battleFx(kind) {
  const el = document.getElementById('battle'), cv = document.getElementById('bfx'), g = cv.getContext('2d');
  const them = document.getElementById('bThem'), me = document.getElementById('bMe');
  if (kind === 'hitThem') { them.classList.remove('hit'); void them.offsetWidth; them.classList.add('hit'); return; }
  if (kind === 'hatTip') { them.classList.add('serious'); return; }  // he keeps the hat on; the aura says enough
  if (kind === 'faint') { me.classList.add('fainted'); return; }
  if (kind === 'vanish') { them.classList.add('fainted'); return; }
  // whoever casts it: his hands (top right) or you (bottom left), in canvas pixels
  const yours = battle.caster === 'me';
  // yours forms just in front of you (up by your raised hand), and you're drawn over it, so it sits behind your sprite
  const [bx, by] = yours ? [82, 58] : [172, 44], [mx, my] = yours ? [176, 50] : [60, 96];
  me.classList.toggle('caster', yours);
  const s = battle.orbs = battle.orbs || { tick: 0, trail: [] };
  if (kind === 'blue') s.blue = { x: bx + 20, y: by, age: 0 };
  if (kind === 'red') s.red = { x: bx - 20, y: by, age: 0 };
  if (kind === 'merge') s.merge = 0;
  if (kind === 'purple') { s.fire = 0; s.merge = undefined; battle.busy = true; }  // the orb in his hands becomes the blast
  if (battle.anim) return;
  g.imageSmoothingEnabled = false;
  const frame = () => {
    if (!battle || !battle.orbs) return;
    s.tick++;
    const f4 = s.tick % 4, f2 = Math.floor(s.tick / 2) % 2;
    g.clearRect(0, 0, 240, 135);
    const wob = () => Math.round((Math.random() - 0.5) * 2);
    // Blue and Red grow in over a few frames, then spiral into his hands when they merge
    for (const [o, name] of [[s.blue, 'blue'], [s.red, 'red']]) {
      if (!o) continue;
      o.age++;
      if (s.merge !== undefined) {
        const a = Math.atan2(o.y - by, o.x - bx) + 0.18, d = Math.hypot(o.x - bx, o.y - by) * 0.93;
        o.x = bx + Math.cos(a) * d; o.y = by + Math.sin(a) * d;
      }
      fxAt(g, fxImg(`${name}_${Math.min(3, Math.floor(o.age / 5))}_${f4}`), o.x + wob(), o.y + wob());
    }
    if (s.blue && s.red && s.merge !== undefined && s.tick % 2 === 0) {  // lightning crackles between them
      const bolt = fxImg(`bolt_${s.tick % 3}`), dx = s.red.x - s.blue.x, dy = s.red.y - s.blue.y, len = Math.hypot(dx, dy);
      if (bolt && len > 2) { g.save(); g.translate(Math.round(s.blue.x), Math.round(s.blue.y)); g.rotate(Math.atan2(dy, dx)); g.drawImage(bolt, 0, -6, Math.round(len), 12); g.restore(); }
    }
    if (s.merge !== undefined) {
      s.merge = Math.min(1, s.merge + 0.015);
      if (s.merge > 0.45) fxAt(g, fxImg(`purple_${Math.min(4, Math.floor((s.merge - 0.45) / 0.11))}_${f2}`), bx, by);
    }
    if (s.fire !== undefined) {  // Hollow Purple tears across the screen, same size the whole way, a pixel beam behind it
      s.fire = Math.min(1.45, s.fire + (s.fire < 1 ? 0.13 : 0.03));  // ~0.25s to cross the screen, then the impact plays out
      const f = Math.min(1, s.fire), x = bx + (mx - bx) * f, y = by + (my - by) * f;
      const beam = fxImg(`beam_${f2}`), blen = Math.hypot(x - bx, y - by);
      if (beam && blen > 2 && s.fire < 1.3) {
        g.save(); g.translate(bx, by); g.rotate(Math.atan2(y - by, x - bx));
        g.drawImage(beam, 0, -14, Math.round(blen), 28); g.restore();
      }
      if (f < 1 && s.tick % 2 === 0) s.trail.push({ x: x + wob() * 4, y: y + wob() * 4, life: 30 });
      for (const t of s.trail) { t.life--; if (t.life > 0) fxAt(g, fxImg(`trail_${(t.life >> 2) & 1}`), t.x, t.y); }
      if (s.blue) s.blue = s.red = null;
      if (f < 1) fxAt(g, fxImg(`hollow_2_${f2}`), x, y);
      if (f >= 1 && !s.hit) {  // impact: stepped flash, shake, and the debris frames
        s.hit = s.tick;
        el.classList.add('flash', 'shake'); setTimeout(() => el.classList.remove('shake'), 640);
        if (yours) {  // he takes it... and barely stays standing
          const hp = document.getElementById('bThemHp'); hp.style.width = '1%'; hp.classList.add('drain');
          them.classList.remove('hit'); void them.offsetWidth; them.classList.add('hit');
        } else {
          const hp = document.getElementById('bMeHp'); hp.style.width = '0%'; hp.classList.add('drain');
          document.getElementById('bMeNum').textContent = '0/100';
        }
      }
      if (s.hit) {
        const k = Math.floor((s.tick - s.hit) / 2);
        if (k < 8) fxAt(g, fxImg(`impact_${k}`), mx, my);
      }
      if (s.fire >= 1.45) { battle.busy = false; s.fire = undefined; g.clearRect(0, 0, 240, 135); battle.anim = null; battleNext(); return; }
    }
    battle.anim = setTimeout(frame, 33);  // ~30fps, chunky like the rest of the game
  };
  battle.anim = setTimeout(frame, 33);
}
function endBattle() {
  const el = document.getElementById('battle');
  el.classList.add('whiteout');
  setTimeout(() => {
    el.hidden = true; el.classList.remove('whiteout', 'flash');
    document.getElementById('bThem').classList.remove('serious', 'hit', 'fainted'); document.getElementById('bMe').classList.remove('fainted');
    if (battle && battle.anim) clearTimeout(battle.anim);
    const won = battle && battle.caster === 'me';
    battle = null;
    if (won) {  // you stay in the arena; he's gone for now
      MAP.path = [];
      toast('The Collector is gone. Somewhere, a pigeon coos respectfully.', 'good');
      save();
      return;
    }
    // you wake up back in the lobby
    const lobby = MAP.backTo ? MAP.backTo.map : MAP;
    MAP = lobby; MAP.p.x = MAP.p.tx = 9; MAP.p.y = MAP.p.ty = 9; MAP.p.dir = 'down'; MAP.path = [];
    toast('You wake up in the lobby. Your whole body hurts. Maybe leave the hat guy alone.', 'bad');
    save();
  }, 1200);
}

// ------------------------------------------------------------------ input
window.addEventListener('keydown', e => {
  const t = e.target;
  if (t && t.closest && t.closest('textarea, input, select')) return;
  const bt = document.getElementById('battle');
  if (bt && !bt.hidden) { e.stopPropagation(); if (['Space', 'Enter', 'KeyE', 'KeyF'].includes(e.code)) { e.preventDefault(); battleNext(); } return; }  // the battle swallows every key
  if (talkOpen) {
    if (e.key === 'Escape') { closeTalk(); e.stopPropagation(); }
    else if (['Space', 'Enter', 'KeyE'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); talkNext(); }
    return;
  }
  if ($('mapView').hidden || e.repeat) return;
  if (e.code === 'KeyF') attack();
}, true);
// in The Outline a click swings (unless you clicked someone to talk to)
mcv.addEventListener('mousedown', e => {
  if (e.button !== 0 || !inVoid() || MAP.open || talkOpen) return;
  const tt = mapTileFromEvent(e);
  if (MAP.interact.has(tt.y * MAP.w + tt.x)) return;
  MAP.path = [];
  const dx = tt.x - MAP.p.tx, dy = tt.y - MAP.p.ty;
  if (dx || dy) MAP.p.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  attack();
});

// secret achievements
ACH.push(
  ['uwupurple', 'Nah, She\u2019d Win', 'Cast Hollow Purple in the maid outfit with a rubber duck.', () => (S.stats.uwuPurple || 0) >= 1],
  ['honored', 'Throughout Heaven and Bathtub', 'Hit the Collector with your own Hollow Purple.', () => (S.stats.honored || 0) >= 1],
  ['outline', 'Beyond the Map', 'Walk into The Outline.', () => !!(S.stats.visited && S.stats.visited.outline)],
  ['ko10', 'Sparring Champ', 'Knock out 10 sparring partners in the arena.', () => (S.stats.kos || 0) >= 10],
  ['purple', 'Nah, I’d Win', 'Pick a fight with the Collector.', () => (S.stats.hollowed || 0) >= 1],
);
