'use strict';
// Counterfeit Tycoon 2 — walk-in interiors for every place, a full casino floor with slots,
// roulette and blackjack, and short-lived buffs from the new places. Loaded after secret.js.
//
// A room is built as a small "map" with the same shape as the city map, and swapped in as MAP
// while you're inside, so walking, clicking, the camera and drawing all just work.

const FURN = ['counter', 'register', 'shelf', 'fridge', 'plant', 'table', 'chair', 'sofa', 'bookshelf', 'desk', 'filing', 'barberchair',
  'mirror', 'oven', 'arcade', 'stool', 'treadmill', 'weights', 'washer', 'copier', 'crate', 'painting', 'vault', 'rope', 'pillar',
  'showcar', 'slot0', 'slot1', 'blackjack', 'roulette'];
CITY_ASSETS.push(...FURN.map(k => `map/d_i_${k}`),
  ...['wood', 'tile', 'checker', 'concrete', 'dark', 'carpet', 'casino'].map(f => `map/if_${f}`),
  ...['plain', 'brick', 'paper', 'dark', 'casino'].map(f => `map/iw_${f}`), 'map/mat');
const FURN_SIZE = { showcar: [2, 1], blackjack: [3, 2], roulette: [3, 2], wardrobe_r: [1, 2], wardrobe_l: [1, 2] };

// ------------------------------------------------------------------ buffs (short timed boosts)
const buffOn = id => !!(S && S.buffs && S.buffs[id] > S.time);
function addBuff(id, secs) { S.buffs = S.buffs || {}; S.buffs[id] = Math.max(S.buffs[id] || 0, S.time) + secs; }
const luckBonus = () => (has('vip') ? 0.08 : 0) + (has('lucky') ? 0.08 : 0) + (buffOn('lucky') ? 0.15 : 0);

// ------------------------------------------------------------------ room building
function makeRoom(loc, w, h, floor, wall) {
  const grid = [];
  for (let y = 0; y < h; y++) {
    grid.push([]);
    for (let x = 0; x < w; x++) grid[y].push(y === 0 || x === 0 || x === w - 1 || y === h - 1 ? `iw_${wall}` : `if_${floor}`);
  }
  const cx = Math.floor(w / 2);
  grid[h - 1][cx] = 'mat';
  const room = {
    city: S.city, w, h, grid, deco: new Map(), blocked: new Set(), blocks: [], cache: null, path: [], cops: [], cash: [], hitCd: 0, cashT: 1e9,
    open: null, hoverLoc: null, cam: { x: 0, y: 0 }, mini: null, juncs: new Map(), inters: new Set(), peds: [], strays: [], cars: [],
    birds: [], flocks: [], flockT: 1e9, birdSpots: [], water: [], t: 0, stranger: null,
    npcs: [], props: [], interact: new Map(), interior: { loc, title: LOC[loc].name },
    p: { x: cx, y: h - 2, tx: cx, ty: h - 2, dir: 'up', walkT: 0 },
  };
  const K = (x, y) => y * w + x;
  const api = {
    room, w, h, cx,
    free: (x, y) => x > 0 && y > 0 && x < w - 1 && y < h - 1 && !room.blocked.has(K(x, y)) && !(x === cx && y >= h - 3),
    put(x, y, k) {
      const [fw, fh] = FURN_SIZE[k] || [1, 1];
      for (let i = 0; i < fw; i++) for (let j = 0; j < fh; j++) room.blocked.add(K(x + i, y + j));
      room.deco.set(K(x, y), { k: `i_${k}`, x, y, sz: fh });
    },
    wall(x, k) { room.deco.set(K(x, 0), { k: `i_${k}`, x, y: 0, sz: 0.5 }); },  // hung on the back wall
    prop(x, y, k, frames) { room.blocked.add(K(x, y)); room.props.push({ x, y, k, frames }); },
    npc(x, y, look, dir = 'down') { room.blocked.add(K(x, y)); room.npcs.push({ x, y, look, dir }); },
    act(x, y, fn, fw = 1, fh = 1) { for (let i = 0; i < fw; i++) for (let j = 0; j < fh; j++) room.interact.set(K(x + i, y + j), fn); },
    // the shop counter with the keeper behind it; talking across it opens the place's menu
    counter(x0, x1, y, keeperLook, fn = () => openLoc(loc)) {
      for (let x = x0; x <= x1; x++) { this.put(x, y, x === Math.floor((x0 + x1) / 2) ? 'register' : 'counter'); this.act(x, y, fn); }
      this.npc(Math.floor((x0 + x1) / 2), y - 1, keeperLook);
    },
    row(k, y, x0, x1, step = 1) { for (let x = x0; x <= x1; x += step) if (this.free(x, y)) this.put(x, y, k); },
    corners(k) { for (const [x, y] of [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]]) if (this.free(x, y)) this.put(x, y, k); },
    walls(k, xs) { for (const x of xs) this.wall(x, k); },
  };
  return api;
}

