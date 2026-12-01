'use strict';
// Counterfeit Tycoon 2 — outfits ("fits") bought and changed at the Barber Shop, plus a secret:
// walk ↓ ↑ ↓ ↑ ← → ← → (back, forward, twice; then left, right, twice), the same starting forward
// (↑ ↓ ↑ ↓ ← → ← →), or type "princess".

const FITS = [
  { id: 'classic', name: 'Green Hoodie', cost: 0, desc: 'The original. Low profile.' },
  { id: 'red', name: 'Red Hoodie', cost: 500, desc: 'Same hoodie, louder color.' },
  { id: 'tracksuit', name: 'Tracksuit', cost: 1500, desc: 'Three stripes, zero questions.' },
  { id: 'hawaii', name: 'Tourist', cost: 2000, desc: 'Straw hat and a flowered shirt. Nobody suspects a tourist.' },
  { id: 'leather', name: 'Leather Jacket', cost: 3000, desc: 'Shades on. Always.' },
  { id: 'suit', name: 'Sharp Suit', cost: 5000, desc: 'Black suit, red tie. Dress for the job you have.' },
  { id: 'gold', name: 'Gold Chain Drip', cost: 25000, desc: 'White tee, gold chain, dark shades.' },
  { id: 'princess', name: 'Princess', cost: 0, secret: true, desc: 'A pink gown, a golden crown. Royalty.', hint: 'A secret fit. Royalty knows the way.' },
  { id: 'maid', name: 'Maid Outfit', cost: 0, secret: true, desc: 'Pink dress, frilly apron, thigh-highs. uwu', hint: 'A secret fit. Some officers have a soft side.' },
  { id: 'collector', name: 'The Collector', cost: 0, secret: true, desc: 'Top hat, trench coat, glowing eyes. Still smoking.', hint: 'Only someone with dev access could pull this off.' },
];
const FIT = Object.fromEntries(FITS.map(f => [f.id, f]));
CITY_ASSETS.push(...FITS.flatMap(f => ['down', 'up', 'left', 'right'].flatMap(d => [`map/player_${f.id}_${d}_0`, `map/player_${f.id}_${d}_1`])));
const fitNow = () => (S && FIT[S.fit] ? S.fit : 'classic');

function wardrobeHtml() {
  let h = `<h4>Wardrobe</h4><div class="fits">`;
  for (const f of FITS) {
    const own = S.fitsOwned[f.id], wearing = fitNow() === f.id;
    if (f.secret && !own) {
      h += `<div class="fit locked"><div class="fprev">?</div><div class="fn">???</div><div class="ld">${f.hint}</div></div>`;
      continue;
    }
    h += `<div class="fit ${wearing ? 'on' : ''}"><img class="fprev" src="assets/map/player_${f.id}_down_0.png" alt=""><div class="fn">${f.name}</div><div class="ld">${f.desc}</div>` +
      (wearing ? `<span class="ok">WEARING</span>` : own ? btn(`fit:wear:${f.id}`, 'Wear', true, 'small') : btn(`fit:buy:${f.id}`, `Buy ${fmtK(f.cost)}`, S.cash >= f.cost, 'small gold')) + `</div>`;
  }
  return h + `</div>`;
}
function fitAct(what, id) {
  const f = FIT[id];
  if (!f) return;
  if (what === 'buy' && !S.fitsOwned[id] && !f.secret && S.cash >= f.cost) {
    S.cash -= f.cost; S.fitsOwned[id] = true; S.fit = id;
    toast(`New fit: ${f.name}. Looking good.`, 'good'); save();
  } else if (what === 'wear' && S.fitsOwned[id]) {
    S.fit = id; toast(`You change into the ${f.name}.`, ''); save();
  }
}
function becomePrincess() {
  if (!S) return;
  if (S.fit === 'princess') return toast('👑 You’re already royalty. 👑', 'good');
  S.fitsOwned.princess = true; S.fit = 'princess';
  toast('👑 ✨ PRINCESS MODE! ✨ 👑', 'good');
  save();
}

