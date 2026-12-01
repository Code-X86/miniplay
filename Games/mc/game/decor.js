'use strict';
// Paintings: procedurally painted pixel-art canvases hung on walls.
// - 'painting' item (8 sticks around wool), right-click the side of a solid block to hang the largest artwork that fits.
// - Left-click pops a painting off (drops the item in survival); paintings also pop when their wall or front space changes.
// - Saved in world.paintings. LAN: paintings are local to each player (not synced).
const DECOR = (() => {
  // ================= ART TOOLKIT =================
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const bay = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  const hex = s => { if (s.length === 4) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]; const n = parseInt(s.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const C = s => typeof s === 'string' ? hex(s) : s;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
  function makeP(W, H, seed) {
    const d = new Uint8ClampedArray(W * H * 4);
    const P = {
      W, H, r: mulberry(seed * 977 + 5), d,
      set(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; },
      get(x, y) { x = Math.max(0, Math.min(W - 1, x | 0)); y = Math.max(0, Math.min(H - 1, y | 0)); const o = (y * W + x) * 4; return [d[o], d[o + 1], d[o + 2]]; },
      // vertical gradient through colour stops, quantised into dithered bands
      grad(stops, y0 = 0, y1 = H, bands = 7, x0 = 0, x1 = W) {
        stops = stops.map(C);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          let t = (y - y0) / Math.max(1, y1 - y0 - 1);
          t = Math.min(1, Math.floor(t * bands + bay(x, y)) / bands);
          const k = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(k));
          P.set(x, y, mix(stops[i], stops[i + 1], k - i));
        }
      },
      rect(x, y, w, h, c) { c = C(c); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P.set(x + i, y + j, c); },
      disc(cx, cy, r, c, soft) {
        c = C(c);
        for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
          const dd = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (dd <= r) P.set(x, y, soft ? mix(P.get(x, y), c, Math.min(1, (r - dd) / soft + 0.2)) : c);
        }
      },
      glow(cx, cy, r, c, a = 0.6) { // additive-ish halo, dithered
        c = C(c);
        for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
          const t = 1 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r; if (t <= 0) continue;
          const q = Math.floor(t * a * 5 + bay(x, y)) / 5; if (q > 0) P.set(x, y, mix(P.get(x, y), c, Math.min(1, q)));
        }
      },
      // silhouette: fill from height(x) down to yEnd; colFn(x,y,depth) or colour
      ridge(hf, col, yEnd = H) {
        for (let x = 0; x < W; x++) { const top = Math.round(hf(x)); for (let y = Math.max(0, top); y < yEnd; y++) P.set(x, y, typeof col === 'function' ? col(x, y, y - top) : C(col)); }
      },
      sprite(x0, y0, rows, pal, s = 1) {
        rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch === '.' || !(ch in pal)) continue; P.rect(x0 + i * s, y0 + j * s, s, s, pal[ch]); } });
      },
      line(x0, y0, x1, y1, c) { c = C(c); const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) + 1; for (let i = 0; i < n; i++) P.set(x0 + (x1 - x0) * i / (n - 1 || 1), y0 + (y1 - y0) * i / (n - 1 || 1), c); },
      stars(n, y1, c = '#fff8d8') { for (let i = 0; i < n; i++) { const x = P.r() * W, y = P.r() * y1; P.set(x, y, mix(P.get(x, y), C(c), 0.5 + P.r() * 0.5)); } },
      noise: (x, y, f, s) => fbm2(x * f, y * f, 3, s),
    };
    return P;
  }
  // mountains with snow caps and light/shadow sides
  function mountains(P, base, amp, f, seed, rock, snow, shadow, snowLine = 0.55) {
    const hf = x => base - amp * Math.pow(P.noise(x, 0, f, seed), 1.4) * 1.6;
    const top = base - amp * 1.1;
    P.ridge(hf, (x, y) => {
      const lit = hf(x + 1) > hf(x - 1); // slope facing the light (left)
      let c = C(lit ? rock : shadow);
      if (y < top + (base - top) * snowLine + (hash2(x, 0, seed) * 3 | 0)) c = C(lit ? snow : mix(C(snow), C(shadow), 0.45));
      return c;
    });
  }
  function water(P, y0, top, bot, reflectX, reflectC) {
    P.grad([top, bot], y0, P.H, 5);
    for (let y = y0; y < P.H; y++) for (let x = 0; x < P.W; x++) {
      if (hash2(x >> 1, y, 91) < 0.12) P.set(x, y, mix(P.get(x, y), [255, 255, 255], 0.25));
      if (reflectX != null && Math.abs(x - reflectX) < (y - y0) * 0.35 + 2 && (y & 1) && hash2(x, y, 7) < 0.65) P.set(x, y, mix(P.get(x, y), C(reflectC), 0.6));
    }
  }
  const FLOWER = ['.a.', 'aca', '.a.'];
  function flower(P, x, y, petal, center = '#ffd84a', stem = '#3f8a2e', h = 3) {
    for (let j = 1; j <= h; j++) P.set(x + 1, y + 2 + j, C(stem));
    P.sprite(x, y, FLOWER, { a: petal, c: center });
  }

  // ================= THE ARTWORKS =================
  // each: [name, w, h, painter]
  const ARTS = [
    ['Creeper', 1, 1, P => {
      P.grad(['#6fd36b', '#2f8a3a'], 0, 16, 4);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (hash2(x, y, 3) < 0.25) P.set(x, y, shade(P.get(x, y), 0.85));
      P.sprite(3, 4, ['OO..OO', 'OO..OO', '..OO..', '.OOOO.', '.OOOO.', '.O..O.'], { O: '#10200f' }, 1.67);
      P.rect(4, 4, 3, 3, '#10200f'); P.rect(9, 4, 3, 3, '#10200f'); P.rect(7, 7, 2, 2, '#10200f'); P.rect(6, 8, 4, 3, '#10200f'); P.rect(6, 11, 1, 1, '#10200f'); P.rect(9, 11, 1, 1, '#10200f');
    }],
    ['Pig', 1, 1, P => {
      P.grad(['#9fd4ff', '#d8f0ff'], 0, 16, 4);
      P.rect(3, 3, 10, 10, '#f3a3a8'); P.rect(3, 12, 10, 1, '#d98189');
      P.rect(4, 6, 2, 2, '#ffffff'); P.rect(10, 6, 2, 2, '#ffffff'); P.rect(4, 7, 1, 1, '#1a1a1a'); P.rect(11, 7, 1, 1, '#1a1a1a');
      P.rect(6, 8, 4, 3, '#e37e8c'); P.rect(6, 9, 1, 1, '#8a3a48'); P.rect(9, 9, 1, 1, '#8a3a48');
    }],
    ['Bouquet', 1, 1, P => {
      P.grad(['#3b2a4a', '#6a4a5a'], 0, 16, 4);
      P.rect(0, 12, 16, 4, '#5a3a24'); P.rect(0, 12, 16, 1, '#7a5230');
      P.rect(6, 9, 4, 4, '#3a78c8'); P.rect(5, 10, 6, 2, '#3a78c8'); P.rect(6, 9, 1, 3, '#7ab0f0');
      flower(P, 3, 3, '#ff5a6a', '#ffe070', '#3f8a2e', 4); flower(P, 10, 2, '#ffd24a', '#b85a1a', '#3f8a2e', 5); flower(P, 6, 1, '#f7f7ff', '#ffd84a', '#3f8a2e', 6);
    }],
    ['Sunrise', 1, 1, P => {
      P.grad(['#2a2a6a', '#e85a6a', '#ffc070'], 0, 11, 5);
      P.disc(8, 11, 4, '#fff0a0'); P.glow(8, 11, 8, '#ffd070', 0.5);
      water(P, 11, '#e0907a', '#3a3a7a', 8, '#ffe0a0');
    }],
    ['Mushroom', 1, 1, P => {
      P.grad(['#1a3a2a', '#2e5a3a'], 0, 16, 4);
      P.rect(0, 13, 16, 3, '#4a8a3a');
      P.rect(3, 4, 10, 4, '#d8302a'); P.rect(4, 3, 8, 1, '#d8302a'); P.rect(2, 6, 12, 2, '#d8302a');
      P.rect(5, 4, 2, 1, '#fff'); P.rect(9, 5, 2, 2, '#fff'); P.rect(3, 6, 1, 1, '#fff'); P.rect(12, 6, 1, 1, '#fff');
      P.rect(6, 8, 4, 5, '#f0e6d0'); P.rect(6, 8, 1, 5, '#c8b898');
    }],
    ['Moonlight', 1, 1, P => {
      P.grad(['#05081e', '#1c2a5a'], 0, 16, 4); P.stars(10, 10);
      P.glow(10, 5, 6, '#9ab0ff', 0.5); P.disc(10, 5, 3, '#f4f0d8'); P.disc(11, 4, 3, '#1a2450');
      P.ridge(x => 11 + Math.sin(x * 0.6) * 1.5, '#0c1430');
    }],
    ['Seaside', 2, 1, P => {
      P.grad(['#4a8ae0', '#bfe4ff'], 0, 9, 5);
      P.disc(24, 3, 2, '#fffbe0'); P.glow(24, 3, 6, '#fff6c0', 0.4);
      P.rect(4, 3, 5, 1, '#ffffff'); P.rect(3, 4, 8, 1, '#eef6ff');
      water(P, 9, '#3aa6c8', '#1a5a8a');
      P.ridge(x => 12 + Math.max(0, (x - 18) * 0.35) * -1 + 1, '#f0dca0', 16);
      P.rect(21, 5, 1, 7, '#6a4a2a'); P.sprite(18, 3, ['.gg.gg.', 'g..g..g'], { g: '#2f8a3a' });
    }],
    ['Desert Sun', 2, 1, P => {
      P.grad(['#ff8a3a', '#ffd88a'], 0, 11, 5); P.disc(16, 7, 4, '#fff4c0'); P.glow(16, 7, 9, '#fff0a0', 0.5);
      P.ridge(x => 10 + Math.sin(x * 0.2) * 1.5, (x, y) => (y + x * 0.3) % 5 < 1 ? C('#c88a4a') : C('#e8b066'));
      P.rect(6, 5, 1, 7, '#3a7a3a'); P.rect(4, 7, 1, 2, '#3a7a3a'); P.rect(5, 8, 1, 1, '#3a7a3a'); P.rect(8, 6, 1, 3, '#3a7a3a'); P.rect(7, 8, 1, 1, '#3a7a3a');
    }],
    ['Meadow', 2, 1, P => {
      P.grad(['#6ab0f0', '#dff2ff'], 0, 9, 5);
      P.rect(20, 2, 7, 2, '#fff'); P.rect(22, 1, 3, 1, '#fff');
      P.ridge(x => 8 + Math.sin(x * 0.15 + 1) * 2, (x, y) => mix(C('#7ec850'), C('#3f8a2e'), (y - 6) / 10));
      for (let i = 0; i < 14; i++) { const x = P.r() * 30, y = 10 + P.r() * 5; P.set(x, y, C(['#ff6a8a', '#ffe060', '#ffffff', '#b070ff'][i & 3])); }
    }],
    ['Lighthouse', 1, 2, P => {
      P.grad(['#1a2050', '#e0708a', '#ffb070'], 0, 22, 6); P.stars(5, 8);
      water(P, 22, '#c07080', '#1a2a5a');
      P.rect(0, 20, 9, 12, '#3a3a44');
      for (let y = 7; y < 21; y++) P.rect(3, y, 4, 1, (y >> 1) & 1 ? '#e03a3a' : '#f4f4f4');
      P.rect(2, 5, 6, 2, '#2a2a2a'); P.rect(3, 4, 4, 1, '#2a2a2a'); P.rect(4, 5, 2, 2, '#fff6a0');
      P.glow(5, 6, 9, '#fff0a0', 0.55);
    }],
    ['Cypress', 1, 2, P => {
      P.grad(['#2a3a8a', '#6a8ae0', '#f0e0a0'], 0, 26, 6);
      P.disc(11, 6, 2, '#fff6c0');
      P.ridge(x => 26 + Math.sin(x * 0.5) * 1, '#6a8a3a');
      for (let y = 4; y < 28; y++) { const hw = Math.min((y - 4) * 0.35, 2.6) + Math.sin(y * 1.3) * 0.5; P.rect(Math.round(6 - hw), y, Math.round(hw * 2) + 1, 1, y & 2 ? '#1f4a2a' : '#2a5e32'); }
    }],
    ['Waterfall', 1, 2, P => {
      P.grad(['#7ac0ff', '#d0ecff'], 0, 8, 4);
      P.ridge(x => 6 + Math.abs(x - 8) * 0.2, (x, y) => C(hash2(x >> 1, y >> 1, 5) < 0.3 ? '#5a5a5a' : '#777a80'));
      P.rect(0, 5, 16, 2, '#3f8a2e');
      for (let y = 7; y < 26; y++) for (let x = 6; x < 11; x++) P.set(x, y, C(hash2(x, y >> 1, 9) < 0.3 ? '#ffffff' : (x + y) & 1 ? '#8ad0ff' : '#5ab0f0'));
      water(P, 26, '#4aa0e0', '#1a5a9a'); P.rect(4, 25, 9, 2, '#e8f8ff');
    }],
    ['Night Walker', 1, 2, P => { // zombie portrait
      P.grad(['#10142a', '#2a2a4a'], 0, 32, 4); P.stars(6, 12);
      P.rect(4, 3, 8, 8, '#4a8a3a'); P.rect(5, 6, 2, 1, '#10200f'); P.rect(9, 6, 2, 1, '#10200f'); P.rect(6, 9, 4, 1, '#2a4a20');
      P.rect(4, 11, 8, 11, '#2aa0a8'); P.rect(1, 12, 3, 4, '#2aa0a8'); P.rect(12, 12, 3, 4, '#2aa0a8');
      P.rect(0, 12, 1, 4, '#4a8a3a'); P.rect(15, 12, 1, 4, '#4a8a3a');
      P.rect(4, 22, 8, 8, '#3a3a9a'); P.rect(7, 23, 2, 7, '#2a2a70'); P.rect(0, 30, 16, 2, '#1a2a1a');
    }],
    ['Sunset Peaks', 2, 2, P => {
      P.grad(['#2a1a5a', '#a03a7a', '#ff7a4a', '#ffd070'], 0, 20, 8);
      P.disc(20, 17, 5, '#fff2b0'); P.glow(20, 17, 14, '#ffb060', 0.55);
      mountains(P, 24, 13, 0.09, 11, '#6a4a7a', '#ffd0c0', '#3a2a5a');
      P.ridge(x => 25 + P.noise(x, 5, 0.3, 3) * 3, '#2a1a3a');
      water(P, 26, '#ff9a6a', '#4a2a6a', 20, '#fff0b0');
    }],
    ['Starry Swirl', 2, 2, P => {
      const cx = 15, cy = 11;
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
        const a = Math.atan2(y - cy, x - cx), r = Math.hypot(x - cx, y - cy);
        const s = Math.sin(a * 2 + r * 0.45 + P.noise(x, y, 0.2, 4) * 3);
        P.set(x, y, s > 0.55 ? C('#8ab0ff') : s > 0 ? C('#2a4aa8') : s > -0.5 ? C('#1a2a78') : C('#101a50'));
      }
      for (const [x, y, r] of [[5, 5, 2], [26, 4, 2.5], [22, 14, 1.5], [9, 16, 1.5]]) { P.glow(x, y, r * 3, '#fff0a0', 0.8); P.disc(x, y, r, '#fff6b0'); }
      P.glow(28, 20, 5, '#ffe060', 0.8); P.disc(28, 20, 2.5, '#ffe060');
      P.ridge(x => 26 + Math.sin(x * 0.4) * 1.5, '#1a2a2a');
      for (let y = 6; y < 32; y++) { const hw = Math.min((y - 6) * 0.2, 2.5); P.rect(Math.round(5 - hw), y, Math.round(hw * 2) + 1, 1, y & 1 ? '#10301a' : '#1a4020'); }
      for (const x of [14, 19, 23]) { P.rect(x, 26, 3, 2, '#2a2a3a'); P.set(x + 1, 26, C('#ffd060')); }
    }],
    ['Cherry Blossom', 2, 2, P => {
      P.grad(['#ffd8e8', '#fff4f0'], 0, 32, 5);
      P.ridge(x => 26 - Math.sin(x * 0.1) * 2, '#8ac070');
      P.line(8, 31, 12, 16, '#4a2a2a'); P.line(9, 31, 13, 16, '#4a2a2a'); P.line(12, 18, 20, 11, '#4a2a2a'); P.line(12, 19, 6, 12, '#4a2a2a'); P.line(15, 16, 16, 6, '#4a2a2a');
      for (let i = 0; i < 260; i++) { const a = P.r() * 6.283, r = Math.sqrt(P.r()) * 10; const x = 13 + Math.cos(a) * r * 1.3, y = 10 + Math.sin(a) * r * 0.75; P.set(x, y, C(['#ff9ac0', '#ffc0d8', '#f070a0', '#ffe0ec'][i & 3])); }
      for (let i = 0; i < 16; i++) P.set(P.r() * 32, 18 + P.r() * 14, C('#ff9ac0'));
    }],
    ['Composition', 2, 2, P => { // Mondrian-style
      P.rect(0, 0, 32, 32, '#f4f0e4');
      P.rect(0, 0, 13, 13, '#d8302a'); P.rect(24, 22, 8, 10, '#2a4ab0'); P.rect(0, 26, 6, 6, '#f0c828'); P.rect(26, 0, 6, 6, '#f0c828');
      for (const x of [13, 24, 6]) P.rect(x, x === 6 ? 13 : 0, 2, 32, '#111');
      for (const y of [13, 22, 26]) P.rect(y === 26 ? 0 : 0, y, y === 26 ? 7 : 32, 2, '#111'); P.rect(15, 6, 17, 2, '#111');
    }],
    ['Skeleton Archer', 2, 2, P => {
      P.grad(['#20283a', '#4a4a5a'], 0, 32, 5);
      P.rect(0, 27, 32, 5, '#3a3a3a');
      P.rect(12, 3, 8, 8, '#d8d8d0'); P.rect(13, 6, 2, 2, '#202020'); P.rect(17, 6, 2, 2, '#202020'); P.rect(14, 9, 4, 1, '#505050');
      P.rect(15, 11, 2, 9, '#c0c0b8'); for (let y = 12; y < 18; y += 2) P.rect(12, y, 8, 1, '#c0c0b8');
      P.rect(14, 20, 1, 7, '#c0c0b8'); P.rect(17, 20, 1, 7, '#c0c0b8'); P.rect(10, 12, 1, 8, '#c0c0b8'); P.rect(21, 12, 1, 6, '#c0c0b8');
      for (let y = 6; y < 22; y++) P.set(24 + Math.round(3 * Math.sin((y - 6) / 16 * Math.PI)), y, C('#8a5a2a')); P.line(24, 6, 24, 21, '#e0e0e0'); P.line(21, 14, 30, 14, '#b0b0a0');
    }],
    ['Sunflower Field', 4, 2, P => {
      P.grad(['#3a7ae0', '#9ad0ff', '#fff0c0'], 0, 14, 6);
      P.disc(50, 6, 3, '#fffbe0'); P.glow(50, 6, 9, '#fff4b0', 0.45);
      P.rect(8, 4, 10, 2, '#fff'); P.rect(10, 3, 5, 1, '#fff'); P.rect(30, 7, 8, 1, '#f4faff');
      P.ridge(x => 13 + Math.sin(x * 0.08) * 1.5, '#5aa040');
      for (let row = 0; row < 3; row++) for (let x = (row * 3) % 7; x < 64; x += 6 + row) {
        const y = 12 + row * 6 + (hash2(x, row, 2) * 2 | 0), s = row === 2 ? 2 : 1;
        P.rect(x + s, y + 2 * s, 1, 16, '#2f7a2a'); P.set(x + s + 1, y + 4 * s, C('#4aa03a'));
        P.sprite(x, y, ['.y.', 'ybb', '.y.'].map(r => r), { y: '#ffc820', b: '#6a3a10' }, s);
        P.set(x - 1 + s, y + s, C('#ffd840')); P.set(x + 3 * s, y + s, C('#ffd840'));
      }
    }],
    ['Storm at Sea', 4, 2, P => {
      P.grad(['#1a2028', '#3a4858', '#6a7888'], 0, 16, 6);
      for (let y = 0; y < 14; y++) for (let x = 0; x < 64; x++) if (P.noise(x, y * 2, 0.12, 8) > 0.55) P.set(x, y, mix(P.get(x, y), C('#9aa8b8'), 0.4));
      P.line(44, 0, 41, 5, '#fff8c0'); P.line(41, 5, 45, 7, '#fff8c0'); P.line(45, 7, 42, 13, '#fff8c0'); P.glow(43, 6, 7, '#c0d0ff', 0.4);
      for (let x = 0; x < 64; x++) { const top = 16 + Math.sin(x * 0.25) * 2 + Math.sin(x * 0.07) * 3; for (let y = Math.round(top); y < 32; y++) P.set(x, y, C(y - top < 1.5 ? '#e0f0f4' : (x + y) % 7 === 0 ? '#3a6a7a' : '#1f4a5a')); }
      P.rect(18, 12, 12, 3, '#4a2a18'); P.rect(20, 15, 8, 1, '#4a2a18'); P.rect(23, 3, 1, 9, '#2a1a10'); P.rect(19, 5, 4, 6, '#e8e0c8'); P.rect(24, 4, 3, 6, '#e8e0c8');
    }],
    ['Aurora', 4, 2, P => {
      P.grad(['#02040f', '#0a1a3a', '#10304a'], 0, 22, 6); P.stars(40, 16);
      for (let x = 0; x < 64; x++) {
        const c = 7 + Math.sin(x * 0.12) * 4 + Math.sin(x * 0.31) * 1.5;
        for (let y = 0; y < 22; y++) { const d = y - c; if (d > -1 && d < 9) { const t = 1 - d / 9; if (t * 0.9 > bay(x, y) * 0.9 + 0.1) P.set(x, y, mix(P.get(x, y), mix(C('#40ffa0'), C('#a060ff'), Math.max(0, -d + 1) * 0.3 + (x % 17) / 60), t * 0.8)); } }
      }
      mountains(P, 26, 8, 0.1, 4, '#1a2a3a', '#c0d8f0', '#0a1420', 0.4);
      P.rect(0, 26, 64, 6, '#dce8f4'); for (let x = 0; x < 64; x += 7) P.set(x + 3, 27, C('#a8bcd0'));
      for (const x of [8, 16, 50, 57]) for (let y = 18; y < 27; y++) { const hw = (y - 18) * 0.3; P.rect(Math.round(x - hw), y, Math.round(hw * 2) + 1, 1, '#0a2018'); }
    }],
    ['Mountain Lake', 4, 3, P => {
      P.grad(['#3a78d8', '#8ac0f0', '#e0f0ff'], 0, 26, 7);
      P.rect(10, 6, 9, 2, '#fff'); P.rect(12, 5, 4, 1, '#fff'); P.rect(40, 10, 12, 2, '#f4faff'); P.rect(43, 9, 5, 1, '#f4faff');
      mountains(P, 30, 18, 0.07, 21, '#7a808a', '#ffffff', '#4a5060', 0.45);
      P.ridge(x => 29 + P.noise(x, 3, 0.25, 6) * 4, (x, y) => C((x * 7 + y * 3) % 5 === 0 ? '#1a4a2a' : '#2a6a3a'), 34);
      water(P, 34, '#5a90c0', '#1a3a6a');
      for (let y = 34; y < 44; y++) for (let x = 0; x < 64; x++) { const src = P.get(x, 33 - (y - 34) * 1.4); if ((y & 1) === 0) P.set(x, y, mix(P.get(x, y), src, 0.45)); }
      P.ridge(x => 44 + Math.sin(x * 0.2) * 1, '#6a8a3a'); flower(P, 6, 42, '#ff5a6a'); flower(P, 52, 43, '#ffd84a');
      P.rect(30, 35, 7, 2, '#6a4a2a'); P.rect(32, 33, 1, 2, '#6a4a2a');
    }],
    ['Village at Dusk', 4, 3, P => {
      P.grad(['#1a1a4a', '#6a3a7a', '#ff8a5a', '#ffd08a'], 0, 36, 8);
      P.disc(12, 30, 5, '#fff0b0'); P.glow(12, 30, 14, '#ffb070', 0.5); P.stars(18, 14);
      P.ridge(x => 30 + Math.sin(x * 0.07 + 2) * 3, '#3a2a4a');
      P.ridge(x => 38 + Math.sin(x * 0.12) * 1.5, '#2a3a2a');
      for (const [x, w, h] of [[8, 10, 8], [24, 8, 11], [38, 12, 7], [52, 8, 9]]) {
        const b = 40 - h; P.rect(x, b, w, h + 2, '#7a5a3a'); for (let j = 0; j < w / 2 + 1; j++) P.rect(x - 1 + j, b - j, w + 2 - j * 2, 1, '#5a2a2a');
        P.rect(x + 2, b + 3, 2, 2, '#ffd060'); P.glow(x + 3, b + 4, 4, '#ffc040', 0.5); P.rect(x + w - 4, b + h - 3, 2, 5, '#3a2a1a');
      }
      P.rect(0, 42, 64, 6, '#2a3a24'); P.rect(0, 43, 64, 1, '#4a4030');
    }],
    ['Great Wave', 4, 4, P => {
      P.grad(['#e8dcc0', '#f4ecd8'], 0, 64, 4);
      P.disc(46, 36, 4, '#ffffff'); P.ridge(x => 44 - Math.max(0, 8 - Math.abs(x - 46)) * 0.9, '#6a7a9a', 46); P.ridge(x => 44 - Math.max(0, 5 - Math.abs(x - 46)) * 0.9, '#f4f4f4', 42);
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        const cx = 24, cy = 26, dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        const inCurl = r < 20 && r > 9 && !(a > -0.3 && a < 1.9) ;
        const body = y > 36 + Math.sin(x * 0.18) * 3 - (x < 40 ? (40 - x) * 0.25 : 0);
        if (inCurl || body) { const band = Math.floor((r + (body ? y * 0.3 : 0)) / 2.5) % 3; P.set(x, y, C(['#1a3a78', '#2a5aa8', '#3a78c0'][band])); }
        if (inCurl && r > 17.5) P.set(x, y, C(hash2(x, y, 4) < 0.5 ? '#ffffff' : '#d8e8f4'));
      }
      for (let i = 0; i < 40; i++) { const a = -0.3 - P.r() * 1.2, r = 20 + P.r() * 4; P.set(24 + Math.cos(a) * r, 26 + Math.sin(a) * r, C('#ffffff')); }
      P.rect(6, 50, 16, 2, '#c8a870'); P.rect(8, 48, 12, 2, '#b89860');
    }],
    ['Volcano', 4, 4, P => {
      P.grad(['#1a0a10', '#5a1a1a', '#c8402a', '#ff9a4a'], 0, 40, 7);
      for (let y = 0; y < 30; y++) for (let x = 0; x < 64; x++) if (P.noise(x, y, 0.1, 13) > 0.58 + Math.abs(x - 32) / 120) P.set(x, y, mix(P.get(x, y), C('#3a2a2a'), 0.7));
      P.ridge(x => 22 + Math.max(0, Math.abs(x - 32) - 5) * 0.9 + P.noise(x, 0, 0.3, 2) * 2, (x, y, d) => C(d < 2 ? '#5a2a20' : (x + y) % 5 === 0 ? '#2a1a1a' : '#3a2424'), 64);
      P.glow(32, 22, 14, '#ffb040', 0.7); P.rect(28, 21, 9, 2, '#ffe060');
      for (let y = 23; y < 60; y++) { const x = 32 + Math.sin(y * 0.2) * 3 + (y - 23) * 0.35; P.rect(Math.round(x) - 1, y, 2 + (y > 40 ? 1 : 0), 1, y & 2 ? '#ff7a20' : '#ffc040'); }
      for (let i = 0; i < 18; i++) { const x = 32 + (P.r() - 0.5) * 20, y = 4 + P.r() * 16; P.set(x, y, C('#ffd060')); }
      P.rect(0, 58, 64, 6, '#1a1010');
    }],
    ['Koi Pond', 4, 4, P => {
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const n = P.noise(x, y, 0.08, 17); P.set(x, y, C(n > 0.62 ? '#3a8a8a' : n > 0.48 ? '#1f6a78' : '#15506a')); }
      for (let i = 0; i < 30; i++) { const x = P.r() * 64, y = P.r() * 64; P.set(x, y, C('#8ad0d0')); }
      const koi = (x, y, dx, col, spot) => { for (let i = 0; i < 9; i++) { const w = i < 2 ? 1 : i < 6 ? 2 : 1; P.rect(x + dx * i, y - (w >> 1), 1, w + 1, i === 5 ? spot : col); } P.rect(x + dx * 9, y - 1, 1, 3, col); P.set(x + dx, y, C('#101010')); };
      koi(14, 20, 1, '#ff7a2a', '#ffffff'); koi(44, 38, -1, '#ffffff', '#e03a2a'); koi(26, 48, 1, '#ffb020', '#ff5a1a');
      for (const [x, y, r] of [[48, 14, 6], [12, 44, 5], [36, 24, 4]]) { P.disc(x, y, r, '#3a8a3a'); P.disc(x, y, r - 1.5, '#4aa04a'); P.line(x, y, x + r, y - 1, '#2a6a2a'); }
      P.disc(47, 13, 1.5, '#ffb0d0'); P.set(47, 13, C('#ffe070')); P.disc(12, 43, 1.5, '#ffffff');
    }],
  ];

  // frame: dark outer border, lighter bevel, subtle vignette
  function frame(P, big) {
    const outer = C('#4a2d14'), inner = C('#9a6a34'), hi = C('#c89a5a');
    for (let y = 0; y < P.H; y++) for (let x = 0; x < P.W; x++) {
      const e = Math.min(x, y, P.W - 1 - x, P.H - 1 - y);
      if (e === 0) P.set(x, y, outer);
      else if (big && e === 1) P.set(x, y, (x === 1 || y === 1) ? hi : inner);
      else if (e === (big ? 2 : 1)) P.set(x, y, shade(P.get(x, y), 0.8));
    }
  }
  const ART = ARTS.map(([name, w, h, fn], i) => {
    const P = makeP(w * 16, h * 16, i + 1);
    try { fn(P); } catch (e) { console.warn('painting', name, e); }
    frame(P, w * h > 1);
    const cv = document.createElement('canvas'); cv.width = P.W; cv.height = P.H;
    cv.getContext('2d').putImageData(new ImageData(P.d, P.W, P.H), 0, 0);
    const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    return { name, w, h, cv, tex };
  });

  // ================= ITEM + RECIPE =================
  tile('painting', (x, y) => {
    const e = Math.min(x - 1, y - 2, 14 - x, 13 - y);
    if (x < 1 || x > 14 || y < 2 || y > 13) return CLEAR;
    if (e === 0) return [90, 56, 26];
    if (e === 1) return [168, 118, 60];
    if (y < 7) return y < 4 ? [110, 170, 240] : [170, 210, 250];
    if (y < 10) return (x + y * 2) % 7 < 3 && y === 7 ? [240, 240, 250] : x > 8 ? [110, 120, 140] : [90, 170, 70];
    return [70, 140, 60];
  });
  { // little sun
    const i = TILE.painting, tx = tileX(i), ty = tileY(i); ac.fillStyle = '#ffe070'; ac.fillRect(tx + 10, ty + 4, 2, 2);
    ac.fillStyle = '#e8eef8'; ac.fillRect(tx + 8, ty + 7, 2, 1); ac.fillRect(tx + 9, ty + 6, 1, 1);
  }
  item('painting', 'Painting');
  shaped(['SSS', 'SWS', 'SSS'], { S: 'stick', W: 'wool' }, 'painting');

  // ================= MESHES =================
  const woodTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 16; const g = cv.getContext('2d');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const f = 0.8 + hash2(x >> 2, y, 3) * 0.2; g.fillStyle = `rgb(${120 * f | 0},${80 * f | 0},${40 * f | 0})`; g.fillRect(x, y, 1, 1); }
    const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t;
  })();
  const D = 1 / 16;
  const list = []; // {data, mesh, cells:Set(front keys), backs:Set(back keys)}
  const key = (x, y, z) => x + ',' + y + ',' + z;
  // wall basis for a face normal (nx,0,nz): right = (nz,0,-nx) in world space (matches mesh rotation)
  const rightOf = (nx, nz) => [nz, -nx];
  function cellsOf(d) {
    const a = ART[d.a], [rx, rz] = rightOf(d.nx, d.nz), backs = [], fronts = [];
    for (let i = 0; i < a.w; i++) for (let j = 0; j < a.h; j++) {
      const bx = d.x + rx * i, by = d.y + j, bz = d.z + rz * i;
      backs.push([bx, by, bz]); fronts.push([bx + d.nx, by, bz + d.nz]);
    }
    return { backs, fronts };
  }
  function build(d) {
    const a = ART[d.a]; if (!a) return null;
    const artMat = entMat(a.tex), woodMat = entMat(woodTex);
    const geo = new THREE.BoxGeometry(a.w, a.h, D);
    // edges use a thin strip of wood
    const mesh = new THREE.Mesh(geo, [woodMat, woodMat, woodMat, woodMat, artMat, woodMat]);
    const [rx, rz] = rightOf(d.nx, d.nz);
    // centre: back-cell origin + half block, shifted along the wall to the rect centre, pushed to the wall face
    const cx = d.x + 0.5 + rx * (a.w - 1) / 2 + d.nx * (0.5 + D / 2);
    const cz = d.z + 0.5 + rz * (a.w - 1) / 2 + d.nz * (0.5 + D / 2);
    const cy = d.y + a.h / 2;
    mesh.position.set(cx, cy, cz);
    mesh.rotation.y = Math.atan2(d.nx, d.nz);
    mesh.castShadow = false;
    scene.add(mesh);
    const { backs, fronts } = cellsOf(d);
    const e = { data: d, mesh, backs: new Set(backs.map(p => key(...p))), cells: new Set(fronts.map(p => key(...p))),
      box: { min: [cx - (Math.abs(rx) * a.w + Math.abs(d.nx) * D) / 2, cy - a.h / 2, cz - (Math.abs(rz) * a.w + Math.abs(d.nz) * D) / 2],
             max: [cx + (Math.abs(rx) * a.w + Math.abs(d.nx) * D) / 2, cy + a.h / 2, cz + (Math.abs(rz) * a.w + Math.abs(d.nz) * D) / 2] },
      lp: [cx + d.nx * 0.3, cy, cz + d.nz * 0.3], lt: 0 };
    relight(e);
    list.push(e);
    return e;
  }
  function relight(e) {
    const [x, y, z] = e.lp;
    const [s, b] = entLight(x, y, z);
    setEntLight(e.mesh, s, b);
  }
  function disposeAll() {
    for (const e of list) { scene.remove(e.mesh); e.mesh.geometry.dispose(); for (const m of e.mesh.material) m.dispose(); }
    list.length = 0;
  }
  function rebuildAll() {
    disposeAll();
    if (!world) return;
    world.paintings ||= [];
    for (const d of world.paintings) build(d);
  }
  function occupied(k) { for (const e of list) if (e.cells.has(k)) return true; return false; }
  function remove(e, drop) {
    const i = list.indexOf(e); if (i < 0) return;
    list.splice(i, 1); scene.remove(e.mesh); e.mesh.geometry.dispose(); for (const m of e.mesh.material) m.dispose();
    const wi = world.paintings.indexOf(e.data); if (wi >= 0) world.paintings.splice(wi, 1);
    const [x, y, z] = e.mesh.position.toArray();
    if (drop && world.mode === 'survival') dropItem(stack(ITN.painting, 1), x, y - 0.3, z, true);
    if (typeof burstColor === 'function') burstColor(x - 0.5, y - 0.5, z - 0.5, 0x8a5a2c, 6);
    if (typeof snd === 'function') snd(700, 0.12, 0.45);
    saveWorld();
  }

  // ================= PLACEMENT =================
  function fits(d) {
    const { backs, fronts } = cellsOf(d);
    for (const [x, y, z] of backs) if (!isSolid(getBlock(x, y, z))) return false;
    for (const [x, y, z] of fronts) if (getBlock(x, y, z) !== 0 || occupied(key(x, y, z))) return false;
    return true;
  }
  function tryPlace(h) {
    const nx = h.face[0], nz = h.face[2];
    if (h.face[1] !== 0 || (nx === 0 && nz === 0)) return false;
    const [rx, rz] = rightOf(nx, nz);
    const best = []; let bestArea = 0;
    ART.forEach((a, ai) => {
      const area = a.w * a.h; if (area < bestArea) return;
      // centred offset first, then any other offset that still covers the clicked block
      const ox0 = -Math.floor((a.w - 1) / 2), oy0 = -Math.floor((a.h - 1) / 2);
      const offs = [[ox0, oy0]];
      for (let ox = 0; ox > -a.w; ox--) for (let oy = 0; oy > -a.h; oy--) if (ox !== ox0 || oy !== oy0) offs.push([ox, oy]);
      for (const [ox, oy] of offs) {
        const d = { x: h.x + rx * ox, y: h.y + oy, z: h.z + rz * ox, nx, nz, a: ai };
        if (fits(d)) { if (area > bestArea) { bestArea = area; best.length = 0; } best.push(d); break; }
      }
    });
    if (!best.length) return false;
    const d = best[Math.floor(Math.random() * best.length)];
    world.paintings ||= [];
    world.paintings.push(d);
    build(d);
    if (typeof snd === 'function') snd(500, 0.12, 0.45);
    saveWorld();
    return true;
  }

  // ================= RAYCAST =================
  function rayHit(o, dir, maxT) {
    let best = null;
    for (const e of list) {
      const { min, max } = e.box; let t0 = 0, t1 = maxT, ok = true;
      for (let k = 0; k < 3 && ok; k++) {
        const oo = [o.x, o.y, o.z][k], dd = [dir.x, dir.y, dir.z][k];
        if (Math.abs(dd) < 1e-9) { if (oo < min[k] || oo > max[k]) ok = false; continue; }
        let a = (min[k] - oo) / dd, b = (max[k] - oo) / dd; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) ok = false;
      }
      if (ok && (!best || t0 < best.t)) best = { e, t: t0 };
    }
    return best;
  }

  // ================= HOOKS =================
  const _useItem = useItem;
  useItem = function () {
    const s = held();
    if (s && s.id === ITN.painting && !(typeof screen !== 'undefined' && screen)) {
      const h = raycast();
      if (h && !(B[h.id].use && !player.sneak)) {
        swingT = 1;
        if (tryPlace(h) && world.mode === 'survival') consumeHeld();
        hudDirty = true;
        return;
      }
    }
    return _useItem.apply(this, arguments);
  };
  const _attack = attack;
  attack = function () {
    if (list.length) {
      const o = camera.position, dir = lookDir(), bh = raycast(), ph = rayHit(o, dir, 5);
      const mh = typeof raycastMobs === 'function' ? raycastMobs(o, dir, 3.5) : null;
      if (ph && (!bh || ph.t <= bh.t + 0.05) && (!mh || ph.t < mh.t)) {
        attackCD = 0.35; swingT = 1; actionCD = 0.35;
        if (typeof mouse !== 'undefined') mouse.left = false; // don't keep mining the wall behind it
        remove(ph.e, true);
        return true;
      }
    }
    return _attack.apply(this, arguments);
  };
  // hook setBlock itself (not onBlockChange): explosions, falling columns and LAN bulk edits use quiet setBlock
  const _sb = setBlock;
  setBlock = function (x, y, z, id) {
    const r = _sb.apply(this, arguments);
    if (r && list.length) {
      const k = key(x, y, z);
      for (const e of [...list]) {
        if ((e.backs.has(k) && !isSolid(id)) || (e.cells.has(k) && id !== 0)) remove(e, true);
      }
    }
    return r;
  };
  const _clear = clearWorldObjects;
  clearWorldObjects = function () { disposeAll(); return _clear.apply(this, arguments); };
  const _start = startGame;
  startGame = function () { const r = _start.apply(this, arguments); rebuildAll(); return r; };
  // periodic relight (day/night, torches)
  const _up = updatePlayer; let lightT = 0;
  updatePlayer = function (dt) {
    const r = _up.apply(this, arguments);
    if ((lightT -= dt || 0) <= 0) { lightT = 0.25; for (const e of list) relight(e); }
    return r;
  };

  return { ART, list, tryPlace, remove, rebuildAll, rayHit, fits };
})();