// every place gets its own room; [floor, wall, keeper look, layout]
const ROOMS = {
  store: ['tile', 'plain', 1, r => { r.counter(4, 9, 3, 1); r.row('shelf', 6, 2, 5); r.row('shelf', 6, 8, 11); r.row('fridge', 1, 1, 3); r.corners('plant'); }],
  gas: ['tile', 'plain', 4, r => { r.counter(3, 7, 3, 4); r.row('fridge', 1, 9, 12); r.row('shelf', 6, 3, 5); r.row('shelf', 6, 8, 10); r.put(12, 6, 'plant'); }],
  alley: ['concrete', 'brick', 6, r => { r.counter(5, 8, 3, 6); r.row('crate', 1, 1, 3); r.row('crate', 6, 1, 2); r.put(10, 6, 'table'); r.put(10, 5, 'chair'); r.put(11, 6, 'chair'); r.put(12, 1, 'crate'); r.walls('painting', [11]); }],
  bank: ['tile', 'plain', 1, r => { r.counter(3, 10, 3, 1); r.wall(12, 'vault'); r.walls('painting', [2]); r.put(2, 6, 'desk'); r.put(11, 6, 'desk'); r.row('rope', 5, 5, 8); r.corners('plant'); }],
  police: ['tile', 'plain', 4, r => { r.counter(4, 9, 3, 4); r.row('filing', 1, 1, 3); r.row('filing', 1, 10, 12); r.put(2, 6, 'desk'); r.put(11, 6, 'desk'); r.put(2, 7, 'chair'); r.put(11, 7, 'chair'); }],
  pawn: ['wood', 'brick', 2, r => { r.counter(4, 9, 3, 2); r.row('shelf', 1, 1, 3); r.row('shelf', 1, 10, 12); r.row('shelf', 6, 2, 4); r.row('shelf', 6, 9, 11); r.walls('painting', [5, 8]); }],
  print: ['tile', 'plain', 5, r => { r.counter(4, 8, 3, 5); r.row('copier', 6, 2, 5); r.row('copier', 6, 9, 11); r.put(11, 2, 'desk'); r.corners('plant'); }],
  diner: ['checker', 'paper', 5, r => { r.counter(3, 10, 3, 5); r.row('stool', 4, 4, 9, 2); r.put(r.w - 2, 1, 'oven');
    for (const x of [2, 11]) for (const y of [5, 7]) { r.put(x, y, 'table'); } }],
  laundro: ['tile', 'plain', 7, r => { r.counter(9, 12, 3, 7); r.row('washer', 1, 1, 7); r.row('washer', 5, 2, 6); r.row('chair', 7, 2, 5); }],
  bus: ['tile', 'plain', 1, r => { r.counter(4, 9, 3, 1); r.row('chair', 5, 2, 5); r.row('chair', 5, 8, 11); r.row('chair', 7, 2, 5); r.row('chair', 7, 8, 11); r.walls('painting', [2, 11]); }],
  mill: ['concrete', 'brick', 6, r => { r.counter(4, 8, 3, 6); r.row('crate', 1, 1, 12); r.row('crate', 6, 2, 4); r.row('crate', 6, 9, 11); }],
  hardware: ['concrete', 'plain', 3, r => { r.counter(4, 8, 3, 3); r.row('shelf', 1, 10, 12); r.row('shelf', 6, 2, 5); r.row('shelf', 6, 8, 11); r.row('crate', 1, 1, 2); }],
  tattoo: ['dark', 'dark', 6, r => { r.counter(8, 11, 3, 6); r.put(2, 3, 'barberchair'); r.put(2, 6, 'barberchair'); r.walls('mirror', [2]); r.walls('painting', [5, 6]); r.put(5, 7, 'sofa'); r.put(6, 7, 'sofa'); }],
  junkyard: ['concrete', 'brick', 3, r => { r.counter(5, 8, 3, 3); r.row('crate', 1, 1, 4); r.put(2, 6, 'showcar'); r.put(9, 6, 'showcar'); r.row('crate', 1, 10, 12); }],
  chopshop: ['concrete', 'plain', 6, r => { r.counter(9, 12, 3, 6); r.put(2, 3, 'showcar'); r.put(2, 6, 'showcar'); r.put(6, 6, 'showcar'); r.row('crate', 1, 1, 3); }],
  motel: ['carpet', 'paper', 7, r => { r.counter(4, 9, 3, 7); r.put(2, 6, 'sofa'); r.put(3, 6, 'sofa'); r.put(11, 6, 'plant'); r.walls('painting', [3, 10]); r.put(10, 6, 'table'); }],
  docks: ['concrete', 'brick', 4, r => { r.counter(4, 8, 3, 4); r.row('crate', 1, 1, 12); r.row('crate', 6, 2, 3); r.row('crate', 6, 10, 11); r.put(6, 6, 'desk'); }],
  lawfirm: ['wood', 'paper', 1, r => { r.counter(4, 9, 3, 1); r.row('bookshelf', 1, 1, 3); r.row('bookshelf', 1, 10, 12); r.put(2, 6, 'desk'); r.put(11, 6, 'desk'); r.corners('plant'); }],
  nightclub: ['dark', 'dark', 2, r => { r.counter(2, 6, 3, 2); r.row('stool', 4, 2, 6, 2); r.put(10, 5, 'table'); r.put(10, 7, 'table'); r.row('sofa', 1, 9, 12); }],
  refinery: ['concrete', 'plain', 3, r => { r.counter(4, 8, 3, 3); r.row('filing', 1, 1, 3); r.put(10, 6, 'desk'); r.row('crate', 6, 2, 4); }],
  airstrip: ['concrete', 'plain', 1, r => { r.counter(4, 8, 3, 1); r.put(2, 6, 'showcar'); r.row('crate', 1, 10, 12); r.put(11, 6, 'desk'); }],
  country: ['wood', 'paper', 1, r => { r.counter(4, 9, 3, 1); r.row('bookshelf', 1, 1, 2); r.put(2, 6, 'sofa'); r.put(3, 6, 'sofa'); r.put(10, 6, 'table'); r.put(11, 6, 'chair'); r.walls('painting', [11, 12]); r.corners('plant'); }],
  barber: ['checker', 'paper', 3, r => { r.counter(9, 12, 3, 3); for (const y of [2, 4, 6]) { r.put(2, y, 'barberchair'); } r.walls('mirror', [2, 3]); r.put(6, 7, 'sofa'); r.put(7, 7, 'sofa'); }],
  pizza: ['checker', 'brick', 5, r => { r.counter(4, 9, 3, 5); r.wall(2, 'oven'); r.wall(11, 'oven'); for (const [x, y] of [[2, 6], [5, 7], [8, 6], [11, 7]]) { r.put(x, y, 'table'); r.put(x, y - 1, 'chair'); } }],
  arcade: ['dark', 'dark', 2, r => { r.counter(9, 12, 3, 2); r.row('arcade', 1, 1, 7); r.row('arcade', 5, 2, 6); r.row('arcade', 7, 9, 12); }],
  bar: ['wood', 'brick', 6, r => { r.counter(2, 8, 3, 6); r.row('stool', 4, 2, 8, 2); r.put(11, 5, 'table'); r.put(11, 7, 'table'); r.put(12, 5, 'chair'); r.walls('painting', [11]); }],
  gym: ['concrete', 'plain', 4, r => { r.counter(9, 12, 3, 4); r.row('treadmill', 1, 1, 6); r.row('weights', 5, 2, 6); r.row('weights', 7, 9, 12); r.walls('mirror', [9, 10]); }],
  hotel: ['carpet', 'paper', 7, r => { r.counter(4, 9, 3, 7); r.put(2, 6, 'sofa'); r.put(3, 6, 'sofa'); r.put(10, 6, 'sofa'); r.put(11, 6, 'sofa'); r.corners('plant'); r.walls('painting', [3, 10]); }],
  library: ['wood', 'paper', 1, r => { r.counter(5, 8, 3, 1); r.row('bookshelf', 1, 1, 3); r.row('bookshelf', 1, 10, 12); r.row('bookshelf', 6, 2, 4); r.row('bookshelf', 6, 9, 11); r.put(6, 6, 'table'); }],
  techstore: ['tile', 'plain', 5, r => { r.counter(4, 9, 3, 5); r.row('table', 6, 2, 4); r.row('table', 6, 9, 11); r.row('shelf', 1, 1, 2); r.row('shelf', 1, 11, 12); }],
  gallery: ['wood', 'plain', 1, r => { r.counter(9, 11, 3, 1); r.walls('painting', [2, 4, 6, 8]); r.put(2, 4, 'pillar'); r.put(6, 5, 'sofa'); r.put(7, 5, 'sofa'); r.put(2, 7, 'plant'); r.walls('painting', [11]); }],
  cardealer: ['tile', 'plain', 1, r => { r.counter(9, 12, 3, 1); r.put(2, 2, 'showcar'); r.put(2, 5, 'showcar'); r.put(6, 7, 'showcar'); r.corners('plant'); }],
};