// type "uwu" at the Police Station (inside, or at the counter) and you come out a maid
const atPolice = () => !!MAP && !$('mapView').hidden && ((MAP.interior && MAP.interior.loc === 'police') || MAP.open === 'police');
function becomeMaid() {
  S.fitsOwned.maid = true;
  const already = S.fit === 'maid';
  S.fit = 'maid';
  jump(true);  // a tiny happy hop
  toast(already ? '💕 uwu 💕' : '💕 uwu 💕 The officers look away politely. You\u2019re a maid now.', 'good');
  save();
}

// ------------------------------------------------------------------ jumping (Space), just for fun
// the maid's jump is a bit longer and higher so the full 360° spin reads clearly
const spinJump = () => fitNow() === 'maid';
const jumpTime = () => spinJump() ? 0.55 : 0.38;
const jumpPx = () => spinJump() ? 14 : 10;
function jump(force) {
  const m = MAP;
  if (!m || !m.p || $('mapView').hidden || driving() || (typeof chatOpen !== 'undefined' && chatOpen)) return;
  if (m.open && !force) return;
  if (m.p.jumpT > 0) return;
  m.p.jumpT = 0.0001;
  S.stats.jumps = (S.stats.jumps || 0) + 1;
}
function jumpTick(dt) {
  const p = MAP && MAP.p;
  if (p && p.jumpT > 0) {
    p.jumpT += dt;
    if (p.jumpT >= jumpTime()) { p.jumpT = 0; leaveHole(); if (bigScale() > 1) MAP.shakeT = 0.35; }  // a little hole; big landings shake the map
  }
  if (MAP && MAP.shakeT > 0) MAP.shakeT -= dt;
}
const jumpHeight = p => p.jumpT > 0 ? Math.round(Math.sin(Math.min(1, p.jumpT / jumpTime()) * Math.PI) * jumpPx()) : 0;
// how far through a full turn the spinning jump is (0..1), or 0 when not spinning
const jumpSpin = p => p.jumpT > 0 && spinJump() ? Math.min(1, p.jumpT / jumpTime()) : 0;

// wearing the maid outfit turns the whole game into Femboy Tycoon 2 (pink title, femboy money icon)
let femboyUi = null;
function applyFemboyUi() {
  const on = fitNow() === 'maid';
  if (on === femboyUi) return;
  femboyUi = on;
  $('brandWord').textContent = on ? 'FEMBOY' : 'COUNTERFEIT';
  $('brand').classList.toggle('femboy', on);
  $('cashStat').classList.toggle('femboy', on);
  $('cashIcon').src = on ? 'assets/icons/femboy.png' : 'assets/icons/cash.png';
  document.title = on ? 'Femboy Tycoon 2' : 'Counterfeit Tycoon 2';
}

// type "biggie" at the Diner or the Pizzeria to become super big (again to shrink back)
const atFood = () => !!MAP && !$('mapView').hidden && (['diner', 'pizza'].includes(MAP.interior && MAP.interior.loc) || ['diner', 'pizza'].includes(MAP.open));
const bigScale = () => (S && S.big && !driving() ? 2 : 1);
function toggleBig() {
  S.big = !S.big;
  if (S.big) S.everBig = true;
  jump(true);
  toast(S.big ? '🍔 BIGGIE! 🍔 You feel enormous.' : 'You shrink back to normal size. Probably for the best.', 'good');
  save();
}
// a short screen shake when a big jump lands
function shakeOffset() {
  const m = MAP;
  if (!m || !(m.shakeT > 0)) return [0, 0];
  const a = 4 * (m.shakeT / 0.35);  // up to 4px, fading out
  return [Math.round((Math.random() * 2 - 1) * a), Math.round((Math.random() * 2 - 1) * a)];
}

