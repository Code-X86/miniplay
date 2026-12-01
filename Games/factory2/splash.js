'use strict';
// Counterfeit Tycoon 2 — the animated title screen. Loaded first, so it plays while the game's art loads:
// a road trip at night through all five cities (with bare country road and a welcome sign between each),
// the van fleeing a cop car and leaking cash, the logo dropping in with a shine.
// It's a low-res canvas (180px tall, or 320px wide in tall windows) scaled up with hard pixels; the scene
// is laid out for 320x180 and extra width/height just shows more sky and city. Wearing the maid outfit in your save makes it Femboy Tycoon 2.

// cache-buster: the art gets regenerated often, so always fetch the current files instead of a stale cached copy
const ASSET_V = '20261003b'; // site copy: fixed per upload (cacheable)
const SPL = { imgs: {}, t: 0, bills: [], stars: [], shoot: null, ready: false, out: 0, billT: 0, tip: 0 };
// the trip: Gary, country road, Scranton, country road, ... Tulsa, country road, back to Gary
const SPL_TRIP = ['gary', 'scranton', 'flint', 'toledo', 'tulsa'];
const SPL_CITY_W = 800, SPL_ROAD_W = 520, SPL_K = 0.3, SPL_SPEED = 36;  // near-row widths, far parallax, px/s
const SPL_SEGS = SPL_TRIP.flatMap((c, i) => [
  { a: i * (SPL_CITY_W + SPL_ROAD_W), b: i * (SPL_CITY_W + SPL_ROAD_W) + SPL_CITY_W, near: `city_${c}`, far: `cityfar_${c}` },
  { a: i * (SPL_CITY_W + SPL_ROAD_W) + SPL_CITY_W, b: (i + 1) * (SPL_CITY_W + SPL_ROAD_W), near: `country_${SPL_TRIP[(i + 1) % SPL_TRIP.length]}` },
]);
const SPL_LEN = SPL_TRIP.length * (SPL_CITY_W + SPL_ROAD_W);
const SPL_TIPS = [
  'Walk into any door on the city map to go inside.',
  'Press SPACE to jump. It does nothing. It’s great.',
  'The Barber Shop sells new fits. Press O for your wardrobe.',
  'Patrol cars raise your heat. Heat 100% means a raid.',
  'Hire a dealer in the Crew tab to sell while you’re away.',
  'Some people only come out in the corners of the map.',
  'Some officers have a soft side. Try being nice.',
  'Whatever happens, don’t fight the man in the hat.',
];
(function () {
  for (const k of ['sky', 'hills', 'road', 'van', 'cop_0', 'cop_1', 'bill', 'logo', 'logo_femboy', 'tag',
    ...SPL_TRIP.flatMap(c => [`city_${c}`, `cityfar_${c}`, `country_${c}`])]) {
    const im = new Image(); im.onload = () => { SPL.imgs[k] = im; }; im.src = `assets/splash/${k}.png?v=${ASSET_V}`;
  }
  try { const s = JSON.parse(localStorage.getItem('counterfeit-tycoon-2-save')); SPL.fem = !!(s && s.fit === 'maid'); } catch (e) { }
  for (let i = 0; i < 90; i++) SPL.stars.push({ x: Math.random(), y: Math.random(), ph: Math.random() * 7, sp: 1 + Math.random() * 3 });
  SPL.tip = Math.floor(Math.random() * SPL_TIPS.length);
})();