// ================= FIRE + CAMPFIRES =================
// (lives here so no new <script> tag is needed; decor.js loads after dimension.js, and new items must be appended after 'painting')
// - fire block (data.js 'fire'): tick-scheduled cells in FQ, Minecraft-style spread to flammable blocks (data.js d.flam =
//   [encouragement, flammability]), burns them away, burns out without fuel, rain / water put it out. /gamerule doFireTick.
//   LAN: only the world authority simulates (same rule as flowing water); its block edits sync like any other.
// - flint (10% from gravel) + iron ingot -> flint and steel: lights fire on the clicked face, relights unlit campfires.
// - campfire: smoke + crackle, hurts when stood in; water bucket / shovel puts it out (campfire_out).
// - entities standing in fire catch fire for a few seconds (damage over time, water / rain put it out).
const FIRE = (() => {
  item('flint', 'Flint');
  shapeless(['iron_ingot', 'flint'], 'flint_and_steel');
  const F = BL.fire, CF = BL.campfire, CFO = BL.campfire_out;
  const FQ = new Map(), fk = (x, y, z) => x + ',' + y + ',' + z;
  const N6 = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
  const simOn = () => typeof waterSimOn === 'function' ? waterSimOn() : true;
  const loaded = (x, z) => chunks.has(ck(x >> 4, z >> 4));
  const flam = id => id ? B[id].flam : null;
  const infini = id => id === BL.netherrack || id === BL.magma_block;
  function track(x, y, z) { if (FQ.size < 4000) FQ.set(fk(x, y, z), { x, y, z, age: 0, life: 2 + Math.random() * 5 }); }
  function fuelNear(x, y, z) { let m = 0; for (const [dx, dy, dz] of N6) { const f = flam(getBlock(x + dx, y + dy, z + dz)); if (f && f[0] > m) m = f[0]; } return m; }
  const canBurnIn = id => !id || (B[id].replace && !B[id].liquid && id !== F);
  // light a fire in an empty cell (needs something to sit on or something flammable beside it)
  function ignite(x, y, z) {
    if (y < 0 || y >= CH || !loaded(x, z)) return false;
    const cur = getBlock(x, y, z); if (!canBurnIn(cur)) return false;
    if (isWater(getBlock(x, y + 1, z))) return false;
    if (!supportsTop(getBlock(x, y - 1, z)) && !fuelNear(x, y, z)) return false;
    setBlock(x, y, z, F); return true;
  }
  const exposedRain = (x, y, z) => !currentDim && WEATHER.rain > 0.3 && skyAt(x, y + 1, z);
  function sizzle(x, y, z) { if (typeof smokePuff === 'function') smokePuff(x + 0.5, y + 0.4, z + 0.5, 0x9a9a9a, 0.35, 1.4, 2.2, new THREE.Vector3(0, 0.8, 0)); }
  function fireUpdate(e, dt) {
    const { x, y, z } = e;
    if (!loaded(x, z) || getBlock(x, y, z) !== F) return false;
    e.age += dt;
    if (exposedRain(x, y, z) && Math.random() < 0.25) { setBlock(x, y, z, 0); sizzle(x, y, z); return false; }
    if (!gameRule('doFireTick')) return true;
    const below = getBlock(x, y - 1, z), fuel = fuelNear(x, y, z);
    if (!infini(below)) {
      if (!fuel && (!supportsTop(below) || e.age > e.life)) { setBlock(x, y, z, 0); return false; }
      if (fuel && e.age > e.life * 6 && Math.random() < 0.05) { setBlock(x, y, z, 0); return false; }
    }
    const k = dt / 1.75;                                               // Minecraft rolls once per ~1.75 s fire tick
    for (const [dx, dy, dz] of N6) {                                   // burn neighbours away
      const nx = x + dx, ny = y + dy, nz = z + dz, n = getBlock(nx, ny, nz), f = flam(n);
      if (!f || Math.random() >= f[1] / 300 * k * (exposedRain(nx, ny, nz) ? 0.3 : 1)) continue;
      if (n === BL.tnt && typeof explode === 'function') { setBlock(nx, ny, nz, 0); const g = worldGen; setTimeout(() => { if (playing && g === worldGen) explode(nx, ny, nz, 3); }, 1200); continue; }
      delete world.containers?.[contKey(nx, ny, nz)];
      setBlock(nx, ny, nz, Math.random() < 0.55 && !isWater(getBlock(nx, ny + 1, nz)) ? F : 0);
      if (typeof popUnsupported === 'function') popUnsupported(nx, ny, nz, true);
    }
    for (let t = 0; t < 2; t++) {                                      // spread into nearby air next to fuel (more readily upward)
      const dx = (Math.random() * 3 | 0) - 1, dz = (Math.random() * 3 | 0) - 1, dy = (Math.random() * 4 | 0) - 1;
      if (!dx && !dy && !dz) continue;
      const nx = x + dx, ny = y + dy, nz = z + dz;
      if (!canBurnIn(getBlock(nx, ny, nz)) || exposedRain(nx, ny, nz)) continue;
      const enc = fuelNear(nx, ny, nz);
      if (enc && Math.random() < enc / 100 * (dy > 0 ? 1 : 0.5) * k * 4) ignite(nx, ny, nz);
    }
    return true;
  }
  let tickT = 0, lavaT = 0, rr = [];
  function tick(dt) {
    if ((tickT += dt) < 0.25) return; const step = tickT; tickT = 0;
    if (!simOn()) { FQ.clear(); return; }
    let n = 0;
    for (const [k, e] of FQ) { if (!fireUpdate(e, step)) FQ.delete(k); if (++n > 800) break; }
    // lava sets flammables near it alight now and then
    if ((lavaT += step) > 0.5 && gameRule('doFireTick')) {
      lavaT = 0; const p = player.pos;
      for (let i = 0; i < 40; i++) {
        const x = Math.floor(p.x + (Math.random() - 0.5) * 24), y = Math.floor(p.y + (Math.random() - 0.5) * 16), z = Math.floor(p.z + (Math.random() - 0.5) * 24);
        if (getBlock(x, y, z) !== BL.lava || Math.random() > 0.3) continue;
        const tx = x + (Math.random() * 3 | 0) - 1, ty = y + 1 + (Math.random() * 2 | 0), tz = z + (Math.random() * 3 | 0) - 1;
        if (!getBlock(tx, ty, tz) && fuelNear(tx, ty, tz)) ignite(tx, ty, tz);
      }
    }
  }
  // every change to a fire cell (local, remote or a quiet batch edit) goes through waterNotify
  const _wn = waterNotify;
  waterNotify = function (x, y, z, old, id) { if (id === F) track(x, y, z); return _wn.apply(this, arguments); };
  // fires saved in the world are re-scheduled when their chunk loads (fire only ever exists as an edit)
  const _ocg = onChunkGenerated;
  onChunkGenerated = function (c) {
    const r = _ocg.apply(this, arguments), ed = curEdits()[c.cx + ',' + c.cz];
    if (ed) for (const k in ed) if (ed[k] === F) { const i = +k, y = Math.floor(i / (CS * CS)), z = Math.floor(i / CS) % CS, x = i % CS; track(c.cx * CS + x, y, c.cz * CS + z); }
    return r;
  };
  const _clear = clearWorldObjects;
  clearWorldObjects = function () { FQ.clear(); return _clear.apply(this, arguments); };

  // ---- flint and steel / campfire use ----
  const _use = useItem;
  useItem = function () {
    const s = held();
    if (!s || !playing || player.dead) return _use.apply(this, arguments);
    const h = raycast();
    if (h && s.id === ITN.flint_and_steel) {
      const hb = B[h.id], x = hb.replace ? h.x : h.x + h.face[0], y = hb.replace ? h.y : h.y + h.face[1], z = hb.replace ? h.z : h.z + h.face[2];
      const strike = () => { swingT = 1; snd(2600, 0.06, 0.35); setTimeout(() => snd(900, 0.25, 0.25), 60); damageHeld(); };
      if (h.id === CFO) { setBlock(h.x, h.y, h.z, CF); strike(); return; }
      if (h.id === BL.tnt && typeof explode === 'function') { setBlock(h.x, h.y, h.z, 0); strike(); chat('§6Hsssss...'); const g = worldGen; setTimeout(() => { if (playing && g === worldGen) explode(h.x, h.y, h.z, 3); }, 1600); return; }
      if (typeof tryIgnitePortal === 'function' && tryIgnitePortal(x, y, z)) { strike(); chat('§5The portal flickers to life'); return; }
      if (ignite(x, y, z)) { strike(); return; }
      return _use.apply(this, arguments);
    }
    if (h && h.id === CF && !player.sneak && (isWaterBucket(s.id) || toolOf(s)?.type === 'shovel')) {
      setBlock(h.x, h.y, h.z, CFO); swingT = 1; snd(5000, 0.35, 0.25); sizzle(h.x, h.y, h.z);
      if (isWaterBucket(s.id)) { if (world.mode === 'survival') { inv.slots[sel] = { id: ITN.bucket, count: 1 }; hudDirty = true; } }
      else damageHeld();
      return;
    }
    return _use.apply(this, arguments);
  };

  // ---- entities in fire ----
  const hot = id => id === F || id === CF;
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;z-index:2;background:linear-gradient(to top,rgba(255,150,30,.75),rgba(255,70,0,.35) 22%,rgba(255,40,0,0) 48%)';
  (document.getElementById('hurt') || document.body).insertAdjacentElement('beforebegin', ov);
  player.fireT = 0; let pBurnT = 0;
  function playerFire(dt) {
    const p = player.pos;
    if (!player.dead && playing && boxHits(p.x, p.y + 0.05, p.z, PW, 1, hot)) {
      const inFire = boxHits(p.x, p.y + 0.05, p.z, PW, 1, id => id === F);
      if (world.mode !== 'creative') { if (inFire) player.fireT = Math.max(player.fireT, 4); hurtPlayer(1, undefined, undefined, 'fire'); }
    }
    if (player.fireT > 0) {
      player.fireT -= dt;
      if (player.inWater || exposedRain(Math.floor(p.x), Math.floor(p.y + 1), Math.floor(p.z)) || world.mode === 'creative' || player.dead) { if (player.inWater) sizzle(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)); player.fireT = 0; }
      if ((pBurnT -= dt) <= 0) { pBurnT = 1; player.hurtCD = 0; hurtPlayer(1, undefined, undefined, 'fire'); }
      if (Math.random() < dt * 14) burstColor(p.x - 0.5 + (Math.random() - 0.5) * 0.6, p.y + Math.random() * 1.6 - 0.5, p.z - 0.5 + (Math.random() - 0.5) * 0.6, Math.random() < 0.5 ? 0xff9020 : 0xffd040, 1);
    }
    const on = player.fireT > 0 && viewMode === 0;
    ov.style.opacity = on ? (0.65 + 0.35 * Math.sin(performance.now() / 70) * Math.sin(performance.now() / 113)).toFixed(2) : '0';
  }
  function mobFire(dt) {
    for (const m of mobs) {
      if (m.remote || m.dead) continue;
      const p = m.pos, fx = Math.floor(p.x), fz = Math.floor(p.z);
      const a = getBlock(fx, Math.floor(p.y + 0.1), fz), b = getBlock(fx, Math.floor(p.y + 1), fz);
      if (a === F || b === F) m.fireT = 4;
      else if (a === CF && (m.cfT = (m.cfT || 0) - dt) <= 0) { m.cfT = 0.5; damageMob(m, 1, p.x, p.z); }
      if (!(m.fireT > 0)) continue;
      m.fireT -= dt;
      if (isWater(a) || isWater(b) || exposedRain(fx, Math.floor(p.y + 1), fz)) { m.fireT = 0; continue; }
      if ((m.fireDT = (m.fireDT || 0) - dt) <= 0) { m.fireDT = 1; m.hurt = 0; damageMob(m, 1, p.x, p.z); }
      if (Math.random() < dt * 10) burstColor(p.x - 0.5 + (Math.random() - 0.5) * 0.6, p.y + Math.random() * m.def.h - 0.5, p.z - 0.5 + (Math.random() - 0.5) * 0.6, 0xff8020, 1);
    }
  }

  // ---- mob / other player footsteps ----
  const stepAcc = new WeakMap();
  function otherSteps() {
    const cp = player.pos;
    const one = (o, pos, grounded, size) => {
      if (Math.abs(pos.x - cp.x) > 20 || Math.abs(pos.z - cp.z) > 20 || Math.abs(pos.y - cp.y) > 12) { stepAcc.delete(o); return; }
      let s = stepAcc.get(o); if (!s) { stepAcc.set(o, s = { x: pos.x, z: pos.z, d: 0 }); return; }
      const d = Math.hypot(pos.x - s.x, pos.z - s.z); s.x = pos.x; s.z = pos.z;
      if (!grounded || d > 2) return;
      s.d += d; if (s.d < 1.3 * size) return; s.d = 0;
      footstep(stepGround(pos.x, pos.y, pos.z), pos.x, pos.y, pos.z, 0.55 * Math.min(1.4, size), 1.25 / Math.sqrt(size));
    };
    for (const m of mobs) if (!m.def.fly) one(m, m.pos, m.onGround !== false, Math.max(0.6, m.def.h * 0.6 * (m.scl || 1)));
    if (typeof NET !== 'undefined' && NET.connected && NET.remote) for (const r of NET.remote.values()) if (r.has && r.g && r.g.visible) {
      const below = getBlock(Math.floor(r.pos.x), Math.floor(r.pos.y - 0.2), Math.floor(r.pos.z));
      one(r, r.pos, !!below && !B[below].liquid, r.sneak ? 0.8 : 1);
    }
  }

  // ---- campfire / fire ambience: 3D flames, sparks, smoke, procedural fire sound ----
  B[CF].icon = 'campfire_icon'; B[CFO].icon = 'campfire_out_icon';
  // fires come from the chunk light lists (fire + lit campfire both emit light): cheap to rescan 4x a second out to 48 blocks
  let scanT = 0, near = [], smokeT = 0;
  const FAR = 48, MAXF = 600;
  function scan() {
    near = [];
    const p = camera.position, pcx = Math.floor(p.x) >> 4, pcz = Math.floor(p.z) >> 4;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const c = chunks.get(ck(pcx + dx, pcz + dz)); if (!c || !c.lights) continue;
      for (const l of c.lights) {
        if (l[4] !== F && l[4] !== CF) continue;
        const x = Math.floor(l[0]), y = Math.floor(l[1]), z = Math.floor(l[2]);
        const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y, z + 0.5 - p.z); if (d > FAR) continue;
        near.push([x, y, z, l[4], d]);
      }
    }
    near.sort((a, b) => a[4] - b[4]); if (near.length > MAXF) near.length = MAXF;
  }
  // -- 3D flames: four crossed planes per fire, one instanced draw, noise shader (white-yellow core -> orange -> red tips) --
  const flameGeo = (() => {
    const P = [], U = [], S = [], I = [];
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 4, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5, b = k * 4;
      P.push(-cx, 0, -cz, cx, 0, cz, -cx, 1, -cz, cx, 1, cz); U.push(0, 0, 1, 0, 0, 1, 1, 1); S.push(k, k, k, k);
      I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('aPl', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I);
    return g;
  })();
  const fiPos = new Float32Array(MAXF * 4), fiAttr = new THREE.InstancedBufferAttribute(fiPos, 4);   // x, y, z, kind (0 fire / 1 campfire)
  fiAttr.setUsage(THREE.DynamicDrawUsage); flameGeo.setAttribute('aInst', fiAttr); flameGeo.instanceCount = 0;
  const flameMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `
attribute float aPl; attribute vec4 aInst; uniform float uTime;
varying vec2 vUv; varying float vSeed; varying float vFade; varying float vKind;
void main(){
  vec3 p = position; float kind = aInst.w, seed = fract(sin(dot(aInst.xyz, vec3(12.99, 78.23, 37.71))) * 4375.85) * 50.0 + aPl * 3.7;
  float h = kind > 0.5 ? 1.05 : 1.35, w = kind > 0.5 ? 0.82 : 0.95;
  h *= 0.9 + 0.12 * sin(uTime * 7.0 + seed) + 0.06 * sin(uTime * 13.0 + seed * 2.0);
  p.xz *= w; p.y *= h;
  p.x += sin(uTime * 3.1 + seed + p.y * 3.0) * 0.07 * p.y; p.z += cos(uTime * 2.7 + seed * 1.3 + p.y * 3.0) * 0.07 * p.y;
  vec3 wp = aInst.xyz + vec3(0.5, kind > 0.5 ? 0.08 : 0.0, 0.5) + p;
  vUv = uv; vSeed = seed; vKind = kind;
  vFade = 1.0 - smoothstep(42.0, 48.0, distance(wp, cameraPosition));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,
    fragmentShader: `