// ------------------------------------------------------------------ footprints and jump holes
// Every step leaves a fading shoe print; every jump landing leaves a tiny hole. Kept per map (and room).
const PRINT_LIFE = 30, HOLE_LIFE = 60, MAX_PRINTS = 160, MAX_HOLES = 40;
function leaveFootprint() {
  const m = MAP, p = m && m.p;
  if (!p || driving()) return;
  m.prints = m.prints || [];
  m.printSide = !m.printSide;
  m.prints.push({ x: p.x, y: p.y, dir: p.dir, side: m.printSide ? 1 : -1, t: S.time, k: bigScale() });
  if (m.prints.length > MAX_PRINTS) m.prints.shift();
}
function leaveHole() {
  const m = MAP, p = m && m.p;
  if (!p) return;
  m.holes = m.holes || [];
  m.holes.push({ x: p.x, y: p.y, t: S.time, k: bigScale(), seed: Math.random() * 6 });
  if (m.holes.length > MAX_HOLES) m.holes.shift();
}
// drawn on the ground, under everyone
function drawDecals(g) {
  const m = MAP;
  if (m.holes) {
    m.holes = m.holes.filter(h => S.time - h.t < HOLE_LIFE);
    for (const h of m.holes) {
      const a = Math.min(1, (HOLE_LIFE - (S.time - h.t)) / 10), cx = h.x * MT + 16, cy = h.y * MT + 24, r = 4.5 * h.k;
      g.save(); g.globalAlpha = a;
      g.fillStyle = 'rgba(170,160,150,0.55)'; g.beginPath(); g.ellipse(cx, cy + 1, r + 2, (r + 2) * 0.5, 0, 0, Math.PI * 2); g.fill();  // kicked-up rim
      g.fillStyle = '#1c1612'; g.beginPath(); g.ellipse(cx, cy, r, r * 0.5, 0, 0, Math.PI * 2); g.fill();  // the hole
      g.fillStyle = '#3a2e24'; g.beginPath(); g.ellipse(cx, cy - r * 0.15, r * 0.6, r * 0.25, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(20,15,10,0.7)'; g.lineWidth = 1;  // little cracks
      for (let i = 0; i < 4; i++) {
        const ang = h.seed + i * 1.6, x1 = cx + Math.cos(ang) * r, y1 = cy + Math.sin(ang) * r * 0.5;
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 + Math.cos(ang) * 3 * h.k, y1 + Math.sin(ang) * 1.5 * h.k); g.stroke();
      }
      g.restore();
    }
  }
  if (m.prints) {
    m.prints = m.prints.filter(f => S.time - f.t < PRINT_LIFE);
    const ANG = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };
    for (const f of m.prints) {
      const a = 0.4 * (1 - (S.time - f.t) / PRINT_LIFE);
      g.save(); g.translate(f.x * MT + 16, f.y * MT + 23); g.rotate(ANG[f.dir] || 0); g.translate(f.side * 2.5 * f.k, 0);
      g.fillStyle = `rgba(30,22,16,${a})`;
      g.beginPath(); g.ellipse(0, -1.2 * f.k, 1.6 * f.k, 2.3 * f.k, 0, 0, Math.PI * 2); g.fill();  // sole
      g.beginPath(); g.ellipse(0, 2.4 * f.k, 1.3 * f.k, 1.2 * f.k, 0, 0, Math.PI * 2); g.fill();  // heel
      g.restore();
    }
  }
}