const splashEase = x => { const n = 7.5625, d = 2.75;  // bounce out
  if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
function splashBill(x, y, vx, vy) { SPL.bills.push({ x, y, vx, vy, r: Math.random() * 6, vr: (Math.random() - 0.5) * 8, life: 4 + Math.random() * 2, ph: Math.random() * 7 }); }

function splashFrame() {
  const cv = document.getElementById('splashCv');
  if (!cv) return;
  const I = SPL.imgs, dt = 1 / 30, t = (SPL.t += dt);
  // fit the window: the 320x180 scene fills the height (wider windows just see more city). In tall windows
  // (phones, tall iframes) the scene still gets at least 40% of the height and the logo shrinks to fit the width.
  const box = document.getElementById('loading'), bw = box.clientWidth || 320, bh = box.clientHeight || 180;
  const sc = Math.max(Math.min(bw / 320, bh / 180), 0.4 * bh / 180);  // screen px per scene pixel
  const W = Math.max(60, Math.round(bw / sc)), H = Math.max(180, Math.round(bh / sc));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'), X = Math.floor((W - 320) / 2), oy = H - 180, ly = Math.round(oy * 0.45);
  const ls = Math.min(1, (W - 8) / 320), lx = Math.round(W / 2 - 160 * ls);  // logo scale and left edge
  g.imageSmoothingEnabled = false;
  g.fillStyle = 'rgb(14,10,34)'; g.fillRect(0, 0, W, H);
  for (let y = 0; y < 180; y += 2) { const k = y / 180; g.fillStyle = `rgb(${14 + 30 * k | 0},${10 + 16 * k | 0},${34 + 40 * k | 0})`; g.fillRect(0, oy + y, W, 2); }
  if (I.sky) g.drawImage(I.sky, X, oy);
  const ui = document.getElementById('splashUi');
  if (ui) {  // the loading bar / start text sit under the tagline and scale with the scene
    ui.style.top = ((ly + 14 + 96 * ls) / H * 100).toFixed(1) + '%';
    ui.style.transform = `translateX(-50%) scale(${(sc / 4).toFixed(3)})`;
  }
  g.save(); g.translate(0, oy);  // everything below is laid out on the bottom 180 rows
  // twinkling stars, and now and then a shooting star
  for (const s of SPL.stars) {
    const a = 0.5 + 0.5 * Math.sin(t * s.sp + s.ph), sx = Math.floor(s.x * W), sy = Math.floor(s.y * (95 + oy)) - oy;
    g.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`; g.fillRect(sx, sy, 1, 1);
    if (a > 0.93) { g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(sx - 1, sy, 3, 1); g.fillRect(sx, sy - 1, 1, 3); }
  }
  if (!SPL.shoot && Math.random() < dt / 5) SPL.shoot = { x: Math.random() * (W - 120), y: 5 + Math.random() * 30 - oy * Math.random(), t: 0 };
  if (SPL.shoot) {
    const s = SPL.shoot; s.t += dt;
    for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(255,255,240,${(1 - i / 8) * (1 - s.t / 0.7)})`; g.fillRect(Math.round(s.x + s.t * 160 - i * 2), Math.round(s.y + s.t * 60 - i * 0.75), 1, 1); }
    if (s.t > 0.7) SPL.shoot = null;
  }
  // the city slides by (two parallax rows, both 640px wide and repeating)
  // where we are on the trip (starts with Gary centred), and the far hills/skylines sliding by slower
  const dist = SPL_CITY_W / 2 - W / 2 + t * SPL_SPEED, cam = (dist % SPL_LEN + SPL_LEN) % SPL_LEN;
  if (I.hills) for (let x = -Math.floor((dist * SPL_K) % I.hills.width); x < W; x += I.hills.width) g.drawImage(I.hills, x, 0);
  const onTrip = draw => { for (const s of SPL_SEGS) for (const rep of [0, SPL_LEN, -SPL_LEN]) draw(s, s.a + rep); };
  onTrip((s, a) => {
    const img = s.far && I[s.far];
    if (!img) return;
    const fx = Math.round((a - cam - W / 2) * SPL_K + W / 2);
    if (fx < W && fx + img.width > 0) g.drawImage(img, fx, 0);
  });
  // the police lights wash over the street from behind
  const red = Math.floor(t * 5) % 2 === 0, copX = Math.round(W / 2 - 20 - Math.min(118, W * 0.42) + Math.sin(t * 0.7) * 10);
  const glow = g.createRadialGradient(copX + 23, 150, 4, copX + 23, 150, 110);
  glow.addColorStop(0, red ? 'rgba(230,40,50,0.32)' : 'rgba(60,110,240,0.32)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow; g.fillRect(0, 40, W, 140);
  onTrip((s, a) => {
    const img = I[s.near], sx = Math.round(a - cam);
    if (img && sx < W && sx + img.width > 0) g.drawImage(img, sx, 0);
  });
  if (I.road) for (let x = 0; x < W; x += I.road.width) g.drawImage(I.road, x, 160);
  g.fillStyle = '#c8b450';
  for (let x = -Math.floor((t * 110) % 20); x < W; x += 20) g.fillRect(x, 171, 9, 1);
  // the van, bouncing along, and the cop right behind it
  const vanX = Math.round(W / 2 - 20 + Math.sin(t * 0.5) * 8);
  if (I.van) g.drawImage(I.van, vanX, 165 - I.van.height + (Math.floor(t * 8) % 2));
  const cop = I[`cop_${Math.floor(t * 5) % 2}`];
  if (cop) g.drawImage(cop, copX, 144 + (Math.floor(t * 8 + 1) % 2));
  // cash flutters out the back of the van (the world moves left, so it drifts left)
  SPL.billT -= dt;
  if (SPL.billT <= 0 && I.van) { SPL.billT = 0.12 + Math.random() * 0.2; splashBill(vanX + 3, 165 - I.van.height + 8, -30 - Math.random() * 50, -35 - Math.random() * 35); }
  if (Math.random() < dt * 1.5) splashBill(Math.random() * W, -8 - oy, -10 - Math.random() * 10, 8);  // and some just rains down
  for (const b of SPL.bills) {
    b.life -= dt; b.vy += 22 * dt; b.vy = Math.min(b.vy, 26); b.x += (b.vx + Math.sin(t * 4 + b.ph) * 12) * dt; b.y += b.vy * dt; b.r += b.vr * dt;
    if (!I.bill) continue;
    g.save(); g.translate(Math.round(b.x), Math.round(b.y)); g.rotate(Math.round(b.r * 4) / 4); g.scale(1, 0.6 + 0.4 * Math.abs(Math.sin(t * 5 + b.ph)));
    g.drawImage(I.bill, -6, -3); g.restore();
  }
  SPL.bills = SPL.bills.filter(b => b.life > 0 && b.y < 190 && b.x > -20 && b.x < W + 20);
  // the logo drops in and bounces, then bobs; a shine sweeps across it every few seconds
  const logo = I[SPL.fem ? 'logo_femboy' : 'logo'];
  if (logo) {
    const k = Math.min(1, t / 0.9), y = Math.round(-70 + 84 * splashEase(k) + (k >= 1 ? Math.sin(t * 1.6) * 1.5 : 0));
    const off = SPL.logoCv || (SPL.logoCv = document.createElement('canvas'));
    off.width = 320; off.height = 64;
    const o = off.getContext('2d'); o.imageSmoothingEnabled = false;
    o.drawImage(logo, 0, 0);
    const sx = ((t - 1) % 3.2) * 200 - 40;
    if (t > 1 && sx < 360) {
      o.globalCompositeOperation = 'source-atop';
      o.fillStyle = 'rgba(255,255,255,0.7)';
      o.beginPath(); o.moveTo(sx, 0); o.lineTo(sx + 10, 0); o.lineTo(sx - 10, 64); o.lineTo(sx - 20, 64); o.fill();
      o.globalCompositeOperation = 'source-over';
    }
    g.drawImage(off, lx, y + ly - oy, Math.round(320 * ls), Math.round(64 * ls));
  }
  if (I.tag) { g.globalAlpha = Math.max(0, Math.min(1, (t - 1) / 0.5)); g.drawImage(I.tag, lx, Math.round(ly + 14 + 70 * ls - oy), Math.round(320 * ls), Math.round(12 * ls)); g.globalAlpha = 1; }
  // leaving: a burst of cash, a white flash, then the fade into the game
  if (SPL.out > 0) {
    SPL.out += dt;
    const a = SPL.out < 0.12 ? 1 - SPL.out / 0.12 : 0;
    g.fillStyle = `rgba(255,255,255,${a * 0.8})`; g.fillRect(0, -oy, W, H);
    const el = document.getElementById('loading');
    el.style.opacity = Math.max(0, 1 - SPL.out / 0.7);
    if (SPL.out > 0.7) { el.remove(); return; }
  }
  g.restore();
  SPL.center = [W / 2, ly - oy + 14 + 76 * ls];
  setTimeout(splashFrame, 33);
}

function splashProgress(f) {
  const fill = document.getElementById('loadFill');
  if (fill) fill.style.width = Math.round(f * 100) + '%';
}
function splashTip() {
  const el = document.getElementById('splashTip');
  if (!el || !document.getElementById('loading')) return;
  el.textContent = 'TIP: ' + SPL_TIPS[SPL.tip++ % SPL_TIPS.length];
  el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
  setTimeout(splashTip, 4200);
}
// everything's loaded: click or any key starts the game underneath while the splash bursts and fades away
function splashReady(start) {
  const sp = document.getElementById('loading');
  sp.classList.add('ready');
  splashProgress(1);
  document.getElementById('loadMsg').textContent = 'CLICK TO START';
  const go = () => {
    window.removeEventListener('keydown', go);
    if (SPL.out) return;
    SPL.out = 0.0001; sp.style.pointerEvents = 'none';
    for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 120; const [cx, cy] = SPL.center || [160, 90]; splashBill(cx, cy, Math.cos(a) * s, Math.sin(a) * s - 30); }
    start();
  };
  sp.addEventListener('pointerdown', go, { once: true });
  window.addEventListener('keydown', go);
}
window.addEventListener('DOMContentLoaded', () => { splashFrame(); splashTip(); });