// the casino is its own thing: a real gaming floor
function buildCasino() {
  const r = makeRoom('casino', 22, 14, 'casino', 'casino');
  const { room } = r;
  room.interior.title = 'Casino Floor';
  // cashier cage (deals, VIP) and the bar (drinks and gossip)
  r.counter(16, 20, 3, 1);
  r.counter(1, 5, 3, 6, () => openGame('bar'));
  r.walls('painting', [9, 12]);
  // slot machines along the left, lights chasing
  for (const [x, y] of [[1, 6], [2, 6], [3, 6], [4, 6], [1, 9], [2, 9], [3, 9], [4, 9]]) {
    r.prop(x, y, 'slot', 2); r.act(x, y, () => openGame('slots'));
  }
  // two blackjack tables with dealers, one roulette wheel
  for (const [x, y] of [[8, 6], [8, 10]]) {
    r.put(x, y, 'blackjack'); r.act(x, y, () => openGame('blackjack'), 3, 2); r.npc(x + 1, y - 1, 4);
  }
  r.put(14, 7, 'roulette'); r.act(14, 7, () => openGame('roulette'), 3, 2); r.npc(15, 6, 1);
  // gamblers standing around, pillars, ropes at the entrance, plants
  r.npc(10, 8, 3, 'up'); r.npc(16, 9, 5, 'up'); r.npc(2, 7, 7, 'up'); r.npc(3, 10, 0, 'up');
  for (const [x, y] of [[7, 3], [13, 3], [7, 12], [13, 12]]) r.put(x, y, 'pillar');
  r.row('rope', 11, 9, 10); r.row('rope', 11, 12, 12);
  for (const [x, y] of [[20, 12], [1, 12], [20, 6]]) r.put(x, y, 'plant');
  return room;
}
function buildInterior(loc) {
  if (loc === 'casino') return buildCasino();
  const [floor, wall, look, layout] = ROOMS[loc] || ['tile', 'plain', 1, r => r.counter(4, 9, 3, 1)];
  const r = makeRoom(loc, 14, 10, floor, wall);
  layout(r);
  return r.room;
}

