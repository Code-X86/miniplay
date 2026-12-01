'use strict';
// =====================================================================
//  ONLINE: multiplayer for Cursed Clash (the transport is in net.js).
//
//  Open world: everyone online walks the same city. Your position and
//  facing go out ~15x/s; other players glide to theirs and face the way
//  they face. Leaving the world (menus, a house, a bot fight) hides you.
//
//  Duels: walk up to a player (green name), F, and they are asked whether
//  they accept. On yes the challenger's game runs the fight ("host"); the
//  other player's game ("guest") sends its controls every frame and draws
//  what the host sends back ~30x/s: the whole fight state plus particles
//  and sounds. Best of 3; ESC offers to forfeit. Dev-menu cheats are off
//  in online duels.
//
//  Dev menu: "KICK PLAYERS" lists who is online. Kicking works for staff
//  signed in on the site; the server checks, not this code.
// =====================================================================
const ONLINE = {
  sentAt: 0, last: null, hidden: true, queue: [], waiting: null,
  duel: null, snap: null, menu: false, result: null, kickOpen: false, kickArm: null,
};

// ---- helpers ------------------------------------------------------------------------------
const OK_LOOK = { hairStyle: HAIRS.concat(['hood']), face: FACES.concat(['void']), outfit: OUTFITS, build: Object.keys(BUILDS), domain: Object.keys(DOMAINS) };
function onlineLook(l) {
  const o = { ...DEFAULT_LOOK };
  if (l && typeof l === 'object') {
    for (const k of ['skin', 'hair', 'top', 'pants', 'aura', 'eye']) if (typeof l[k] === 'string' && /^#[0-9a-f]{6}$/i.test(l[k])) o[k] = l[k];
    for (const k in OK_LOOK) if (OK_LOOK[k].includes(l[k])) o[k] = l[k];
  }
  return o;
}
const onlineName = s => String(s || 'SORCERER').toUpperCase().replace(/[^A-Z0-9 -]/g, '').slice(0, 12) || 'SORCERER';
const onlineAura = a => (typeof a === 'string' && AURAS[a] && a !== 'none' ? a : null);
function remotes() { return world.people.filter(p => p.remote); }

// ---- the open world -----------------------------------------------------------------------
function onlinePerson(d, full) {
  let p = world.people.find(q => q.id === d.id);
  if (!p) {
    if (!full) return;
    p = { id: d.id, remote: true, x: d.x, y: d.y, nx: d.x, ny: d.y, hx: d.x, hy: d.y, t: 0, beaten: 0, anim: 0, dir: 'down', moving: false };
    world.people.push(p);
  }
  if (full) {
    p.name = onlineName(d.name);
    const key = JSON.stringify(d.look || null) + p.name;
    if (key !== p.lookKey) { p.lookKey = key; p.def = makeChar({ ...onlineLook(d.look), name: p.name }); }
    p.lvl = Math.max(1, Math.min(99, d.lvl | 0));
    p.aura = onlineAura(d.aura);
  }
  if (typeof d.x === 'number' && typeof d.y === 'number') { p.nx = d.x; p.ny = d.y; }
  if (['up', 'down', 'left', 'right'].includes(d.dir)) p.dir = d.dir;
  p.netMoving = !!d.moving;
  p.busy = !!d.busy;
}
ONLINE.glide = function (p) { // called every frame for each remote player (updateWorld)
  const dx = p.nx - p.x, dy = p.ny - p.y, d = Math.hypot(dx, dy);
  if (d > 200) { p.x = p.nx; p.y = p.ny; } else if (d > 0.05) { p.x += dx * 0.3; p.y += dy * 0.3; }
  p.moving = p.netMoving || d > 0.6;
};
ONLINE.worldTick = function (w) { // called every frame in the world (updateWorld)
  if (!Net.online) return;
  const now = frameCount, kit = { lo: save.loadout, unl: save.unlocked };
  const sig = w.x.toFixed(1) + w.y.toFixed(1) + w.dir + w.moving;
  if (ONLINE.hidden || (sig !== ONLINE.last && now - ONLINE.sentAt >= 4) || now - ONLINE.sentAt >= 60) {
    ONLINE.hidden = false; ONLINE.last = sig; ONLINE.sentAt = now;
    Net.send('state', { name: PC().name, look: save.look, lvl: save.lvl, aura: myAura() === AURAS.none ? null : save.aura, x: w.x, y: w.y, dir: w.dir, moving: w.moving, kit });
  }
};
ONLINE.label = function () {
  if (Net.kicked) return ['KICKED FROM ONLINE PLAY', '#ff6060'];
  if (!Net.online) return [Net.ws ? 'CONNECTING...' : 'OFFLINE (BOTS)', '#888'];
  const n = remotes().length;
  return ['ONLINE - ' + (n ? n + ' PLAYER' + (n > 1 ? 'S' : '') + ' HERE' : 'NOBODY ELSE YET'), '#60ff80'];
};

Net.on('welcome', d => {
  world.people = world.people.filter(p => !p.remote);
  ONLINE.hidden = true; ONLINE.queue = []; ONLINE.waiting = null;
  if (Array.isArray(d.players)) for (const p of d.players.slice(0, 300)) if (p && typeof p.id === 'string') onlinePerson(p, true);
});
Net.on('state', d => { if (d && typeof d.id === 'string') onlinePerson(d, true); });
Net.on('move', d => { if (d && typeof d.id === 'string') onlinePerson(d, false); });
Net.on('leave', d => { world.people = world.people.filter(p => p.id !== d.id); ONLINE.queue = ONLINE.queue.filter(c => c.from !== d.id); });
Net.on('disconnected', () => {
  world.people = world.people.filter(p => !p.remote);
  ONLINE.queue = []; ONLINE.waiting = null;
  if (world.prompt && world.prompt.ch) world.prompt = null;
  if (ONLINE.duel && !ONLINE.result) onlineResult(null, 'CONNECTION LOST');
});
Net.on('notice', d => showToast(String(d.text || '').toUpperCase().slice(0, 60), '#ff60ff'));
Net.on('kicked', d => {
  showToast('YOU WERE KICKED FROM ONLINE PLAY (' + (d.minutes | 0) + ' MIN)', '#ff6060');
  if (ONLINE.duel && !ONLINE.result) onlineResult(null, 'KICKED');
});

// ---- challenges ---------------------------------------------------------------------------
ONLINE.challenge = function (p) { // wInteract: walked up to a remote player and pressed F
  if (!Net.online) { showToast('OFFLINE', '#aaa'); return; }
  if (p.busy) { showToast(p.name + ' IS IN A DUEL', '#aaa'); return; }
  world.prompt = { text: 'CHALLENGE ' + p.name + ' (LV ' + p.lvl + ') TO AN ONLINE DUEL?', yes: () => {
    Net.send('challenge', { to: p.id }); ONLINE.waiting = { to: p.id, name: p.name };
    showToast('CHALLENGE SENT. WAITING FOR ' + p.name + '...', '#fff'); SFX.select();
  } };
};
Net.on('challenge', (d, from) => {
  if (!d || typeof d.from !== 'string') return;
  ONLINE.queue = ONLINE.queue.filter(c => c.from !== d.from);
  ONLINE.queue.push({ from: d.from, name: onlineName(d.name), lvl: d.lvl | 0, at: Date.now() });
  SFX.clash();
});
Net.on('challenge:cancel', d => {
  ONLINE.queue = ONLINE.queue.filter(c => c.from !== d.from);
  if (world.prompt && world.prompt.ch === d.from) { world.prompt = null; showToast('THE CHALLENGE WAS WITHDRAWN', '#aaa'); }
});
Net.on('challenge:reply', d => {
  const name = (ONLINE.waiting && ONLINE.waiting.name) || 'THEY';
  ONLINE.waiting = null;
  if (d.accept) return;
  const why = { declined: name + ' DECLINED', busy: name + ' IS BUSY', timeout: 'NO ANSWER FROM ' + name, gone: 'THAT PLAYER LEFT', left: name + ' LEFT', wait: 'WAIT A MOMENT BEFORE CHALLENGING AGAIN', cancelled: 'CHALLENGE CANCELLED' }[d.reason] || name + ' DECLINED';
  showToast(why, '#ff9090');
});
function onlineAskNext() { // show the oldest waiting challenge once the world is free for it
  const w = world;
  ONLINE.queue = ONLINE.queue.filter(c => Date.now() - c.at < 19000);
  if (scene !== 'world' || w.dialog || w.prompt || w.pause || w.big || !ONLINE.queue.length) return;
  const c = ONLINE.queue.shift();
  w.prompt = { ch: c.from, text: c.name + ' (LV ' + c.lvl + ') CHALLENGES YOU TO A DUEL! ACCEPT?',
    yes: () => { Net.send('challenge:reply', { to: c.from, accept: true }); showToast('ACCEPTED!', '#60ff80'); },
    no: () => { Net.send('challenge:reply', { to: c.from, accept: false }); } };
}

// ---- duels: setup ---------------------------------------------------------------------------
const ACT_BIT = {}; ACTS.forEach((a, i) => { ACT_BIT[a] = 1 << i; });
const bitsOf = h => { let b = 0; for (const a of ACTS) if (h[a]) b |= ACT_BIT[a]; return b; };
const heldOf = b => { const h = {}; for (const a of ACTS) h[a] = !!(b & ACT_BIT[a]); return h; };

Net.on('duel:start', d => {
  if (!d || typeof d.id !== 'string' || !d.opp || (d.role !== 'host' && d.role !== 'guest')) return;
  const w = world;
  w.prompt = null; w.dialog = null; w.pause = false; w.big = false;
  ONLINE.queue = []; ONLINE.waiting = null; ONLINE.menu = false; ONLINE.result = null; ONLINE.snap = null;
  const opp = d.opp, name = onlineName(opp.name);
  const def2 = makeChar({ ...onlineLook(opp.look), name });
  const kit = opp.kit && typeof opp.kit === 'object' ? opp.kit : {};
  ONLINE.duel = { id: d.id, role: d.role, opp: { id: opp.id, name, lvl: opp.lvl | 0, kit }, tick: 0, heardAt: Date.now(), sentBits: -1, sinceSend: 0, inq: [], rec: null };
  mode = 'bot';
  startMatch(auraChar(), def2, { kind: 'online', def2, aura2: onlineAura(opp.aura), botLevel: 0, stage: STAGES[d.stage] || STAGES[0] });
  game.ctrl[1] = { type: 'remote', prev: {}, buf: [], last: {} };
  onlineRound();
  SFX.clash();
});
// Loadouts and unlocks per side (called after every newRound). Level bonuses don't count online.
function onlineRound() {
  const G = game;
  if (!G || G.kind !== 'online' || !ONLINE.duel) return;
  const [p1, p2] = G.players, kit = ONLINE.duel.opp.kit;
  p1.unl = save.unlocked.slice();
  p2.nSlots = nSlots(auraOf(G.opt.aura2 || 'none'));
  p2.loadout = (Array.isArray(kit.lo) ? kit.lo : []).map(t => (TECHS.includes(t) ? t : null)).concat([null, null]).slice(0, p2.nSlots);
  p2.unl = (Array.isArray(kit.unl) ? kit.unl : []).filter(t => TECHS.includes(t));
}
{ const orig = newRound; newRound = function () { orig(); onlineRound(); }; }

// ---- duels: the host records what happened between snapshots ------------------------------
class RecParts extends Array {
  push(...a) {
    const r = ONLINE.duel && ONLINE.duel.rec;
    if (r && !r.mute) for (const q of a) if (r.ev.length < 600) r.ev.push(['p', r2(q.x), r2(q.y), r2(q.vx), r2(q.vy), r2(q.life), q.c, r2(q.g), q.s, r2(q.fr), q.petal ? 1 : 0]);
    return super.push(...a);
  }
}
const r2 = v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
{ const orig = burst; burst = function (x, y, n, cols, spd, life, grav, size) {
  const r = ONLINE.duel && ONLINE.duel.rec;
  if (r && !r.mute) r.ev.push(['b', r2(x), r2(y), n, cols, spd, life, grav, size]);
  if (r) r.mute++; try { return orig.apply(this, arguments); } finally { if (r) r.mute--; }
}; }
{ const orig = bolt; bolt = function (x, y, cols, len) {
  const r = ONLINE.duel && ONLINE.duel.rec;
  if (r && !r.mute) r.ev.push(['o', r2(x), r2(y), cols, len]);
  if (r) r.mute++; try { return orig.apply(this, arguments); } finally { if (r) r.mute--; }
}; }
for (const k of Object.keys(SFX)) { const orig = SFX[k]; SFX[k] = function () { const r = ONLINE.duel && ONLINE.duel.rec; if (r && !r.mute && r.sfx.length < 40) r.sfx.push(k); return orig.apply(this, arguments); }; }

// Fight state -> JSON: players become {$p:i}, Sets {$s:[..]}, Infinity '$I', numbers 2 decimals.
const G_SKIP = new Set(['players', 'ctrl', 'opt', 'stage', 'parts', 'lesson', 'champ', 'slot', 'kind']);
const P_SKIP = new Set(['ch', 'stats', 'inHeld', 'mq', 'loadout', 'unl', 'idx']);
function enc(v, ps, depth) {
  if (typeof v === 'number') return v === Infinity ? '$I' : v === -Infinity ? '$-I' : Number.isFinite(v) ? (Number.isInteger(v) ? v : Math.round(v * 100) / 100) : 0;
  if (v === null || typeof v !== 'object') return typeof v === 'function' ? undefined : v;
  if (depth > 6) return null;
  const i = ps.indexOf(v);
  if (i >= 0) return { $p: i };
  if (v instanceof Set) return { $s: [...v].map(x => enc(x, ps, depth + 1)) };
  if (Array.isArray(v)) return v.map(x => enc(x, ps, depth + 1));
  if (typeof HTMLElement !== 'undefined' && v instanceof HTMLElement) return null;
  const o = {};
  for (const k in v) { const x = enc(v[k], ps, depth + 1); if (x !== undefined) o[k] = x; }
  return o;
}
function dec(v, ps) {
  if (v === '$I') return Infinity;
  if (v === '$-I') return -Infinity;
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(x => dec(x, ps));
  if (typeof v.$p === 'number') return ps[v.$p] || ps[0];
  if (Array.isArray(v.$s)) return new Set(v.$s.map(x => dec(x, ps)));
  const o = {};
  for (const k in v) if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') o[k] = dec(v[k], ps);
  return o;
}
function snapshot() {
  const G = game, ps = G.players, D = ONLINE.duel, g = {};
  for (const k in G) if (!G_SKIP.has(k)) { const x = enc(G[k], ps, 0); if (x !== undefined) g[k] = x; }
  const p = ps.map(pl => { const o = {}; for (const k in pl) if (!P_SKIP.has(k)) { const x = enc(pl[k], ps, 1); if (x !== undefined) o[k] = x; } return o; });
  const out = { id: D.id, g, p, ev: D.rec.ev, sfx: D.rec.sfx };
  D.rec.ev = []; D.rec.sfx = [];
  return out;
}

// ---- duels: each frame ----------------------------------------------------------------------
Net.on('duel:input', d => {
  const D = ONLINE.duel;
  if (!D || D.role !== 'host' || d.id !== D.id || D.inq.length > 120) return;
  D.heardAt = Date.now();
  D.inq.push({ held: heldOf(d.h | 0), mq: Array.isArray(d.mq) && d.mq.length === 3 ? d.mq : null });
});
Net.on('duel:snap', d => {
  const D = ONLINE.duel;
  if (!D || D.role !== 'guest' || d.id !== D.id || !game || game.kind !== 'online' || ONLINE.result) return;
  D.heardAt = Date.now();
  ONLINE.snap = d; // the newest state wins; its effects are played right away
  const G = game;
  if (Array.isArray(d.ev)) for (const e of d.ev.slice(0, 600)) {
    if (!Array.isArray(e)) continue;
    if (e[0] === 'b') burst(e[1], e[2], Math.min(60, e[3] | 0), Array.isArray(e[4]) ? e[4] : ['#fff'], e[5], e[6], e[7], e[8]);
    else if (e[0] === 'o') bolt(e[1], e[2], Array.isArray(e[3]) ? e[3] : ['#fff'], Math.min(20, e[4] | 0));
    else if (e[0] === 'p' && G.parts.length < 1600) G.parts.push({ x: e[1], y: e[2], vx: e[3], vy: e[4], life: e[5], c: e[6], g: e[7], s: e[8], fr: e[9], petal: !!e[10] });
  }
  if (Array.isArray(d.sfx)) for (const k of d.sfx.slice(0, 40)) if (typeof SFX[k] === 'function') SFX[k]();
});

function onlineMenuKeys() { // ESC: forfeit? (the fight doesn't pause online)
  const esc = tapped.has('Escape') || (padPr[0] && padPr[0].start);
  tapped.delete('Escape'); if (padPr[0]) padPr[0].start = false; if (padPr[1]) padPr[1].start = false;
  paused = false;
  if (esc) { ONLINE.menu = !ONLINE.menu; SFX.select(); }
  if (ONLINE.menu && tapped.has('Enter')) { ONLINE.menu = false; Net.send('duel:end', { id: ONLINE.duel.id, forfeit: true }); if (!Net.online) onlineResult(false, 'YOU FORFEITED'); }
}

const MQ_ACTS = ['gun', 'sword', 'domain', 'tele', 'barrier'];
function remoteClick(p, mq) { // a mouse-aimed technique from the guest
  if (!mq || typeof mq[0] !== 'string' || !(MQ_ACTS.includes(mq[0]) || TECHS.includes(mq[0]))) return;
  p.mq = { act: mq[0], x: clamp(+mq[1] || 0, 0, W), y: clamp(+mq[2] || 0, 0, H), t: mq[0] === 'gun' ? 2 : 10 };
}
function hostTick() {
  const G = game, D = ONLINE.duel, c = G.ctrl[1];
  onlineMenuKeys();
  // The guest's controls: one message per frame, catching up if some arrived together.
  let e = D.inq.shift();
  while (e && D.inq.length > 3) { remoteClick(G.players[1], e.mq); e = D.inq.shift(); }
  if (e) { c.buf = [e.held]; remoteClick(G.players[1], e.mq); }
  if (!(G.parts instanceof RecParts)) G.parts = RecParts.from(G.parts);
  if (!D.rec) D.rec = { ev: [], sfx: [], mute: 0 };
  D.rec.mute = 0;
  const god = DEV.god, inf = DEV.infce;
  DEV.god = false; DEV.infce = false; // no cheats online
  try { ORIG_FIGHT(); } finally { DEV.god = god; DEV.infce = inf; }
  D.rec.mute = 1; // drawing (and anything outside the fight step) isn't sent
  if (++D.tick % 2 === 0 || scene === 'matchover') Net.send('duel:snap', snapshot());
  if (scene === 'matchover') { // someone won 2 rounds
    const winner = G.champ === G.players[0] ? 'host' : 'guest';
    scene = 'fight';
    Net.send('duel:end', { id: D.id, winner });
    ONLINE.result = { won: winner === 'host', text: '...', t: 400, wait: true };
  }
  if (Date.now() - D.heardAt > 10000) Net.send('duel:end', { id: D.id, abort: true });
}

function guestTick() {
  const G = game, D = ONLINE.duel;
  onlineMenuKeys();
  // My controls -> the host. Every change at once, otherwise a heartbeat.
  fightMouse();
  const me = G.players[0], mq = me.mq; me.mq = null;
  const bits = bitsOf(humanHeld(G.ctrl[0]));
  if (bits !== D.sentBits || mq || ++D.sinceSend >= 10) {
    Net.send('duel:input', { id: D.id, h: bits, mq: mq ? [mq.act, Math.round(mq.x), Math.round(mq.y)] : undefined });
    D.sentBits = bits; D.sinceSend = 0;
  }
  // The newest fight state from the host (it has host = 0, guest = 1: mirrored here).
  const s = ONLINE.snap;
  if (s) {
    ONLINE.snap = null;
    const ps = [G.players[1], G.players[0]];
    if (s.g && typeof s.g === 'object') { const g = dec(s.g, ps); for (const k in g) if (!G_SKIP.has(k)) G[k] = g[k]; }
    if (Array.isArray(s.p)) s.p.slice(0, 2).forEach((sp, i) => { const o = dec(sp, ps); for (const k in o) if (!P_SKIP.has(k)) ps[i][k] = o[k]; });
  } else {
    // Between snapshots: keep things moving for one frame.
    for (const p of G.players) if (!p.dead) { p.x = clamp(p.x + p.vx, 2, W - 12); p.y = Math.min(GROUND - p.h, p.y + p.vy); p.anim++; }
    for (const q of G.projs) { q.x += q.vx || 0; q.y += q.vy || 0; }
    G.frame++;
  }
  // Purely visual upkeep, like the host's own.
  for (const q of G.parts) { q.x += q.vx; q.y += q.vy; q.vy += q.g; q.vx *= q.fr; q.life--; if (q.petal) { q.x += Math.sin((G.frame + q.y) * 0.05) * 0.3; if (q.y > GROUND) q.life = 0; } }
  if (G.parts.length) G.parts = G.parts.filter(q => q.life > 0);
  if (Date.now() - D.heardAt > 10000) Net.send('duel:end', { id: D.id, abort: true });
}

let ORIG_FIGHT = null;
{ const orig = updateFight; ORIG_FIGHT = orig; updateFight = function () {
  const G = game;
  if (!G || G.kind !== 'online' || !ONLINE.duel) return orig();
  if (ONLINE.result) return resultTick();
  if (ONLINE.duel.role === 'host') hostTick(); else guestTick();
}; }

// ---- duels: the end -------------------------------------------------------------------------
Net.on('duel:end', d => {
  const D = ONLINE.duel;
  if (!D || (ONLINE.result && !ONLINE.result.wait)) return;
  const won = d.winner ? d.winner === d.you : null;
  const why = { ko: won ? 'VICTORY' : 'DEFEAT', forfeit: won ? 'YOUR OPPONENT FORFEITED' : 'YOU FORFEITED', left: won ? 'YOUR OPPONENT LEFT' : 'YOU LEFT', timeout: 'NO RESPONSE - NO RESULT' }[d.reason] || '';
  if (won && d.reason === 'ko') { save.st.duels = (save.st.duels || 0) + 1; save.st.online = (save.st.online || 0) + 1; checkAuras(); }
  onlineResult(won, why, d.reason === 'ko');
});
function onlineResult(won, why, reward) {
  const D = ONLINE.duel;
  ONLINE.result = { won, text: why, t: 200, reward: !!reward, done: false };
  ONLINE.menu = false;
  if (D) D.rec = null;
  if (won === true) SFX.level(); else if (won === false) SFX.ko();
}
function resultTick() {
  const r = ONLINE.result;
  if (r.wait) { // the host waits for the server to confirm the result
    if (--r.t <= 0) onlineResult(r.won, r.won ? 'VICTORY' : 'DEFEAT', false);
    return;
  }
  if (--r.t > 0 && !(r.t < 150 && (tapped.has('Enter') || tapped.has('KeyF') || mouse.clicks.length))) return;
  const D = ONLINE.duel;
  ONLINE.duel = null; ONLINE.result = null; ONLINE.snap = null;
  if (r.reward && r.won) { gainYen(150 + (D ? D.opp.lvl : 1) * 30); gainXP(40); showToast('ONLINE WIN VS ' + (D ? D.opp.name : ''), '#60ff80'); }
  else if (r.reward) { gainXP(10); }
  saveGame();
  game = null;
  backToWorld();
  world.inv = 90;
}
{ const orig = drawFight; drawFight = function () {
  orig();
  const G = game;
  if (!G || G.kind !== 'online' || !ONLINE.duel) return;
  const D = ONLINE.duel, r = ONLINE.result;
  text('ONLINE DUEL', 240, 32, '#60ff80', 1, 'center');
  if (ONLINE.menu && !r) {
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(90, 96, 300, 56);
    text('FORFEIT THIS DUEL?', 240, 104, '#fff', 2, 'center');
    text('ENTER: FORFEIT      ESC: KEEP FIGHTING', 240, 128, '#ffe066', 1, 'center');
    text('(THE FIGHT DOES NOT PAUSE ONLINE)', 240, 140, '#888', 1, 'center');
  }
  if (Date.now() - D.heardAt > 2500 && !r) text('WAITING FOR ' + D.opp.name + '...', 240, 150, '#ff9090', 1, 'center');
  if (r && !r.wait) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
    const t = r.won === true ? 'YOU WIN!' : r.won === false ? 'YOU LOSE' : 'DUEL OVER';
    text(t, 240, 80, r.won === true ? '#60ff80' : r.won === false ? '#ff5050' : '#fff', 5, 'center');
    text(r.text, 240, 118, '#ddd', 1, 'center');
    text('VS ' + D.opp.name, 240, 132, '#aaa', 1, 'center');
    if (r.t < 150) text('F / CLICK: BACK TO THE WORLD', 240, 170, '#ffe066', 1, 'center');
  }
}; }