// ------------------------------------------------------------------ the wardrobe: change into any fit you own, anywhere
function wardrobeEl() {
  let el = document.getElementById('wardrobe');
  if (el) return el;
  el = document.createElement('div'); el.id = 'wardrobe'; el.hidden = true;
  el.innerHTML = `<div class="card"><div class="whead"><h3>WARDROBE</h3><span class="ld">Wear anything you own. New fits are sold at the Barber Shop.</span><button class="btn" id="wardClose">✕</button></div><div id="wardGrid"></div></div>`;
  document.getElementById('app').appendChild(el);
  el.querySelector('#wardClose').onclick = () => closeWardrobe();
  el.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-wear]');
    if (!b || b.disabled) return;
    fitAct('wear', b.dataset.wear); renderWardrobe();
  });
  el.addEventListener('click', e => { if (e.target === el) closeWardrobe(); });
  return el;
}
let wardTimer = null, wardDir = 0;
function openWardrobe() {
  if (!S) return;
  wardrobeEl().hidden = false;
  if (MAP && MAP.closet) MAP.closet.k = MAP.closet.k.replace(/(_open)?$/, '_open');
  if (typeof keysDown !== 'undefined') keysDown.clear();
  renderWardrobe();
  clearInterval(wardTimer);
  wardTimer = setInterval(() => { wardDir = (wardDir + 1) % 4; renderWardrobe(); }, 900);  // previews slowly turn around
}
function closeWardrobe() {
  const el = document.getElementById('wardrobe'); if (el) el.hidden = true; clearInterval(wardTimer);
  if (MAP && MAP.closet) MAP.closet.k = MAP.closet.k.replace(/_open$/, '');
}
function renderWardrobe() {
  const dir = ['down', 'right', 'up', 'left'][wardDir];
  let h = '';
  for (const f of FITS) {
    const own = S.fitsOwned[f.id], wearing = fitNow() === f.id;
    if (!own) {
      h += `<div class="wfit locked"><div class="wprev q">?</div><div class="fn">${f.secret ? '???' : f.name}</div>` +
        `<div class="ld">${f.secret ? f.hint : `Buy at the Barber Shop · ${fmtK(f.cost)}`}</div></div>`;
      continue;
    }
    h += `<div class="wfit ${wearing ? 'on' : ''}"><img class="wprev" src="assets/map/player_${f.id}_${dir}_0.png" alt=""><div class="fn">${f.name}</div><div class="ld">${f.desc}</div>` +
      (wearing ? `<span class="ok">WEARING</span>` : `<button class="btn small gold" data-wear="${f.id}">Wear</button>`) + `</div>`;
  }
  setHTML(document.getElementById('wardGrid'), h);
}

// ------------------------------------------------------------------ secret codes
const PRINCESS_CODES = [
  ['down', 'up', 'down', 'up', 'left', 'right', 'left', 'right'],  // back first
  ['up', 'down', 'up', 'down', 'left', 'right', 'left', 'right'],  // forward first
];
const CODE_DIR = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
let moveBuf = [], typedBuf = '';
window.addEventListener('keydown', e => {
  const t = e.target;
  if (e.repeat || (t && t.closest && t.closest('textarea, input, select'))) return;
  const wd = document.getElementById('wardrobe');
  if (wd && !wd.hidden && e.key === 'Escape') { closeWardrobe(); return; }
  if (e.code === 'KeyO' && !$('mapView').hidden && !(MAP && MAP.open) && !(typeof chatOpen !== 'undefined' && chatOpen)) { wd && !wd.hidden ? closeWardrobe() : openWardrobe(); }
  const dir = CODE_DIR[e.code];
  if (dir) {
    moveBuf.push(dir);
    if (moveBuf.length > 8) moveBuf.shift();
    if (PRINCESS_CODES.some(code => moveBuf.join() === code.join())) { moveBuf = []; becomePrincess(); }
  }
  if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
    typedBuf = (typedBuf + e.key.toLowerCase()).slice(-8);
    if (typedBuf === 'princess') { typedBuf = ''; becomePrincess(); }
    else if (typedBuf.endsWith('uwu') && atPolice()) { typedBuf = ''; becomeMaid(); }
    else if (typedBuf.endsWith('biggie') && atFood()) { typedBuf = ''; toggleBig(); }
  }
  if (e.code === 'Space' && !$('mapView').hidden && !(typeof chatOpen !== 'undefined' && chatOpen) && !(MAP && MAP.open)) {
    e.preventDefault();
    jump();
  }
});