// ------------------------------------------------------------------ going in and out
function enterInterior(loc) {
  const outside = MAP;
  const room = buildInterior(loc);
  room.outside = outside;
  MAP = room;
  keysDown.clear();
  S.stats.visited[loc] = true;
  jobsOnVisit(loc);  // deliveries and couriers count as soon as you walk in
}
function exitInterior() {
  const room = MAP, out = room.outside;
  if (room.backTo) {  // the arena's exit leads back to The Outline's lobby
    closeLoc(); MAP = room.backTo.map;
    MAP.p.x = MAP.p.tx = room.backTo.x; MAP.p.y = MAP.p.ty = room.backTo.y; MAP.p.dir = 'left'; MAP.path = []; keysDown.clear();
    return;
  }
  if (!out) return;
  closeLoc();
  MAP = out;
  const b = out.blocks.find(q => q.loc === room.interior.loc);
  if (b) { out.p.x = out.p.tx = b.entry[0]; out.p.y = out.p.ty = b.entry[1]; }
  out.p.dir = 'down'; out.path = [];
  keysDown.clear();
}
// clicking something you can use: walk up to it, then use it
mcv.addEventListener('mousedown', e => {
  if (e.button !== 0 || !MAP || !MAP.interior || MAP.open) return;
  const t = mapTileFromEvent(e), k = t.y * MAP.w + t.x;
  if (!MAP.interact.has(k)) return;
  let best = null;
  for (let y = t.y - 2; y <= t.y + 3; y++) for (let x = t.x - 3; x <= t.x + 3; x++) {
    if (!walkable(x, y)) continue;
    const touches = Object.values(DIRS).some(([dx, dy]) => MAP.interact.get((y + dy) * MAP.w + x + dx) === MAP.interact.get(k));
    if (!touches) continue;
    const p = (x === MAP.p.tx && y === MAP.p.ty) ? [] : bfs(MAP.p.tx, MAP.p.ty, x, y);
    if ((p.length || (x === MAP.p.tx && y === MAP.p.ty)) && (!best || p.length < best.path.length)) best = { path: p, x, y };
  }
  if (best) { MAP.path = best.path; MAP.pendingAct = MAP.interact.get(k); MAP.pendingAt = [best.x, best.y]; }
});
function interiorTick() {
  const m = MAP;
  if (!m || !m.interior || !m.pendingAct || m.open) return;
  if (!m.path.length && m.p.x === m.p.tx && m.p.y === m.p.ty) {
    const fn = m.pendingAct; m.pendingAct = null;
    if (m.p.tx === m.pendingAt[0] && m.p.ty === m.pendingAt[1]) fn();
  }
}
// animated props (slot machines), people inside, and the room name
function drawInteriorLife(g, items, f) {
  const m = MAP;
  if (!m.interior) return;
  for (const pr of m.props) items.push({ y: pr.y, draw: () => g.drawImage(IMG[`map/d_i_${pr.k}${Math.floor(mapAnim * 4 + pr.x) % pr.frames}`], pr.x * MT, pr.y * MT) });
  for (const n of m.npcs) items.push({ y: n.y, draw: () => g.drawImage(IMG[`map/ped_${n.look}_${n.dir}_${Math.floor(mapAnim * 1.2 + n.x) % 4 === 0 ? 1 : 0}`], n.x * MT, n.y * MT - 4, 32, 32) });
}
function drawRoomTitle(g) {
  const m = MAP;
  if (!m.interior) return;
  g.font = '20px VT323, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const txt = m.interior.title, w = g.measureText(txt).width + 16;
  g.fillStyle = '#000c'; g.fillRect(mcv.width / 2 - w / 2, 4, w, 22);
  g.fillStyle = '#ffe9a3'; g.fillText(txt, mcv.width / 2, 16);
}