uniform float uTime; varying vec2 vUv; varying float vSeed; varying float vFade; varying float vKind;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * 0.55 + vn(p * 2.1 + 3.1) * 0.3 + vn(p * 4.3 + 7.7) * 0.15; }
void main(){
  float x = vUv.x * 2.0 - 1.0, y = vUv.y, t = uTime;
  float n = fbm(vec2(vUv.x * 3.2 + vSeed, y * 2.4 - t * 2.3));
  float n2 = fbm(vec2(vUv.x * 7.0 - vSeed, y * 5.0 - t * 3.6));
  float body = (1.0 - y) * (1.0 - x * x * (1.3 + y * 1.6));
  float f = body * 1.25 + (n * 0.9 + n2 * 0.55 - 0.72) * (0.7 + y * 1.1) - y * 0.15;
  f *= smoothstep(0.0, 0.06, y);
  if (f < 0.03) discard;
  vec3 c = mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.36, 0.04), smoothstep(0.05, 0.3, f));
  c = mix(c, vec3(1.0, 0.72, 0.22), smoothstep(0.3, 0.6, f));
  c = mix(c, vec3(1.0, 0.93, 0.7), smoothstep(0.85, 1.3, f));
  float a = smoothstep(0.03, 0.3, f) * vFade * 0.55;
  gl_FragColor = vec4(c * (0.9 + 0.12 * sin(t * 11.0 + vSeed)), a);
}`,
  });
  const flames = new THREE.Mesh(flameGeo, flameMat); flames.frustumCulled = false; flames.renderOrder = 5; scene.add(flames);
  // -- sparks / embers: one Points cloud, pooled --
  const NS = 240, spP = new Float32Array(NS * 3), spA = new Float32Array(NS), spV = new Float32Array(NS * 3), spL = new Float32Array(NS), spM = new Float32Array(NS);
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spP, 3).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aLife', new THREE.BufferAttribute(spA, 1).setUsage(THREE.DynamicDrawUsage));
  const sparks = new THREE.Points(spGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aLife; varying float vL; void main(){ vL = aLife; vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aLife > 0.0 ? clamp(55.0 / -mv.z, 1.5, 9.0) * (0.5 + 0.5 * aLife) : 0.0; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vL; void main(){ if (vL <= 0.0) discard; float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
      vec3 c = mix(vec3(0.9, 0.15, 0.02), vec3(1.0, 0.8, 0.35), vL); gl_FragColor = vec4(c * (1.0 - d * 1.6), vL); }`,
  }));
  sparks.frustumCulled = false; sparks.renderOrder = 6; scene.add(sparks);
  let spI = 0;
  function spark(x, y, z, camp) {
    const i = spI = (spI + 1) % NS;
    spP[i * 3] = x + 0.5 + (Math.random() - 0.5) * 0.5; spP[i * 3 + 1] = y + 0.3 + Math.random() * 0.4; spP[i * 3 + 2] = z + 0.5 + (Math.random() - 0.5) * 0.5;
    spV[i * 3] = (Math.random() - 0.5) * 0.6; spV[i * 3 + 1] = 1.2 + Math.random() * (camp ? 2.2 : 1.6); spV[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    spM[i] = spL[i] = 0.7 + Math.random() * 1.4; spA[i] = 1;
  }
  function stepSparks(dt, t) {
    for (let i = 0; i < NS; i++) {
      if (spL[i] <= 0) { spA[i] = 0; continue; }
      spL[i] -= dt; const k = i * 3;
      spV[k] += Math.sin(t * 3 + i) * dt * 0.8; spV[k + 2] += Math.cos(t * 2.6 + i * 1.7) * dt * 0.8; spV[k + 1] -= dt * 0.35;
      spP[k] += spV[k] * dt; spP[k + 1] += spV[k + 1] * dt; spP[k + 2] += spV[k + 2] * dt;
      spA[i] = Math.max(0, spL[i] / spM[i]) * (0.6 + 0.4 * Math.sin(t * 25 + i * 7));
    }
    spGeo.attributes.position.needsUpdate = true; spGeo.attributes.aLife.needsUpdate = true;
  }

  // -- procedural fire sound: looped noise roar (rumble + hiss) through a stereo panner, plus scheduled crackles / pops --
  const FS = { ok: false, voices: 0, crackT: 0, lastUpd: 0 };
  function fsInit() {
    if (FS.ok || !AC) return FS.ok;
    try {
      const sr = AC.sampleRate, len = sr * 3, nb = AC.createBuffer(1, len, sr), d = nb.getChannelData(0);
      let b0 = 0, b1 = 0;                                                   // brownish noise, crossfaded loop seam
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.985 * b0 + w * 0.15; b1 = 0.7 * b1 + w * 0.3; d[i] = b0 * 1.6 + b1 * 0.35; }
      const fade = sr * 0.1 | 0; for (let i = 0; i < fade; i++) { const a = i / fade; d[len - fade + i] = d[len - fade + i] * (1 - a) + d[i] * a; }
      const src = AC.createBufferSource(); src.buffer = nb; src.loop = true; src.loopStart = fade / sr; src.loopEnd = 3;
      const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.7;
      const hp = AC.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3200; hp.Q.value = 0.6;
      FS.roar = AC.createGain(); FS.roar.gain.value = 0; FS.hiss = AC.createGain(); FS.hiss.gain.value = 0;
      FS.pan = AC.createStereoPanner ? AC.createStereoPanner() : AC.createGain();
      FS.lp = lp; src.connect(lp).connect(FS.roar).connect(FS.pan); src.connect(hp).connect(FS.hiss).connect(FS.pan);
      FS.pan.connect(AC.destination); src.start();
      FS.cr = [];                                                           // pre-made crackle bursts (varied length / grain)
      for (let k = 0; k < 10; k++) {
        const n = Math.floor(sr * (0.004 + Math.random() * 0.03)), b = AC.createBuffer(1, n, sr), c = b.getChannelData(0), sharp = 2 + Math.random() * 6;
        for (let i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, sharp) * (Math.random() < 0.3 ? 1.6 : 1);
        FS.cr.push(b);
      }
      FS.ok = true;
      setInterval(() => { if (FS.ok && performance.now() - FS.lastUpd > 400) { const t = AC.currentTime; FS.roar.gain.setTargetAtTime(0, t, 0.25); FS.hiss.gain.setTargetAtTime(0, t, 0.25); } }, 250);
    } catch (e) { console.warn('fire audio', e); }
    return FS.ok;
  }
  function crackle(vol, pan, camp) {
    if (FS.voices >= 8 || vol < 0.003) return;
    const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
    s.buffer = FS.cr[Math.random() * FS.cr.length | 0]; s.playbackRate.value = 0.6 + Math.random() * 1.1;
    const pop = Math.random() < (camp ? 0.35 : 0.2);                      // woody low pop vs bright snap
    f.type = 'bandpass'; f.frequency.value = pop ? 500 + Math.random() * 700 : 1800 + Math.random() * 5500; f.Q.value = pop ? 2.5 : 0.8 + Math.random() * 2;
    g.gain.value = vol * (pop ? 1.6 : 1);
    let out = g;
    if (AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan + (Math.random() - 0.5) * 0.3)); g.connect(p); out = p; }
    s.connect(f).connect(g); out.connect(AC.destination);
    FS.voices++; s.onended = () => { FS.voices--; try { out.disconnect(); } catch (e) {} };
    s.start(t);
    if (Math.random() < 0.08 && FS.voices < 8) {                            // occasional sap hiss
      const h = AC.createBufferSource(), hf = AC.createBiquadFilter(), hg = AC.createGain(); h.buffer = FS.cr[0]; h.loop = true;
      hf.type = 'highpass'; hf.frequency.value = 5000; hg.gain.setValueAtTime(0, t); hg.gain.linearRampToValueAtTime(vol * 0.5, t + 0.08); hg.gain.linearRampToValueAtTime(0, t + 0.5 + Math.random() * 0.6);
      h.connect(hf).connect(hg).connect(AC.destination); FS.voices++; h.onended = () => FS.voices--; h.start(t); h.stop(t + 1.2);
    }
  }
  const camR = new THREE.Vector3();
  function sound(dt) {
    if (!AC || !S.volume || !fsInit()) return;
    FS.lastUpd = performance.now();
    camR.setFromMatrixColumn(camera.matrixWorld, 0);
    const cp = camera.position;
    let I = 0, Ic = 0, px = 0;                                              // loudness from every fire within 24 blocks, weighted pan
    for (const [x, y, z, id, d] of near) {
      if (d > 24) break;
      const w = (id === CF ? 0.55 : 1) / (1 + d * d * 0.05); I += w; if (id === CF) Ic += w;
      const dx = x + 0.5 - cp.x, dz = z + 0.5 - cp.z, l = Math.hypot(dx, dz) || 1;
      px += w * (dx * camR.x + dz * camR.z) / l * Math.min(1, l / 2);
    }
    const pan = I > 0 ? Math.max(-1, Math.min(1, px / I)) * 0.8 : 0, campy = I > 0 ? Ic / I : 0, v = S.volume, t = AC.currentTime;
    const roar = Math.min(1, I * 0.35);
    FS.roar.gain.setTargetAtTime(roar * (0.55 - campy * 0.3) * v, t, 0.4);
    FS.hiss.gain.setTargetAtTime(Math.min(1, I * 0.2) * (0.05 - campy * 0.03) * v, t, 0.4);
    FS.lp.frequency.setTargetAtTime(260 + Math.min(1, I * 0.15) * 500, t, 0.5);
    if (FS.pan.pan) FS.pan.pan.setTargetAtTime(pan, t, 0.2);
    if (I > 0.01 && (FS.crackT -= dt) <= 0) {
      FS.crackT = (campy > 0.5 ? 0.09 : 0.04) + Math.random() * Math.random() * (campy > 0.5 ? 0.6 : 0.35) / Math.min(4, 0.6 + I);
      crackle(Math.min(0.5, 0.12 + I * 0.12) * (campy > 0.5 ? 0.7 : 1) * v * (0.3 + Math.random() * 0.9), pan, campy > 0.5);
    }
  }

  function ambience(dt) {
    if ((scanT -= dt) <= 0) { scanT = 0.25; scan(); }
    const t = performance.now() / 1000; flameMat.uniforms.uTime.value = t;
    let n = 0;
    for (const [x, y, z, id] of near) { fiPos[n * 4] = x; fiPos[n * 4 + 1] = y; fiPos[n * 4 + 2] = z; fiPos[n * 4 + 3] = id === CF ? 1 : 0; n++; }
    flameGeo.instanceCount = n; fiAttr.needsUpdate = true; flames.visible = n > 0;
    stepSparks(dt, t); sound(dt);
    if (!near.length) return;
    const smoke = (smokeT -= dt) <= 0; if (smoke) smokeT = 0.18;
    for (const [x, y, z, id, d] of near) {
      if (d > 32) break;
      if (Math.random() < dt * (id === CF ? 2.5 : 1.2) * (d < 16 ? 1 : 0.4)) spark(x, y, z, id === CF);
      if (!smoke || typeof smokePuff !== 'function') continue;
      if (id === CF && Math.random() < 0.7) {
        const sig = getBlock(x, y - 1, z) === BL.hay_block;   // signal fire: taller column
        smokePuff(x + 0.5 + (Math.random() - 0.5) * 0.3, y + 0.9, z + 0.5 + (Math.random() - 0.5) * 0.3, Math.random() < 0.5 ? 0x5c5c5c : 0x7a7a7a, 0.28, sig ? 9 : 4.5, 3.2, new THREE.Vector3((Math.random() - 0.5) * 0.15, sig ? 2.2 : 1.1, (Math.random() - 0.5) * 0.15));
      } else if (id === F && d < 24 && Math.random() < 0.12) smokePuff(x + 0.5, y + 1.1, z + 0.5, 0x3a3a3a, 0.25, 2.2, 2.5, new THREE.Vector3(0, 1, 0));
    }
  }

  const _up = updatePlayer;
  updatePlayer = function (dt) {
    const r = _up.apply(this, arguments);
    try { if (playing && world) { tick(dt || 0); playerFire(dt || 0); mobFire(dt || 0); otherSteps(); ambience(dt || 0); } } catch (e) { console.error('fire', e); }
    return r;
  };
  return { FQ, ignite, track, step: tick, scan: () => near };
})();