// ---- leaving the world / leaving a duel -----------------------------------------------------
{ const orig = update; update = function () {
  orig();
  if (!Net.online) return;
  const inDuel = ONLINE.duel && game && game.kind === 'online';
  if (ONLINE.duel && !inDuel && !ONLINE.result) { // the duel was left some other way (dev menu...)
    Net.send('duel:end', { id: ONLINE.duel.id, forfeit: true });
    ONLINE.duel = null;
  }
  if (scene !== 'world' && !inDuel && !ONLINE.hidden) { ONLINE.hidden = true; Net.send('hide', {}); }
  if (scene === 'world') onlineAskNext();
}; }

// ---- dev menu: kick players (staff) ---------------------------------------------------------
const KP = { x: 180, y: 4, w: 170, h: 10 };
function kickList() {
  const list = remotes().map(p => ({ id: p.id, name: p.name, lvl: p.lvl }));
  if (ONLINE.duel && !list.some(p => p.id === ONLINE.duel.opp.id)) list.unshift({ id: ONLINE.duel.opp.id, name: ONLINE.duel.opp.name, lvl: ONLINE.duel.opp.lvl });
  return list.slice(0, 20);
}
DEVB.push(['KICK PLAYERS (ONLINE, STAFF)', () => { ONLINE.kickOpen = !ONLINE.kickOpen; ONLINE.kickArm = null; }]);
{ const orig = devInput; devInput = function () {
  orig();
  if (!DEV.unlocked || !DEV.panel || !ONLINE.kickOpen) return;
  const list = kickList();
  mouse.clicks = mouse.clicks.filter(c => {
    const i = Math.floor((c.y - KP.y - 24) / KP.h);
    if (c.x < KP.x || c.x > KP.x + KP.w || c.y < KP.y) return true;
    if (i < 0 || i >= list.length) return false;
    const p = list[i];
    if (!Net.admin) { showToast('STAFF ONLY: SIGN IN AT /STAFF, THEN RELOAD', '#ff60ff'); return false; }
    if (ONLINE.kickArm !== p.id) { ONLINE.kickArm = p.id; SFX.select(); return false; }
    Net.send('kick', { to: p.id }); ONLINE.kickArm = null; SFX.ok();
    return false;
  });
}; }
{ const orig = drawDev; drawDev = function () {
  orig();
  if (!DEV.on || !DEV.panel || !ONLINE.kickOpen) return;
  const list = kickList(), hgt = 28 + Math.max(1, list.length) * KP.h;
  ctx.fillStyle = 'rgba(20,0,30,0.92)'; ctx.fillRect(KP.x, KP.y, KP.w, hgt); ctx.fillStyle = '#ff60ff'; ctx.fillRect(KP.x, KP.y, KP.w, 1);
  text('KICK PLAYERS', KP.x + 4, KP.y + 3, '#ff60ff', 1);
  text(!Net.online ? 'OFFLINE' : Net.admin ? 'STAFF: CLICK TWICE TO KICK' : 'STAFF ONLY - SIGN IN AT /STAFF', KP.x + 4, KP.y + 13, Net.admin ? '#60ff80' : '#ff9090', 1);
  if (!list.length) text(Net.online ? 'NOBODY ELSE IS ONLINE' : '-', KP.x + 4, KP.y + 26, '#888', 1);
  list.forEach((p, i) => {
    const y = KP.y + 24 + i * KP.h, hov = mouse.x >= KP.x && mouse.x <= KP.x + KP.w && mouse.y >= y && mouse.y < y + KP.h, armed = ONLINE.kickArm === p.id;
    if (hov || armed) { ctx.fillStyle = armed ? 'rgba(255,60,60,0.35)' : 'rgba(255,96,255,0.25)'; ctx.fillRect(KP.x, y, KP.w, KP.h); }
    text((armed ? 'SURE? KICK ' : 'KICK  ') + p.name + ' LV' + p.lvl, KP.x + 4, y + 2, armed ? '#ff6060' : '#ddd', 1);
  });
}; }