// ------------------------------------------------------------------ casino games
let GAME = null;
const betSizes = () => [100, 1000, 10000, 100000, 1000000].filter((v, i) => i <= cityIdx() + 1);
function openGame(kind) {
  MAP.open = 'casino'; MAP.game = kind;
  keysDown.clear();
  GAME = { kind, bet: betSizes()[0], msg: '', ...(GAME && GAME.kind === kind ? { last: GAME.last } : {}) };
  if (kind === 'slots') GAME.reels = ['7', '★', '🍒'];
  if (kind === 'roulette') GAME.num = null;
  $('locPanel').hidden = false;
  renderGame();
}
const SLOT_SYMS = [['7', 1, 25], ['💎', 2, 15], ['🔔', 3, 8], ['★', 4, 6], ['🍋', 5, 4], ['🍒', 6, 3]];
function slotSym() { let r = Math.random() * 21; for (const [s, w] of SLOT_SYMS) { if ((r -= w) < 0) return s; } return '🍒'; }
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const cardVal = c => c === 'A' ? 11 : ['K', 'Q', 'J'].includes(c) ? 10 : +c;
const drawCard = () => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][Math.floor(Math.random() * 13)];
function handTotal(h) { let t = h.reduce((s, c) => s + cardVal(c), 0), aces = h.filter(c => c === 'A').length; while (t > 21 && aces--) t -= 10; return t; }
function payout(win, amount, label) {
  if (win > 0) { S.cash += win; S.stats.betsWon++; GAME.msg = `${label} You win ${fmt(win)}!`; GAME.good = true; }
  else if (win === 0) { S.cash += amount; GAME.msg = `${label} Push, bet returned.`; GAME.good = null; }
  else { S.stats.betsLost++; GAME.msg = `${label} You lose ${fmt(amount)}.`; GAME.good = false; }
  S.stats.gambles++;
  renderTop();
}
function gameAct(a, v) {
  const G = GAME;
  if (!G || G.busy) return;
  if (a === 'bet') { G.bet = +v; return renderGame(); }
  if (a === 'drink') {  // at the bar
    const cost = niceRound(40 * (1 + cityIdx()));
    if (S.cash < cost) return;
    S.cash -= cost; addBuff('lucky', 90);
    G.msg = 'The bartender slides you something strong. You feel lucky (90s).'; G.good = true; renderTop(); return renderGame();
  }
  if (S.cash < G.bet) { G.msg = 'Not enough cash for that bet.'; G.good = false; return renderGame(); }
  if (G.kind === 'slots' && a === 'spin') {
    S.cash -= G.bet; G.busy = true; G.msg = ''; renderTop();
    let n = 0;
    const final = [slotSym(), slotSym(), slotSym()];
    if (final[0] !== final[1] && Math.random() < luckBonus()) final[1] = final[0];  // luck nudges a reel
    const t = setInterval(() => {
      n++;
      G.reels = G.reels.map((s, i) => n > 8 + i * 4 ? final[i] : slotSym());
      renderGame();
      if (n > 16) {
        clearInterval(t); G.busy = false;
        const [a1, b1, c1] = final, sym = SLOT_SYMS.find(s => s[0] === a1);
        let win = -1;
        if (a1 === b1 && b1 === c1) win = G.bet * sym[2];
        else if (a1 === b1 || b1 === c1 || a1 === c1) win = Math.round(G.bet * 1.5);
        payout(win, G.bet, a1 === b1 && b1 === c1 ? `JACKPOT ${a1}${a1}${a1}!` : win > 0 ? 'A pair!' : 'No luck.');
        renderGame();
      }
    }, 80);
  }
  if (G.kind === 'roulette' && a === 'play') {
    S.cash -= G.bet; G.busy = true; G.msg = ''; G.pick = v; renderTop();
    const wins = n => v === 'red' ? RED.has(n) : v === 'black' ? n > 0 && !RED.has(n) : v === 'green' ? n === 0 : v === 'odd' ? n % 2 === 1 : n > 0 && n % 2 === 0;
    let final = Math.floor(Math.random() * 37);
    if (!wins(final) && Math.random() < luckBonus()) final = Math.floor(Math.random() * 37);
    let n = 0;
    const t = setInterval(() => {
      n++; G.num = n > 18 ? final : Math.floor(Math.random() * 37); renderGame();
      if (n > 18) {
        clearInterval(t); G.busy = false;
        G.last = [final, ...(G.last || [])].slice(0, 8);
        const col = final === 0 ? 'green' : RED.has(final) ? 'red' : 'black';
        payout(wins(final) ? G.bet * (v === 'green' ? 35 : 2) : -1, G.bet, `${final} ${col}.`);
        renderGame();
      }
    }, 70);
  }
  if (G.kind === 'blackjack') {
    if (a === 'deal') {
      S.cash -= G.bet; renderTop();
      G.player = [drawCard(), drawCard()]; G.dealer = [drawCard(), drawCard()]; G.over = false; G.msg = '';
      if (handTotal(G.player) === 21) return finishBJ(true);
    } else if (a === 'hit' && G.player && !G.over) {
      G.player.push(drawCard());
      if (handTotal(G.player) > 21) return finishBJ();
    } else if (a === 'stand' && G.player && !G.over) return finishBJ();
    renderGame();
  }
}
function finishBJ(natural) {
  const G = GAME;
  G.over = true;
  const pt = handTotal(G.player);
  if (pt <= 21 && !natural) while (handTotal(G.dealer) < 17) G.dealer.push(drawCard());
  const dt = handTotal(G.dealer);
  let res;
  if (pt > 21) res = -1;
  else if (natural && dt !== 21) res = Math.round(G.bet * 2.5);
  else if (dt > 21 || pt > dt) res = G.bet * 2;
  else if (pt === dt) res = 0;
  else res = -1;
  if (res < 0 && pt <= 21 && Math.random() < luckBonus()) { res = 0; }  // luck: the dealer fumbles
  payout(res, G.bet, natural ? 'Blackjack!' : pt > 21 ? `Bust with ${pt}.` : `${pt} vs dealer ${dt}.`);
  renderGame();
}
function renderGame() {
  const G = GAME;
  if (!G) return;
  const betRow = `<div class="row">` + betSizes().map(v => `<button class="btn small ${G.bet === v ? 'gold' : ''}" data-game="bet:${v}">${fmtK(v)}</button>`).join('') + `</div>`;
  const msg = G.msg ? `<div class="gmsg ${G.good === true ? 'good' : G.good === false ? 'bad' : ''}">${G.msg}</div>` : '';
  const luck = luckBonus() ? `<div class="ld">Luck is on your side (+${Math.round(luckBonus() * 100)}%).</div>` : '';
  let h = `<div class="lh"><img src="assets/map/bld_casino.png" alt=""><div><div class="ln">${{ slots: 'Slot Machine', roulette: 'Roulette', blackjack: 'Blackjack', bar: 'Casino Bar' }[G.kind]}</div><div class="ld">${CITY[S.city].name} Casino</div></div></div>`;
  if (G.kind === 'slots') {
    h += `<div class="reels">${G.reels.map(s => `<span>${s}</span>`).join('')}</div>` + msg + `<h4>Bet</h4>` + betRow +
      `<div class="row">${btn('', G.busy ? 'Spinning…' : `Pull the lever (${fmtK(G.bet)})`, !G.busy && S.cash >= G.bet, 'gold').replace('data-act=""', 'data-game="spin"')}</div>` + luck +
      `<h4>Pays</h4><div class="ld">${SLOT_SYMS.map(([s, , m]) => `${s}${s}${s} ×${m}`).join(' · ')} · any pair ×1.5</div>`;
  } else if (G.kind === 'roulette') {
    const col = n => n === 0 ? 'g' : RED.has(n) ? 'r' : 'b';
    h += `<div class="wheel ${G.num === null ? '' : col(G.num)}">${G.num === null ? '?' : G.num}</div>` +
      `<div class="lastn">${(G.last || []).map(n => `<span class="${col(n)}">${n}</span>`).join('')}</div>` + msg + `<h4>Bet</h4>` + betRow +
      `<div class="row">` + [['red', 'Red ×2'], ['black', 'Black ×2'], ['odd', 'Odd ×2'], ['even', 'Even ×2'], ['green', 'Green 0 ×35']]
        .map(([k, l]) => `<button class="btn small ${k === 'red' ? 'rb' : k === 'black' ? 'bb' : k === 'green' ? 'gb' : ''}" data-game="play:${k}" ${G.busy || S.cash < G.bet ? 'disabled' : ''}>${l}</button>`).join('') + `</div>` + luck;
  } else if (G.kind === 'blackjack') {
    const hand = (cards, hide) => `<div class="cards">${cards.map((c, i) => hide && i === 1 ? '<span class="card back">?</span>' : `<span class="card">${c}</span>`).join('')}</div>`;
    if (G.player) {
      h += `<h4>Dealer ${G.over ? handTotal(G.dealer) : ''}</h4>` + hand(G.dealer, !G.over) + `<h4>You ${handTotal(G.player)}</h4>` + hand(G.player, false);
    } else h += `<div class="ld">Beat the dealer without going over 21. Blackjack pays 3:2, dealer stands on 17.</div>`;
    h += msg;
    if (!G.player || G.over) h += `<h4>Bet</h4>` + betRow + `<div class="row"><button class="btn gold" data-game="deal" ${S.cash < G.bet ? 'disabled' : ''}>Deal (${fmtK(G.bet)})</button></div>`;
    else h += `<div class="row"><button class="btn gold" data-game="hit">Hit</button><button class="btn" data-game="stand">Stand</button></div>`;
    h += luck;
  } else if (G.kind === 'bar') {
    const cost = niceRound(40 * (1 + cityIdx()));
    h += `<div class="ld">"What'll it be? The house special makes people... lucky."</div>` + msg +
      `<div class="row"><button class="btn gold" data-game="drink" ${S.cash < cost ? 'disabled' : ''}>House special (${fmt(cost)})</button></div>` + luck;
  }
  h += `<div class="row end"><button class="btn" data-act="leave">Walk away (Esc)</button></div>`;
  setHTML($('locPanel'), h);
}
$('locPanel').addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-game]');
  if (!b || b.disabled || e.button !== 0) return;
  const [a, v] = b.dataset.game.split(':');
  gameAct(a, v);
});
