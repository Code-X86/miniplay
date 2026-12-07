'use strict';
// All textures are painted procedurally into a 512x512 atlas of 16x16-pixel tiles (32 tiles per row).
const ATLAS_N = 32 /* tiles per row */, ATLAS_PX = ATLAS_N * 16 /* atlas width/height in px */;
const tileX = t => (t % ATLAS_N) * 16, tileY = t => Math.floor(t / ATLAS_N) * 16; // tile's top-left pixel
const atlas = document.createElement('canvas'); atlas.width = atlas.height = ATLAS_PX;
const ac = atlas.getContext('2d', { willReadFrequently: true });
const TILE = {}, TILE_IM = new Map(); let nextTile = 0;   // one reusable ImageData per tile: animated tiles repaint 6.7x/s
function tile(name, fn, seed) {
  if (!(name in TILE)) { if (nextTile >= ATLAS_N * ATLAS_N) console.error('texture atlas full (' + ATLAS_N * ATLAS_N + ' tiles): ' + name); TILE[name] = nextTile++; }
  const i = TILE[name], im = TILE_IM.get(i) || (() => { const m = ac.createImageData(16, 16); TILE_IM.set(i, m); return m; })(), r = mulberry((seed ?? i) * 7919 + 13);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = fn(x, y, r), o = (y * 16 + x) * 4;
    im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = c.length > 3 ? c[3] : 255;
  }
  if (TEX_ENH && !texPainting) polishTile(im.data);
  ac.putImageData(im, tileX(i), tileY(i));
  return i;
}
// ---------- "Enhanced textures": a shared relief/lighting pass over every block tile ----------
// Treats each tile's luminance as a height map and lights it from the top-left (the same direction the item sprites
// use), adds a touch of local contrast, warm highlights and cool shade. Same 16x16 size and tile indices, so meshing,
// UVs, the path tracer and saves are unaffected. Settings > "Texture detail: Classic" turns it off (applies on reload).
let TEX_ENH = true, texPainting = false;
try { TEX_ENH = (JSON.parse(localStorage.getItem('bc_settings') || '{}').texDetail ?? 'enhanced') !== 'classic'; } catch (e) {}
const POL_L = new Float32Array(256), POL_OUT = new Uint8ClampedArray(1024);   // reused by the animated-tile repaint
function polishTile(d) {
  const L = POL_L; let sum = 0, n = 0;
  for (let p = 0; p < 256; p++) { const o = p * 4; L[p] = d[o] * 0.299 + d[o + 1] * 0.587 + d[o + 2] * 0.114; if (d[o + 3] > 127) { sum += L[p]; n++; } }
  if (!n) return;
  const mean = sum / n;
  const at = (x, y, own) => { const p = (y & 15) * 16 + (x & 15); return d[p * 4 + 3] > 127 ? L[p] : own; };
  const out = POL_OUT;
  const ph1 = (mean * 0.37) % 6.283, ph2 = (mean * 0.61) % 6.283, T = Math.PI / 8;   // tileable low-frequency mottling
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const p = y * 16 + x, o = p * 4; out[o + 3] = d[o + 3];
    if (d[o + 3] <= 127) { out[o] = d[o]; out[o + 1] = d[o + 1]; out[o + 2] = d[o + 2]; continue; }
    const l = L[p];
    const blot = 1 + 0.035 * Math.sin(x * T + ph1) * Math.sin(y * T * 2 + ph2) + 0.02 * Math.sin((x + y) * T * 2 + ph2);
    const lit = (at(x - 1, y - 1, l) * 2 + at(x - 1, y, l) + at(x, y - 1, l)) / 4, shd = (at(x + 1, y + 1, l) * 2 + at(x + 1, y, l) + at(x, y + 1, l)) / 4;
    let e = (lit - shd) / (mean + 24);   // relative relief: same strength on dark and bright blocks
    e = Math.max(-0.6, Math.min(0.6, e));
    const shade = 1 - e * 0.75;          // pixel brighter than its up-left neighbours faces the light
    const con = l > 1 ? (mean + (l - mean) * 1.15) / l : 1;
    const f = Math.max(0.55, Math.min(1.45, shade * con * blot));
    const warm = (shade - 1) * 0.4;     // highlights a little warm, shade a little cool
    out[o] = d[o] * f * (1 + warm); out[o + 1] = d[o + 1] * f; out[o + 2] = d[o + 2] * f * (1 - warm);
  }
  d.set(out);
}
const sc = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
const CLEAR = [0, 0, 0, 0];

// ---------- block pixel painters ----------
const dirtPx = (x, y, r) => { let f = 0.75 + r() * 0.3; if (r() < 0.1) f *= 0.72; if (r() < 0.04) f *= 1.3; return sc([134, 96, 67], f); };
const stonePx = (x, y, r) => sc([128, 128, 128], 0.72 + noise2(x / 2.5, y / 2.5, 77) * 0.25 + r() * 0.12);
const grassPx = (x, y, r) => { let f = 0.72 + r() * 0.3; if (r() < 0.08) f *= 1.2; return sc([96, 164, 58], f); };
const plankPx = (x, y, r) => {
  const row = y >> 2;
  if (y % 4 === 3 || x === ((row * 7 + 3) & 15)) return sc([120, 90, 55], 0.9 + r() * 0.1);
  return sc([178, 140, 88], 0.84 + r() * 0.1 + hash2(row, x >> 2, 4) * 0.08);
};
function orePx(col, seed) {
  const rr = mulberry(seed), blobs = [];
  for (let i = 0; i < 6; i++) blobs.push([1.5 + rr() * 13, 1.5 + rr() * 13, 0.9 + rr() * 0.9]);
  return (x, y, r) => {
    for (const b of blobs) { const dx = x - b[0], dy = y - b[1]; if (dx * dx + dy * dy < b[2] * b[2] * 1.4) return sc(col, 0.75 + r() * 0.35); }
    return stonePx(x, y, r);
  };
}
const waterFn = ph => (x, y, r) => { const w = 0.82 + 0.12 * Math.sin((x + y * 0.6 + ph * 5) * 0.9) + 0.06 * Math.sin((x * 0.7 - y + ph * 3)) + r() * 0.06; return [36 * w, 104 * w, 196 * w, 178]; };
const lavaFn = ph => (x, y, r) => {
  const n = noise2((x + ph * 1.5) / 3.5, (y + ph) / 3.5, 5) * 0.7 + noise2(x / 2 - ph, y / 2, 6) * 0.3;
  return [220 + n * 35, 70 + n * 150, 10 + n * 40];
};

tile('grass_top', grassPx);
tile('grass_side', (x, y, r) => y < 3 + ((hash2(x, 1, 5) * 3) | 0) ? grassPx(x, y, r) : dirtPx(x, y, r));
tile('dirt', dirtPx);
tile('stone', stonePx);
tile('sand', (x, y, r) => sc([222, 210, 162], 0.88 + r() * 0.12 - (r() < 0.05 ? 0.1 : 0)));
tile('water', waterFn(0));
tile('log_side', (x, y, r) => sc([104, 80, 48], 0.62 + hash2(x, 0, 3) * 0.35 + r() * 0.1 - (x % 5 === 0 ? 0.15 : 0)));
tile('log_top', (x, y, r) => {
  const dx = x - 7.5, dy = y - 7.5, d = Math.sqrt(dx * dx + dy * dy);
  if (d > 6.8) return sc([104, 80, 48], 0.7 + r() * 0.2);
  return sc([184, 148, 94], (Math.floor(d * 1.2) % 2 ? 0.82 : 1) * (0.93 + r() * 0.08));
});
tile('leaves', (x, y, r) => r() < 0.2 ? CLEAR : sc([62, 134, 42], 0.62 + r() * 0.36 + noise2(x / 3, y / 3, 57) * 0.08));
tile('planks', plankPx);
{
  const rr = mulberry(4242), pts = [];
  for (let i = 0; i < 11; i++) pts.push([rr() * 16, rr() * 16, 0.72 + rr() * 0.3]);
  tile('cobble', (x, y, r) => {
    let d1 = 99, d2 = 99, bi = 0;
    for (let i = 0; i < pts.length; i++) for (let ox = -16; ox <= 16; ox += 16) for (let oy = -16; oy <= 16; oy += 16) {
      const dx = x + 0.5 - pts[i][0] - ox, dy = y + 0.5 - pts[i][1] - oy, d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; bi = i; } else if (d < d2) d2 = d;
    }
    if (d2 - d1 < 1.1) return sc([70, 70, 70], 0.8 + r() * 0.2);
    return sc([140, 140, 140], pts[bi][2] - d1 * 0.03 + r() * 0.1);
  });
}
tile('glass', (x, y) => {
  if (x === 0 || y === 0 || x === 15 || y === 15) return [215, 235, 245, 255];
  if (((x === y + 3 || x === y + 4) && x > 4 && x < 10) || (x === 12 && y > 2 && y < 5)) return [245, 252, 255, 255];
  return CLEAR;
});
tile('bedrock', (x, y, r) => { const v = [35, 55, 80, 110][(r() * 4) | 0]; return [v, v, v]; });
tile('bricks', (x, y, r) => {
  const off = (y >> 2) % 2 ? 4 : 0;
  if (y % 4 === 3 || (x + off) % 8 === 7) return sc([185, 175, 165], 0.85 + r() * 0.15);
  return sc([156, 68, 52], 0.78 + r() * 0.25);
});
tile('coal_ore', orePx([35, 35, 35], 11));
tile('iron_ore', orePx([216, 172, 140], 22));
tile('gold_ore', orePx([250, 210, 60], 33));
tile('diamond_ore', orePx([90, 235, 225], 44));
tile('snow', (x, y, r) => sc([242, 250, 255], 0.92 + r() * 0.08));
tile('snow_side', (x, y, r) => y < 4 + ((hash2(x, 2, 6) * 2) | 0) ? sc([242, 250, 255], 0.92 + r() * 0.08) : dirtPx(x, y, r));
tile('table_top', (x, y, r) => (x === 0 || y === 0 || x === 15 || y === 15 || x === 7 || y === 7) ? sc([95, 65, 38], 0.9 + r() * 0.1) : sc([178, 140, 88], 0.84 + r() * 0.12));
tile('table_side', (x, y, r) => {
  if (y < 3) return plankPx(x, y, r);
  if ((x > 2 && x < 6 && y > 5 && y < 12) || (x > 9 && x < 13 && y > 4 && y < 9)) return sc([150, 150, 150], 0.7 + r() * 0.3);
  return sc([140, 100, 60], 0.8 + r() * 0.12 - (x % 4 === 0 ? 0.12 : 0));
});
tile('tnt_side', (x, y, r) => {
  const t = [0b111011101110, 0b010011001010, 0b010010101010, 0b010010011010, 0b010010001010];
  if (y > 4 && y < 11) return y > 5 && x > 1 && x < 14 && (t[y - 6] >> (13 - x) & 1) ? [30, 30, 30] : [235, 235, 235];
  return sc([200, 50, 40], 0.8 + r() * 0.2 - (x % 4 === 0 ? 0.2 : 0));
});
tile('tnt_top', (x, y, r) => (x - 7.5) ** 2 + (y - 7.5) ** 2 < 10 ? [40, 40, 40] : sc([200, 50, 40], 0.8 + r() * 0.2));
tile('wool', (x, y, r) => sc([230, 230, 230], 0.8 + r() * 0.15 - ((x + (y >> 2) * 3) % 8 === 0 ? 0.2 : 0)));
tile('stone_bricks', (x, y, r) => y % 8 === 0 || x % 8 === ((y >> 3) ? 4 : 0) ? sc([95, 95, 95], 0.9) : sc([150, 150, 150], 0.82 + r() * 0.15));
tile('obsidian', (x, y, r) => sc([55, 35, 85], 0.5 + noise2(x / 3, y / 3, 9) * 0.6 + r() * 0.15));
tile('glowstone', (x, y, r) => { const f = 0.8 + r() * 0.3; return (x * 3 + y * 5) % 7 < 2 ? sc([255, 250, 190], f) : sc([235, 180, 60], f); });
tile('gravel', (x, y, r) => { const v = [95, 115, 135, 160][(r() * 4) | 0] * (0.85 + noise2(x / 2, y / 2, 31) * 0.3); return [v, v * 0.96, v * 0.93]; });
tile('lava', lavaFn(0));
tile('sandstone_side', (x, y, r) => sc([216, 202, 150], 0.9 + r() * 0.08 - (y % 5 === 0 ? 0.1 : 0) - (y > 12 ? 0.06 : 0)));
tile('sandstone_top', (x, y, r) => sc([222, 210, 160], 0.92 + r() * 0.08));
tile('cactus_side', (x, y, r) => {
  if (x === 0 || x === 15) return CLEAR;
  if ((x === 3 || x === 12) && y % 4 === 1) return [230, 230, 200];
  return sc([70, 140, 50], 0.75 + r() * 0.15 - (x % 4 === 2 ? 0.2 : 0));
});
tile('cactus_top', (x, y, r) => (x < 1 || y < 1 || x > 14 || y > 14) ? CLEAR : sc([85, 155, 60], (x < 3 || y < 3 || x > 12 || y > 12) ? 0.7 : 0.9 + r() * 0.1));
tile('ice', (x, y, r) => sc([160, 200, 250], 0.85 + r() * 0.1 + ((x + y * 2) % 11 === 0 ? 0.2 : 0)).concat(215));
tile('spruce_log', (x, y, r) => sc([72, 52, 32], 0.65 + hash2(x, 0, 13) * 0.35 + r() * 0.1));
tile('spruce_top', (x, y, r) => {
  const d = Math.hypot(x - 7.5, y - 7.5);
  return d > 6.8 ? sc([72, 52, 32], 0.8 + r() * 0.2) : sc([150, 115, 70], (Math.floor(d * 1.3) % 2 ? 0.8 : 1) * (0.93 + r() * 0.08));
});
tile('spruce_leaves', (x, y, r) => r() < 0.18 ? CLEAR : sc([50, 106, 66], 0.62 + r() * 0.38));
{
  const hts = [], rr = mulberry(55); for (let i = 0; i < 16; i++) hts.push(rr() < 0.75 ? 5 + rr() * 10 : 0);
  tile('tall_grass', (x, y, r) => hts[x] && y > 15 - hts[x] ? sc([90, 160, 55], 0.6 + r() * 0.45) : CLEAR);
}
const flower = petal => (x, y, r) => {
  if ((x === 7 || x === 8) && y >= 8) return sc([60, 130, 40], 0.8 + r() * 0.2);
  if (y === 11 && (x === 5 || x === 6 || x === 9 || x === 10)) return sc([70, 150, 45], 0.9);
  const d = Math.hypot(x - 7.5, y - 5); if (d < 1.2) return [250, 220, 60]; if (d < 3.2) return sc(petal, 0.8 + r() * 0.25);
  return CLEAR;
};
tile('flower_red', flower([220, 30, 30]));
tile('flower_yellow', flower([250, 230, 50]));
tile('torch', (x, y, r) => {
  if (x < 7 || x > 8 || y < 6) return CLEAR;
  if (y < 8) return y === 6 ? [255, 245, 170] : [255, 170, 40];
  return sc([120, 90, 50], 0.8 + r() * 0.2);
});
const furnaceSide = (x, y, r) => (x === 0 || y === 0 || x === 15 || y === 15) ? sc([90, 90, 90], 0.9) : sc([125, 125, 125], 0.8 + r() * 0.15);
tile('furnace_side', furnaceSide);
tile('furnace_top', (x, y, r) => sc([140, 140, 140], 0.82 + r() * 0.12));
tile('furnace_front', (x, y, r) => (x > 3 && x < 12 && y > 8 && y < 14) ? sc([30, 30, 30], 0.8 + r() * 0.3) : (y === 4 && x > 2 && x < 13 ? [70, 70, 70] : furnaceSide(x, y, r)));
tile('furnace_front_lit', (x, y, r) => (x > 3 && x < 12 && y > 8 && y < 14) ? (r() < 0.5 ? [255, 180, 40] : [255, 110, 20]) : (y === 4 && x > 2 && x < 13 ? [70, 70, 70] : furnaceSide(x, y, r)));
const chestPx = (x, y, r) => (x === 0 || y === 0 || x === 15 || y === 15) ? sc([70, 45, 20], 0.9) : sc([160, 110, 50], 0.8 + r() * 0.12 - (y % 4 === 0 ? 0.1 : 0));
tile('chest_side', (x, y, r) => y === 5 ? sc([70, 45, 20], 0.9) : chestPx(x, y, r));
tile('chest_top', chestPx);
tile('chest_front', (x, y, r) => (x >= 7 && x <= 8 && y >= 4 && y <= 7) ? [200, 200, 200] : (y === 5 ? sc([70, 45, 20], 0.9) : chestPx(x, y, r)));
tile('pumpkin_side', (x, y, r) => sc([220, 130, 30], 0.8 + r() * 0.1 - (x % 4 === 0 ? 0.15 : 0)));
tile('pumpkin_top', (x, y, r) => (x > 6 && x < 9 && y > 6 && y < 9) ? [90, 70, 30] : sc([210, 125, 30], 0.8 + r() * 0.15));

// ---------- round 3: biome blocks ----------
const barkTop = (rim, core) => (x, y, r) => {
  const d = Math.hypot(x - 7.5, y - 7.5);
  return d > 6.8 ? sc(rim, 0.75 + r() * 0.2) : sc(core, (Math.floor(d * 1.25) % 2 ? 0.84 : 1) * (0.92 + r() * 0.08));
};
tile('birch_log', (x, y, r) => {
  const n = noise2(x / 3, y / 1.5, 211);
  if (n > 0.72 && (y % 5 < 2)) return sc([40, 38, 34], 0.8 + r() * 0.3);            // dark lenticels
  if (hash2(x >> 1, y, 212) < 0.06) return sc([70, 64, 56], 0.9);
  return sc([226, 222, 208], 0.86 + r() * 0.1 - (x === 0 || x === 15 ? 0.1 : 0));
});
tile('birch_top', barkTop([220, 216, 200], [206, 184, 130]));
tile('birch_leaves', (x, y, r) => r() < 0.2 ? CLEAR : sc(r() < 0.12 ? [132, 160, 70] : [102, 146, 64], 0.68 + r() * 0.3));
tile('cherry_log', (x, y, r) => sc([74, 44, 50], 0.62 + hash2(x, 0, 223) * 0.3 + r() * 0.12 - (y % 6 === 0 && hash2(x >> 2, y, 224) < 0.5 ? 0.15 : 0)));
tile('cherry_top', barkTop([74, 44, 50], [214, 160, 150]));
tile('cherry_leaves', (x, y, r) => {
  if (r() < 0.17) return CLEAR;
  const k = r();
  if (k < 0.08) return [255, 236, 244];                      // bright blossom highlights
  if (k < 0.14) return sc([200, 90, 140], 0.9);              // deep pink
  return sc([244, 168, 200], 0.78 + noise2(x / 3, y / 3, 225) * 0.25 + r() * 0.08);
});
const flower2 = (petal, shape) => (x, y, r) => {
  if ((x === 7 || x === 8) && y >= 8) return sc([60, 130, 40], 0.8 + r() * 0.2);
  if (y === 12 && (x === 5 || x === 6 || x === 9 || x === 10)) return sc([70, 150, 45], 0.9);
  if (y === 11 && (x === 6 || x === 9)) return sc([70, 150, 45], 0.9);
  return shape(x, y, r, petal);
};
tile('blue_orchid', flower2([60, 170, 240], (x, y, r, p) => {
  const d = Math.hypot(x - 7.5, y - 5), a = Math.atan2(y - 5, x - 7.5);
  if (d < 1) return [230, 240, 255];
  if (d < 3.4 + Math.cos(a * 5) * 0.9) return sc(p, 0.75 + r() * 0.3);
  return CLEAR;
}));
tile('allium', flower2([180, 110, 230], (x, y, r, p) => {
  const d = Math.hypot(x - 7.5, y - 4.5);
  if (d < 3.6 && hash2(x, y, 231) < 0.85) return sc(hash2(x, y, 232) < 0.3 ? [225, 170, 250] : p, 0.75 + r() * 0.3);
  return CLEAR;
}));
const tulip = p => flower2(p, (x, y, r, c) => {
  if (y >= 2 && y <= 7 && x >= 5 && x <= 10 && !(y === 2 && (x === 7 || x === 8)) && !(y === 7 && (x === 5 || x === 10)))
    return sc(c, 0.72 + r() * 0.2 + (x === 6 || x === 7 ? 0.15 : 0));
  return CLEAR;
});
tile('tulip_pink', tulip([240, 150, 190]));
tile('tulip_orange', tulip([245, 130, 40]));
tile('cornflower', flower2([70, 100, 230], (x, y, r, p) => {
  const dx = x - 7.5, dy = y - 5, d = Math.hypot(dx, dy);
  if (d < 1.1) return [30, 40, 120];
  if (d < 3.3 && (Math.abs(dx) < 1.2 || Math.abs(dy) < 1.2 || d < 2.4)) return sc(p, 0.8 + r() * 0.3);
  return CLEAR;
}));
tile('fern', (x, y, r) => {
  // three fronds with alternating leaflets
  for (const [bx, lean] of [[7.5, 0], [3.5, -0.35], [11.5, 0.35]]) {
    const cx = bx + lean * (15 - y), dx = x + 0.5 - cx;
    if (y > 2 && Math.abs(dx) < 0.7) return sc([55, 120, 40], 0.85 + r() * 0.15);
    if (y > 2 && Math.abs(dx) < 2.6 - (15 - y) * 0.05 && (y + (dx > 0 ? 1 : 0)) % 2 === 0) return sc([80, 150, 55], 0.7 + r() * 0.35);
  }
  return CLEAR;
});
tile('sugar_cane', (x, y, r) => {
  for (const cx of [3, 8, 12]) {
    if (Math.abs(x - cx) <= 1) return y % 6 === (cx % 3) ? sc([150, 190, 100], 0.9) : sc([140, 200, 90], 0.7 + (x - cx + 1) * 0.12 + r() * 0.08);
    if (x === cx + 2 && y % 6 === (cx % 3) + 1) return sc([110, 170, 70], 0.9);
  }
  return CLEAR;
});
const mossPx = (x, y, r) => sc(noise2(x / 2.5, y / 2.5, 241) > 0.6 ? [120, 160, 60] : [88, 128, 48], 0.75 + r() * 0.25);
tile('moss_block', mossPx);
{
  const base = TILE.cobble, tx = tileX(base), ty = tileY(base), src = ac.getImageData(tx, ty, 16, 16).data;
  tile('mossy_cobble', (x, y, r) => {
    const m = noise2(x / 3.5, y / 3.5, 251) + (15 - y) * 0.015;
    if (m > 0.58) return mossPx(x, y, r);
    const o = (y * 16 + x) * 4; return [src[o], src[o + 1], src[o + 2]];
  });
}
tile('clay', (x, y, r) => sc([160, 166, 182], 0.88 + r() * 0.08 + noise2(x / 4, y / 2, 261) * 0.08));

// ---------- round 4: caves, geodes, oceans ----------
tile('glow_berries', (x, y, r) => {
  // two hanging vine strands with leaflets and glowing berries
  for (const [cx, ph] of [[4.5, 0], [11, 2.1]]) {
    const vx = cx + Math.sin(y * 0.55 + ph) * 1.2, dx = x + 0.5 - vx;
    const by = (y + (ph ? 3 : 0)) % 6;
    if (by === 4 && Math.abs(dx - (ph ? -2 : 2)) < 1.3) {                     // berry
      const e = Math.abs(dx - (ph ? -2 : 2)); return e < 0.6 ? [255, 236, 150] : [255, 160 + r() * 40, 40];
    }
    if (Math.abs(dx) < 0.65) return sc([70, 110, 40], 0.8 + r() * 0.2);
    if (by === 1 && dx * (ph ? 1 : -1) > 0 && Math.abs(dx) < 2.8) return sc([90, 150, 55], 0.75 + r() * 0.3);
  }
  return CLEAR;
});
const amePx = (x, y, r) => {
  const n = noise2(x / 2.2 + y / 4, y / 2.2 - x / 5, 271), k = Math.floor(n * 5);
  const base = [[88, 52, 140], [120, 78, 180], [150, 105, 210], [180, 140, 235], [215, 185, 250]][Math.max(0, Math.min(4, k))];
  return (x + y * 3) % 13 === 0 && r() < 0.6 ? [245, 230, 255] : sc(base, 0.9 + r() * 0.12);
};
tile('amethyst_block', amePx);
tile('amethyst_cluster', (x, y, r) => {
  // a fan of crystal shards rising from the base
  for (const [bx, lean, len, w] of [[7.5, 0, 13, 1.9], [4, -0.35, 9, 1.4], [11.5, 0.4, 10, 1.5], [2, -0.6, 5, 1], [13.5, 0.55, 6, 1]]) {
    const t = (15.5 - y) / len; if (t < 0 || t > 1) continue;
    const cx = bx + lean * (15.5 - y), dx = x + 0.5 - cx, ww = w * (t < 0.75 ? 1 : (1 - t) * 4);
    if (Math.abs(dx) < ww) return dx < -ww * 0.3 ? [240, 215, 255] : dx > ww * 0.4 ? [110, 60, 170] : sc([175, 120, 230], 0.9 + r() * 0.15);
  }
  return CLEAR;
});
tile('calcite', (x, y, r) => {
  const v = noise2(x / 3 + y / 7, y / 3, 281);
  return sc(v > 0.66 ? [196, 198, 196] : [232, 234, 230], 0.9 + r() * 0.1 - (hash2(x, y, 282) < 0.05 ? 0.12 : 0));
});
tile('pointed_dripstone', (x, y, r) => {
  // slender spindle, widest near the top, dripping to a point
  const w = 3.3 * Math.pow(1 - y / 16, 0.8) + 0.4, dx = x + 0.5 - 8;
  if (Math.abs(dx) > w) return CLEAR;
  const band = (y + Math.round(dx)) % 4 === 0 ? 0.85 : 1;
  return sc([150, 112, 88], band * (dx < -w * 0.4 ? 1.15 : dx > w * 0.4 ? 0.75 : 0.95) * (0.9 + r() * 0.12));
});
tile('dripstone_block', (x, y, r) => {
  const b = y + Math.sin(x * 0.7 + y * 0.3) * 1.3 + noise2(x / 4, y / 4, 291) * 2;
  const f = [0.8, 0.95, 1.05, 0.9, 0.72][((b | 0) % 5 + 5) % 5];
  return sc([160, 120, 94], f * (0.9 + r() * 0.1));
});
const coralPx = (col, hi, seed) => (x, y, r) => {
  const n = noise2(x / 2.4, y / 2.4, seed), p = hash2(x, y, seed + 1);
  if (p < 0.09) return sc(col, 0.45);                                        // polyp pores
  if (p > 0.93) return hi;
  return sc(n > 0.55 ? hi : col, 0.78 + n * 0.3 + r() * 0.08);
};
tile('coral_red', coralPx([200, 50, 60], [255, 120, 110], 301));
tile('coral_blue', coralPx([50, 90, 210], [110, 170, 255], 311));
tile('packed_ice', (x, y, r) => {
  const c = Math.abs(noise2(x / 3.5, y / 3.5, 321) - 0.5) < 0.04;              // fine fracture lines
  return c ? [215, 235, 255] : sc([140, 180, 240], 0.86 + r() * 0.08 + noise2(x / 5, y / 5, 322) * 0.1);
});
tile('glow_mushroom', (x, y, r) => {
  const dx = x + 0.5 - 8, cy = 6.5;
  if (y >= 8 && Math.abs(dx) < 1.2) return sc([210, 230, 220], 0.85 + r() * 0.15);    // stem
  const d = Math.hypot(dx / 5.5, (y + 0.5 - cy) / 3.6);
  if (y + 0.5 <= cy + 1.2 && d < 1) {
    if (hash2(x, y, 331) < 0.18 && d < 0.85) return [220, 255, 245];                  // bright spots
    return sc([60, 220, 200], 0.75 + (1 - d) * 0.35 + r() * 0.08);
  }
  return CLEAR;
});

// ---------- round 5: decorative building blocks ----------
// 16 dye colours shared by wool / concrete / terracotta / glazed terracotta
const DYES = [
  ['white', [234, 236, 237]], ['orange', [240, 118, 19]], ['magenta', [189, 68, 179]], ['light_blue', [58, 175, 217]],
  ['yellow', [248, 198, 39]], ['lime', [112, 185, 25]], ['pink', [237, 141, 172]], ['gray', [62, 68, 71]],
  ['light_gray', [142, 142, 134]], ['cyan', [21, 137, 145]], ['purple', [121, 42, 172]], ['blue', [53, 57, 157]],
  ['brown', [114, 71, 40]], ['green', [84, 109, 27]], ['red', [160, 39, 34]], ['black', [21, 21, 26]]];
const cmix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const woolPx = c => (x, y, r) => {
  // soft knitted fibres: diagonal stitches with fuzzy noise
  const st = ((x + (y >> 1)) % 4 === 0 ? -0.1 : 0) + ((x - y + 32) % 8 === 0 ? 0.06 : 0);
  return sc(c, 0.84 + st + noise2(x / 2, y / 2, 501) * 0.12 + r() * 0.08);
};
const concretePx = c => (x, y, r) => sc(c, 0.95 + r() * 0.035 + noise2(x / 5, y / 5, 511) * 0.04);
const terraPx = c => (x, y, r) => sc(c, 0.9 + r() * 0.06 + noise2(x / 3, y / 6, 521) * 0.08 - (hash2(x, y, 522) < 0.04 ? 0.08 : 0));
for (const [k, c] of DYES) {
  if (k !== 'white') tile('wool_' + k, woolPx(c));
  tile('concrete_' + k, concretePx(c));
}
tile('terracotta', terraPx([152, 94, 67]));
const TERRA = { white: [210, 178, 161], orange: [162, 84, 38], yellow: [186, 133, 35], red: [143, 61, 46], light_blue: [113, 108, 137],
  green: [76, 83, 42], black: [37, 23, 16], cyan: [86, 91, 91], purple: [118, 70, 86], brown: [77, 51, 35] };
for (const k in TERRA) tile('terracotta_' + k, terraPx(TERRA[k]));
// glazed terracotta: a quarter motif rotated into a 4-fold pinwheel with a glossy sheen
const glazed = (k, pal, motif) => tile('glazed_' + k, (x, y, r) => {
  let u = x, v = y;                                // rotate each quadrant
  if (x >= 8 && y < 8) { u = y; v = 15 - x; } else if (x >= 8 && y >= 8) { u = 15 - x; v = 15 - y; } else if (x < 8 && y >= 8) { u = 15 - y; v = x; }
  const c = pal[motif(u, v)];
  return sc(c, 0.94 + r() * 0.06 + ((x + y) % 9 === 0 ? 0.08 : 0));
});
glazed('blue', [[40, 60, 160], [70, 120, 210], [230, 230, 240], [25, 30, 90]], (u, v) => {
  const d = Math.hypot(u - 7.5, v - 7.5); if (d < 2) return 2; if (u === v || u + 1 === v) return 3;
  if (Math.hypot(u - 2, v - 5) < 2.2) return 1; if (u < 1 || v < 1) return 3; return (u + v) % 6 < 2 ? 1 : 0;
});
glazed('orange', [[230, 140, 40], [40, 150, 150], [250, 230, 180], [170, 80, 30]], (u, v) => {
  if (u < 1 || v < 1) return 3; const d = Math.hypot(u - 4, v - 4); if (d < 1.5) return 2; if (d < 3) return 1;
  if (Math.abs(u - 7) < 1 && v > 2) return 3; return (u * v) % 7 === 1 ? 2 : 0;
});
glazed('yellow', [[250, 210, 70], [250, 245, 200], [60, 150, 200], [210, 150, 30]], (u, v) => {
  const d = Math.hypot(u, v); if (Math.abs(d - 7) < 0.8) return 3; if (Math.abs(d - 4.5) < 0.7) return 2;
  if (d < 2.4) return 1; return (u + 2 * v) % 5 === 0 ? 1 : 0;
});
glazed('lime', [[140, 210, 60], [245, 250, 220], [60, 130, 30], [225, 180, 80]], (u, v) => {
  if (u < 1 || v < 1) return 2; if (Math.abs(u - v) < 1 && u > 2) return 1; if (Math.abs(u + v - 8) < 1) return 3;
  return hash2(u >> 1, v >> 1, 531) < 0.3 ? 2 : 0;
});
glazed('purple', [[110, 50, 170], [170, 110, 220], [255, 220, 90], [60, 25, 100]], (u, v) => {
  if (u < 1 || v < 1) return 3; if (Math.hypot(u - 7.5, v - 7.5) < 1.6) return 2;
  if ((u > 2 && u < 5 && v > 2) || (v > 2 && v < 5 && u > 2)) return 1; return (u + v) % 4 === 0 ? 3 : 0;
});
glazed('red', [[180, 40, 40], [245, 225, 200], [100, 20, 25], [240, 120, 60]], (u, v) => {
  const d = Math.hypot(u - 3.5, v - 3.5); if (d < 1.4) return 3; if (d < 2.6) return 1; if (d < 3.5) return 2;
  if (u === 7 || v === 7) return 1; return 0;
});
glazed('cyan', [[40, 140, 150], [180, 230, 230], [20, 70, 80], [230, 200, 120]], (u, v) => {
  const w = Math.sin(u * 0.9) * 1.5 + 4; if (Math.abs(v - w) < 1) return 1; if (Math.abs(v - w - 3) < 0.6) return 2;
  if (Math.hypot(u - 7.5, v - 7.5) < 1.5) return 3; return 0;
});
glazed('white', [[235, 235, 225], [120, 180, 210], [230, 190, 90], [180, 180, 175]], (u, v) => {
  if (u < 1 || v < 1) return 3; const d = Math.hypot(u - 7.5, v - 7.5); if (d < 2) return 2;
  if (Math.abs(u - 4) + Math.abs(v - 4) < 3) return 1; return 0;
});
// bookshelf
tile('bookshelf', (x, y, r) => {
  if (y === 0 || y === 15 || y === 7 || y === 8) return plankPx(x, y + 1, r);
  if (x === 0 || x === 15) return sc([120, 90, 55], 0.85);
  const shelf = y < 7 ? 0 : 1, bk = Math.floor((x - 1 + shelf) / 2), h = hash2(bk, shelf, 541);
  const top = shelf ? 9 + ((h * 3) | 0) : 1 + ((h * 3) | 0);
  if (y < top) return sc([60, 40, 25], 0.7);
  const cols = [[150, 40, 40], [50, 80, 150], [60, 120, 50], [170, 140, 60], [110, 60, 120], [140, 90, 50]];
  const c = cols[(hash2(bk, shelf, 542) * cols.length) | 0];
  if ((y - top) === 1 || (y - top) === 4) return [220, 190, 110];
  return sc(c, ((x - 1 + shelf) % 2 ? 0.75 : 1) * (0.9 + r() * 0.1));
});
// glowing lamps
tile('sea_lantern', (x, y, r) => {
  if (x === 0 || y === 0 || x === 15 || y === 15) return sc([140, 180, 170], 0.95);
  const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)), n = noise2(x / 2.5, y / 2.5, 551);
  if (d < 2.5) return [250, 255, 250];
  if ((x + y) % 5 === 0 || Math.abs(x - y) % 5 === 0) return sc([255, 255, 255], 0.95);
  return sc(cmix([150, 200, 190], [225, 245, 235], n), 0.95 + r() * 0.05);
});
tile('shroomlight', (x, y, r) => {
  const n = noise2(x / 2.2, y / 2.2, 561); if (hash2(x, y, 562) < 0.08) return [255, 245, 190];
  return sc(n > 0.55 ? [250, 180, 80] : [235, 120, 50], 0.85 + n * 0.25 + r() * 0.05);
});
tile('redstone_lamp', (x, y, r) => {
  if (x === 0 || y === 0 || x === 15 || y === 15) return sc([110, 60, 40], 0.9);
  if (x === 5 || x === 10 || y === 5 || y === 10) return sc([130, 70, 40], 0.9 + r() * 0.1);
  const d = Math.hypot(x - 7.5, y - 7.5);
  return sc(cmix([255, 250, 200], [230, 150, 60], Math.min(1, d / 8)), 0.92 + r() * 0.08);
});
// quartz
const quartzPx = (x, y, r) => sc([236, 230, 222], 0.93 + r() * 0.04 + noise2(x / 4, y / 4, 571) * 0.04);
tile('quartz_block', quartzPx);
tile('quartz_pillar', (x, y, r) => sc([236, 230, 222], (x === 0 || x === 15 ? 0.82 : x === 1 || x === 14 ? 1.02 : x % 5 === 2 ? 0.9 : 0.96) + r() * 0.03));
tile('quartz_pillar_top', (x, y, r) => {
  const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
  return sc([236, 230, 222], (d > 6.5 ? 0.84 : d > 5.5 ? 1.02 : d < 2 ? 0.9 : 0.96) + r() * 0.03);
});
tile('chiseled_quartz', (x, y, r) => {
  const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
  if (d > 6.5 || Math.abs(d - 4) < 0.6) return sc([236, 230, 222], 0.8);
  if (d < 2) return sc([236, 230, 222], 1.02);
  return quartzPx(x, y, r);
});
// igneous stones
const igneous = (base, spot, seed, spots) => (x, y, r) => {
  const n = noise2(x / 2.3, y / 2.3, seed), h = hash2(x, y, seed + 1);
  if (h < spots) return sc(spot, 0.9 + r() * 0.15);
  return sc(base, 0.8 + n * 0.25 + r() * 0.08);
};
const polished = (base, seed) => (x, y, r) => {
  if (x === 0 || y === 0) return sc(base, 1.1); if (x === 15 || y === 15) return sc(base, 0.72);
  return sc(base, 0.92 + noise2(x / 5, y / 5, seed) * 0.1 + r() * 0.03);
};
tile('andesite', igneous([136, 136, 138], [100, 100, 102], 581, 0.12));
tile('diorite', igneous([205, 205, 205], [110, 110, 112], 583, 0.18));
tile('granite', igneous([150, 104, 86], [185, 130, 115], 585, 0.2));
tile('polished_andesite', polished([132, 135, 134], 587));
tile('polished_diorite', polished([200, 200, 202], 588));
tile('polished_granite', polished([158, 106, 88], 589));
// copper: fresh -> exposed -> weathered -> oxidized
const copperPx = (a, b, t, seed) => (x, y, r) => {
  const n = noise2(x / 2.5, y / 2.5, seed), edge = x === 0 || y === 0 || x === 15 || y === 15;
  const c = cmix(a, b, Math.max(0, Math.min(1, t + (n - 0.5) * 0.8)));
  return sc(c, (edge ? 0.8 : 0.93) + ((x * 7 + y * 3) % 11 === 0 ? 0.12 : 0) + r() * 0.06);
};
tile('copper_block', copperPx([196, 108, 76], [220, 140, 100], 0.2, 591));
tile('exposed_copper', copperPx([166, 120, 100], [110, 150, 120], 0.35, 592));
tile('weathered_copper', copperPx([100, 150, 120], [80, 170, 140], 0.5, 593));
tile('oxidized_copper', copperPx([80, 160, 130], [90, 190, 160], 0.5, 594));
// metal & gem storage blocks
const storage = (hi, mid, lo, seed) => (x, y, r) => {
  if (x === 0 || y === 0) return hi; if (x === 15 || y === 15) return lo;
  if (x === 1 || y === 1) return cmix(hi, mid, 0.4); if (x === 14 || y === 14) return cmix(lo, mid, 0.4);
  const s = (x + y) % 7 === 0 ? 1.1 : 1;
  return sc(mid, s * (0.94 + noise2(x / 4, y / 4, seed) * 0.08 + r() * 0.03));
};
tile('iron_block', storage([250, 250, 250], [216, 216, 216], [150, 150, 150], 601));
tile('gold_block', storage([255, 250, 150], [246, 208, 62], [180, 120, 20], 602));
tile('diamond_block', (x, y, r) => {
  if (x > 1 && y > 1 && x < 14 && y < 14 && ((x + y) % 8 === 0 || (x - y + 16) % 8 === 0)) return [220, 255, 250];
  return storage([190, 255, 250], [98, 219, 214], [40, 140, 140], 603)(x, y, r);
});
tile('emerald_block', (x, y, r) => {
  if (x % 5 === 2 && y % 5 === 2) return [200, 255, 210];
  return storage([140, 250, 170], [42, 200, 90], [10, 110, 40], 604)(x, y, r);
});
tile('emerald_ore', orePx([30, 210, 90], 55));
tile('coal_block', storage([70, 70, 70], [28, 28, 30], [10, 10, 10], 605));
// farm blocks
tile('hay_side', (x, y, r) => {
  if (y === 3 || y === 12) return sc([150, 40, 30], 0.8 + r() * 0.15);
  return sc(x % 3 === 0 ? [170, 130, 20] : [215, 175, 40], 0.85 + r() * 0.15);
});
tile('hay_top', (x, y, r) => {
  const d = Math.hypot(x - 7.5, y - 7.5), a = Math.atan2(y - 7.5, x - 7.5);
  if (d > 7) return sc([180, 140, 30], 0.9);
  return sc(Math.sin(a * 9 + d) > 0.3 ? [220, 180, 45] : [170, 130, 25], 0.85 + r() * 0.15);
});
tile('melon_side', (x, y, r) => sc((x + ((y >> 2) & 1)) % 4 < 2 ? [100, 150, 30] : [150, 190, 50], 0.8 + r() * 0.2));
tile('melon_top', (x, y, r) => {
  if (Math.hypot(x - 7.5, y - 7.5) < 1.5) return [110, 90, 40];
  return sc(Math.abs(Math.sin(Math.atan2(y - 7.5, x - 7.5) * 4)) > 0.8 ? [90, 140, 30] : [150, 190, 50], 0.8 + r() * 0.2);
});
tile('jack_o_lantern', (x, y, r) => {
  const eye = (y >= 4 && y <= 6) && ((x >= 3 && x <= 5 && x - 3 <= y - 3) || (x >= 10 && x <= 12 && 12 - x <= y - 3));
  const mouth = (y >= 9 && y <= 11 && x >= 3 && x <= 12) && !(y === 9 && (x === 5 || x === 10)) && !(y === 11 && (x === 7 || x === 8));
  if (eye || mouth) return r() < 0.5 ? [255, 230, 90] : [255, 190, 40];
  return sc([220, 130, 30], 0.8 + r() * 0.1 - (x % 4 === 0 ? 0.15 : 0));
});
// smooth / carved stone
tile('smooth_stone', (x, y, r) => (x === 0 || y === 0 || x === 15 || y === 15) ? sc([120, 120, 120], 0.9) : sc([165, 165, 165], 0.93 + r() * 0.05));
const sbrick = (x, y) => y % 8 === 0 || x % 8 === ((y >> 3) ? 4 : 0);
tile('chiseled_stone_bricks', (x, y, r) => {
  const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)), e = Math.hypot(x - 7.5, y - 7.5);
  if (d > 6.9) return sc([95, 95, 95], 0.9);
  if (Math.abs(d - 5) < 0.6 || (e < 2.2 && e > 1.2)) return sc([90, 90, 90], 1);
  return sc([150, 150, 150], 0.82 + r() * 0.15 + (d < 5 ? 0.05 : 0));
});
tile('mossy_stone_bricks', (x, y, r) => {
  if (noise2(x / 3, y / 3, 611) + (15 - y) * 0.012 > 0.6) return mossPx(x, y, r);
  return sbrick(x, y) ? sc([95, 95, 95], 0.9) : sc([150, 150, 150], 0.82 + r() * 0.15);
});
{
  const cr = new Set(), rr = mulberry(612);
  for (let k = 0; k < 3; k++) { let x = rr() * 16, y = rr() * 16, a = rr() * 6.28; for (let s = 0; s < 9; s++) { cr.add((y & 15) * 16 + (x & 15)); a += (rr() - 0.5); x = (x + Math.cos(a) + 16) % 16; y = (y + Math.sin(a) + 16) % 16; } }
  tile('cracked_stone_bricks', (x, y, r) => cr.has(y * 16 + x) ? sc([60, 60, 60], 0.9) : sbrick(x, y) ? sc([95, 95, 95], 0.9) : sc([145, 145, 145], 0.8 + r() * 0.15));
}
// sandstone variants
tile('smooth_sandstone', (x, y, r) => sc([222, 210, 160], 0.94 + r() * 0.04));
tile('chiseled_sandstone', (x, y, r) => {
  if (y < 2 || y > 13) return sc([216, 202, 150], y === 1 || y === 14 ? 0.8 : 0.95);
  const u = Math.abs(x - 7.5), v = Math.abs(y - 7.5);
  if ((u < 5 && Math.abs(v - 3) < 0.6) || (Math.abs(u - 4.5) < 0.6 && v < 3.5) || (u < 1 && v < 1.5)) return sc([170, 150, 100], 0.9);
  return sc([220, 205, 152], 0.9 + r() * 0.08);
});
tile('red_sand', (x, y, r) => sc([190, 102, 33], 0.88 + r() * 0.12 - (r() < 0.05 ? 0.1 : 0)));
tile('red_sandstone_side', (x, y, r) => sc([186, 99, 29], 0.9 + r() * 0.08 - (y % 5 === 0 ? 0.1 : 0) - (y > 12 ? 0.06 : 0)));
tile('red_sandstone_top', (x, y, r) => sc([190, 104, 34], 0.92 + r() * 0.08));
// nether-ish
tile('netherrack', (x, y, r) => sc(hash2(x, y, 621) < 0.15 ? [150, 60, 60] : [110, 40, 40], 0.75 + noise2(x / 2, y / 2, 622) * 0.35 + r() * 0.1));
tile('nether_bricks', (x, y, r) => {
  const off = (y >> 2) % 2 ? 4 : 0;
  if (y % 4 === 3 || (x + off) % 8 === 7) return sc([25, 12, 15], 1);
  return sc([60, 30, 36], 0.85 + r() * 0.2 + (y % 4 === 0 ? 0.15 : 0));
});
tile('basalt_side', (x, y, r) => sc([80, 80, 86], 0.72 + hash2(x, 0, 631) * 0.3 + r() * 0.08 - (x % 4 === 0 ? 0.12 : 0)));
tile('basalt_top', (x, y, r) => {
  const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
  return sc([90, 90, 96], (Math.floor(d) % 3 === 0 ? 0.7 : 0.9) + r() * 0.1);
});
tile('blackstone', (x, y, r) => sc(hash2(x, y, 641) < 0.1 ? [70, 60, 75] : [40, 35, 42], 0.8 + noise2(x / 3, y / 3, 642) * 0.3 + r() * 0.08));
tile('polished_blackstone', polished([50, 45, 55], 643));
// ocean & end
tile('prismarine', (x, y, r) => {
  const n = noise2(x / 3 + 1, y / 3, 651);
  return sc(cmix([70, 130, 120], [110, 180, 160], n), 0.85 + r() * 0.12 + (hash2(x, y, 652) < 0.06 ? 0.2 : 0));
});
tile('prismarine_bricks', (x, y, r) => {
  const off = (y >> 3) ? 4 : 0;
  if (y % 8 === 7 || (x + off) % 8 === 7) return sc([50, 100, 90], 0.9);
  return sc([100, 175, 155], 0.88 + r() * 0.12);
});
tile('dark_prismarine', (x, y, r) => (x % 8 === 0 || y % 8 === 0) ? sc([30, 60, 50], 0.9) : sc([50, 95, 80], 0.85 + r() * 0.15));
tile('end_stone', (x, y, r) => sc(hash2(x, y, 661) < 0.12 ? [200, 200, 150] : [222, 225, 165], 0.85 + noise2(x / 2.5, y / 2.5, 662) * 0.15 + r() * 0.05));
tile('end_stone_bricks', (x, y, r) => {
  const off = (y >> 2) % 2 ? 4 : 0;
  if (y % 4 === 3 || (x + off) % 8 === 7) return sc([180, 180, 130], 0.9);
  return sc([225, 228, 170], 0.88 + r() * 0.1);
});
tile('purpur', (x, y, r) => {
  if (x % 8 === 0 || y % 8 === 0) return sc([120, 80, 120], 1);
  return sc([170, 125, 170], 0.9 + r() * 0.1 + ((x % 8) + (y % 8) < 4 ? 0.06 : 0));
});
tile('purpur_pillar', (x, y, r) => sc([170, 125, 170], (x === 0 || x === 15 ? 0.75 : x % 4 === 1 ? 1.05 : 0.93) + r() * 0.05));
// wood variants
const plankCol = (lt, dk) => (x, y, r) => {
  const row = y >> 2;
  if (y % 4 === 3 || x === ((row * 7 + 3) & 15)) return sc(dk, 0.9 + r() * 0.1);
  return sc(lt, 0.84 + r() * 0.1 + hash2(row, x >> 2, 4) * 0.08 + (hash2(x, y, 671) < 0.1 ? -0.08 : 0));
};
tile('spruce_planks', plankCol([120, 88, 52], [72, 50, 28]));
tile('birch_planks', plankCol([214, 196, 138], [160, 140, 90]));
tile('cherry_planks', plankCol([226, 170, 162], [170, 110, 105]));
tile('dark_oak_planks', plankCol([72, 48, 24], [40, 26, 12]));
tile('dark_oak_log', (x, y, r) => sc([60, 44, 26], 0.62 + hash2(x, 0, 681) * 0.35 + r() * 0.1));
tile('dark_oak_top', barkTop([60, 44, 26], [100, 72, 42]));
const stripped = (c, seed) => (x, y, r) => sc(c, 0.85 + hash2(x, 0, seed) * 0.12 + r() * 0.06 - (x % 6 === 0 ? 0.06 : 0));
tile('stripped_oak', stripped([184, 148, 94], 691));
tile('stripped_spruce', stripped([150, 115, 70], 692));
tile('stripped_birch', stripped([206, 184, 130], 693));
tile('stripped_cherry', stripped([214, 160, 150], 694));
// ice variants
tile('blue_ice', (x, y, r) => {
  const c = Math.abs(noise2(x / 3, y / 3, 701) - 0.5) < 0.05;
  return c ? [200, 230, 255] : sc([90, 150, 235], 0.86 + r() * 0.08 + noise2(x / 5, y / 5, 702) * 0.12);
});

// ---------- round 6: non-cube shapes (slabs/stairs/fences/walls reuse material tiles) ----------
// Shape faces sample tiles positionally (a sub-box face shows the matching part of the 16x16 tile), so these are
// painted as full-size sheets: the door fills the tile, the lantern body sits in the bottom-centre, etc.
{
  const oakD = [150, 112, 64], oakL = [184, 146, 92], iron = [72, 72, 78];
  const doorPx = upper => (x, y, r) => {
    const edge = x === 0 || x === 15 || (upper ? y === 0 : y === 15);
    if (edge) return sc(oakD, 0.82 + r() * 0.1);
    if (upper && y >= 2 && y <= 7 && ((x >= 2 && x <= 6) || (x >= 9 && x <= 13))) return CLEAR;       // two window panes
    if (upper && (y === 1 || y === 8 || x === 1 || x === 14 || x === 7 || x === 8)) return sc(oakD, 0.92 + r() * 0.08);
    if (!upper && (y === 0 || y === 7 || y === 14 || x === 1 || x === 14)) return sc(oakD, 0.92 + r() * 0.08);
    if (!upper && x === 12 && y === 1) return [60, 60, 64];                                              // handle (bottom of upper row)
    return sc(oakL, 0.84 + r() * 0.1 + ((x * 3 + (y >> 2)) % 5 === 0 ? -0.06 : 0));
  };
  tile('door_upper', doorPx(true));
  tile('door_lower', (x, y, r) => (x === 12 && y === 1) || (x === 12 && y === 2) ? [58, 58, 62] : doorPx(false)(x, y, r));
  tile('trapdoor', (x, y, r) => {
    if (x === 0 || y === 0 || x === 15 || y === 15 || x === 7 || x === 8) return sc(oakD, 0.85 + r() * 0.1);
    if ((y >= 3 && y <= 5) || (y >= 10 && y <= 12)) return (x >= 3 && x <= 5) || (x >= 10 && x <= 12) ? CLEAR : sc(oakL, 0.86 + r() * 0.1);
    return sc(oakL, 0.84 + r() * 0.1);
  });
  tile('ladder', (x, y, r) => {
    if (x === 2 || x === 3 || x === 12 || x === 13) return sc(x === 3 || x === 13 ? oakD : oakL, 0.8 + r() * 0.15);
    if (x > 3 && x < 12 && y % 4 === 1) return sc(oakL, 0.85 + r() * 0.15);
    if (x > 3 && x < 12 && y % 4 === 2) return sc(oakD, 0.8 + r() * 0.1);
    return CLEAR;
  });
  // lantern: cap rows 6-8 (x 6..9), body rows 9-15 (x 5..10) with glowing glass
  tile('lantern', (x, y, r) => {
    if (y >= 6 && y <= 8) return x >= 6 && x <= 9 ? sc(iron, 0.85 + r() * 0.25) : CLEAR;
    if (y >= 9) {
      if (x < 5 || x > 10) return CLEAR;
      if (y === 9 || y === 15 || x === 5 || x === 10) return sc(iron, 0.8 + r() * 0.3);
      const g = 1 - Math.hypot(x - 7.5, y - 12) * 0.12;
      return [255 * g + 0, 200 * g + 20, 90 * g];
    }
    if (y <= 5 && (x === 7 || x === 8)) return (y & 1) ? sc(iron, 0.6 + r() * 0.2) : sc(iron, 0.95 + r() * 0.2);   // chain (hanging lantern)
    return CLEAR;
  });
  tile('pane_edge', (x, y, r) => sc([205, 228, 238], 0.92 + r() * 0.08));
  tile('door_item', (x, y, r) => {
    if (x < 4 || x > 11) return CLEAR;
    if (x === 4 || x === 11 || y === 0 || y === 15 || y === 8) return sc(oakD, 0.82 + r() * 0.1);
    if (y >= 2 && y <= 6 && x >= 5 && x <= 10 && x !== 7 && x !== 8) return [190, 220, 235];
    if (x === 10 && y === 10) return [58, 58, 62];
    return sc(oakL, 0.85 + r() * 0.1);
  });
}

// ---------- round 7: swamp / taiga ground cover, campfire ----------
tile('vine', (x, y, r) => {
  // several hanging strands with alternating leaflets
  for (const [cx, ph, len] of [[2.5, 0, 16], [6.5, 1.7, 11], [10, 3.1, 16], [13.5, 0.9, 8]]) {
    if (y >= len) continue;
    const vx = cx + Math.sin(y * 0.5 + ph) * 0.8, dx = x + 0.5 - vx;
    if (Math.abs(dx) < 0.6) return sc([62, 98, 40], 0.8 + r() * 0.2);
    if ((y + (ph * 2 | 0)) % 3 === 0 && Math.abs(dx) < 2.2 && (dx > 0) === (((y / 3) | 0) % 2 === 0)) return sc([84, 132, 50], 0.7 + r() * 0.35);
  }
  return CLEAR;
});
tile('lily_pad', (x, y, r) => {
  const dx = x - 7.5, dy = y - 7.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  if (d > 7.6 || (a > 0.15 && a < 0.75 && d > 1)) return CLEAR;             // round pad with a notch
  const vein = Math.abs(Math.sin(a * 4)) < 0.12 && d > 1.5;
  return sc(vein ? [96, 150, 52] : [56, 110, 36], 0.8 + r() * 0.2 - (d > 6.6 ? 0.12 : 0));
});
const shroom = (cap, dots) => (x, y, r) => {
  const dx = x - 7.5;
  if (y >= 5 && y <= 9) { const w = y === 5 ? 3.5 : y === 9 ? 5.5 : 5.2; if (Math.abs(dx) < w) return dots && ((x * 5 + y * 3) % 7 === 0) ? [236, 230, 220] : sc(cap, 0.8 + r() * 0.2 + (y === 5 ? 0.1 : 0)); }
  if (y > 9 && Math.abs(dx) < 1.3) return sc([222, 210, 188], 0.85 + r() * 0.12);
  return CLEAR;
};
tile('red_mushroom', shroom([200, 40, 36], true));
tile('brown_mushroom', shroom([150, 110, 78], false));
tile('dead_bush', (x, y, r) => {
  const stem = Math.abs(x - 7.5) < 0.8 && y > 9;
  const br = [[7.5, 11, -0.9], [7.5, 11, 0.9], [7.5, 8, -0.6], [7.5, 7, 0.7], [7.5, 5, 0.3]].some(([cx, y0, s]) => y < y0 && y > y0 - 7 && Math.abs(x + 0.5 - (cx + (y0 - y) * s)) < 0.65);
  return stem || br ? sc([120, 82, 42], 0.75 + r() * 0.3) : CLEAR;
});
tile('coarse_dirt', (x, y, r) => r() < 0.22 ? sc([100, 76, 58], 0.8 + r() * 0.3) : dirtPx(x, y, r));
tile('pale_spruce_leaves', (x, y, r) => r() < 0.18 ? CLEAR : sc([78, 128, 76], 0.64 + r() * 0.36));
// fire: rising flame tongues; re-painted every animation tick (animateTextures) so the flames lick upward
const flameN = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, h = (a, b) => hash2(a & 15, b, 41);
  const a = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * fx, b = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * fx; return a + (b - a) * fy; };
const flamePx = (x, y, t, top) => {   // top: flame height scale (1 = full block)
  const u = (15 - y) / 15;                                                     // 0 bottom .. 1 top
  const n = flameN(x * 0.55, y * 0.45 + t * 9) * 0.65 + flameN(x * 1.3 + 7, y * 0.9 + t * 15) * 0.35;
  const v = n * 1.25 - u / top * 1.05 + 0.18 * (1 - Math.abs(x - 7.5) / 8);
  if (v < 0.12) return CLEAR;
  return v > 0.75 ? [255, 226, 130] : v > 0.52 ? [252, 168, 40] : v > 0.3 ? [232, 104, 20] : [170, 46, 10];
};
const fireFn = t => (x, y) => flamePx(x, y, t, 1);
tile('fire', fireFn(0));
const campLogs = (x, y, r) => (y === 12 || y === 15) && x > 1 && x < 14 ? sc([90, 64, 34], 0.8 + r() * 0.2) : x > 1 && x < 14 ? (x === 2 || x === 13 ? [150, 112, 66] : sc([118, 86, 50], 0.8 + r() * 0.2)) : CLEAR;
// campfire: the block tile is just the flames (the logs are real boxes in meshcore.js); the old flat art stays as the item icon
const campfireFn = t => (x, y) => flamePx(x, y, t * 0.9, 0.8);
tile('campfire', campfireFn(0));
const campIconFn = lit => (x, y, r) => {
  if (y >= 12) return campLogs(x, y, r);
  if (y === 11 && x > 3 && x < 12) return lit ? ((x % 3) ? [255, 120, 30] : [120, 30, 10]) : sc([60, 56, 52], 0.8 + r() * 0.3);
  return lit && y > 2 && Math.abs(x - 7.5) < 6 ? flamePx(x, y + 4, 0.3, 0.62) : CLEAR;
};
tile('campfire_icon', campIconFn(true));
tile('campfire_out_icon', campIconFn(false));
tile('campfire_out', (x, y, r) => sc(r() < 0.3 ? [90, 86, 82] : [104, 74, 42], 0.75 + r() * 0.3));   // break particles
// log faces for the 3D campfire: bark with vertical grain, cut ends with growth rings, glowing embers, cold ash
tile('campfire_bark', (x, y, r) => { const g = Math.sin(x * 1.9 + Math.sin(y * 0.7) * 0.8) * 0.5 + 0.5; return sc(g > 0.75 ? [58, 40, 22] : [104, 74, 42], 0.75 + r() * 0.3); });
const ringPx = (x, y, r, lit) => {
  const d = Math.hypot(x - 7.5, y - 7.5);
  if (d > 7.2) return sc([70, 48, 26], 0.8 + r() * 0.2);                                   // bark rim
  if (lit && d > 5.6) return sc([40, 26, 16], 0.7 + r() * 0.3);                            // charred edge
  return sc(Math.floor(d * 1.15) % 2 ? [176, 136, 84] : [148, 108, 62], 0.88 + r() * 0.14);
};
tile('campfire_end', (x, y, r) => ringPx(x, y, r, false));
tile('campfire_end_lit', (x, y, r) => ringPx(x, y, r, true));
tile('campfire_ember', (x, y, r) => { const v = r(); return v < 0.35 ? [255, 150 + (r() * 60 | 0), 40] : v < 0.7 ? [220, 70, 16] : sc([70, 22, 10], 0.7 + r() * 0.4); });
tile('campfire_ash', (x, y, r) => sc(r() < 0.3 ? [90, 86, 82] : [52, 50, 48], 0.75 + r() * 0.35));

// ---------- farming: farmland, crops, beds ----------
const farmTop = wet => (x, y, r) => {
  const base = wet ? [86, 56, 34] : [126, 86, 54], fur = (y & 3) < 2 ? 0.76 : 1;
  return sc(base, fur * (0.9 + r() * 0.14) - (hash2(x, y, wet ? 1981 : 1980) < 0.05 ? 0.1 : 0));
};
tile('farmland_top', farmTop(false));
tile('farmland_wet_top', farmTop(true));
const farmSide = wet => (x, y, r) => y < 4 ? sc(wet ? [78, 50, 30] : [112, 76, 48], 0.88 + r() * 0.12) : dirtPx(x, y, r);
tile('farmland_side', farmSide(false));
tile('farmland_wet_side', farmSide(true));
const CROP_G = [[62, 132, 42], [44, 100, 30], [120, 180, 70]];
const wheatPx = stage => (x, y, r) => {
  const cx = [3, 6, 10, 13], hgt = [4, 7, 10, 13][stage];
  for (let i = 0; i < 4; i++) {
    const c = cx[i], h = hgt + (i % 2), top = 15 - h;
    if (stage >= 2 && y <= top + 2 && Math.abs(x - c) <= 1) return sc(stage === 3 ? [222, 188, 76] : [150, 182, 82], 0.82 + r() * 0.24);
    if (x === c && y >= top) return sc(stage === 3 ? [188, 158, 58] : CROP_G[0], 0.78 + r() * 0.26);
    if (stage > 0 && Math.abs(y - (top + 4)) <= 1 && Math.abs(x - c) === 1) return sc(CROP_G[1], 0.85 + r() * 0.2);
  }
  return CLEAR;
};
const rootPx = (stage, rootCol) => (x, y, r) => {
  const cx = [3, 6, 10, 13], hgt = [3, 6, 9, 12][stage];
  for (let i = 0; i < 4; i++) {
    const c = cx[i], top = 15 - (hgt + (i % 2));
    if (x === c && y >= top) return sc(CROP_G[0], 0.8 + r() * 0.25);
    if (stage > 0 && Math.abs(x - c) <= 1 && Math.abs(y - (top + 3)) <= 1) return sc(CROP_G[1], 0.82 + r() * 0.25);
    if (stage > 1 && Math.abs(x - c) <= 1 && Math.abs(y - (top + 6)) <= 1) return sc(CROP_G[2], 0.82 + r() * 0.2);
    if (stage === 3 && y >= 13 && Math.abs(x - c) <= 1) return sc(rootCol, 0.8 + r() * 0.25);
  }
  return CLEAR;
};
for (let s = 0; s < 4; s++) {
  tile('wheat_' + s, wheatPx(s), 1990 + s);
  tile('carrot_' + s, rootPx(s, [232, 122, 38]), 1995 + s);
  tile('potato_' + s, rootPx(s, [158, 112, 66]), 2000 + s);
}
const BED_RED = [178, 44, 50], BED_RED_D = [138, 30, 38], BED_WOOD = [126, 92, 54];
tile('bed_top', (x, y, r) => {
  if (x === 0 || y === 0 || x === 15 || y === 15) return sc(BED_WOOD, 0.92 + r() * 0.08);
  if (x % 5 === 0 || y % 5 === 0) return sc(BED_RED_D, 0.9 + r() * 0.1);
  return sc(BED_RED, 0.88 + r() * 0.16);
});
tile('bed_top_head', (x, y, r) => {
  if (x === 0 || y === 0 || x === 15 || y === 15) return sc(BED_WOOD, 0.92 + r() * 0.08);
  if (y < 7 && x > 2 && x < 13) return sc([238, 234, 222], (y < 5 ? 1 : 0.9) * (0.95 + r() * 0.05));
  if (x % 5 === 0 || y % 5 === 0) return sc(BED_RED_D, 0.9 + r() * 0.1);
  return sc(BED_RED, 0.88 + r() * 0.16);
});
tile('bed_side', (x, y, r) => {
  if (y < 5) return sc(BED_RED, 0.86 + r() * 0.16 - (x % 4 === 0 ? 0.1 : 0));
  if (y === 5) return sc(BED_RED_D, 0.9);
  if (x === 0 || x === 15) return sc([110, 80, 48], 0.9 + r() * 0.1);
  return sc([170, 132, 84], 0.88 + r() * 0.12);
});

// ---------- crack overlays ----------
{
  const rr = mulberry(777), paths = [];
  for (let k = 0; k < 10; k++) {
    const pts = []; let x = 8 + (rr() - 0.5) * 8, y = 8 + (rr() - 0.5) * 8, a = rr() * 6.28;
    for (let s = 0; s < 4 + k; s++) { pts.push((y | 0) * 16 + (x | 0)); a += (rr() - 0.5) * 1.4; x = Math.max(0, Math.min(15, x + Math.cos(a))); y = Math.max(0, Math.min(15, y + Math.sin(a))); }
    paths.push(pts);
  }
  for (let s = 0; s < 10; s++) {
    const set = new Set(); for (let k = 0; k <= s; k++) paths[k].forEach(p => set.add(p));
    tile('crack' + s, (x, y) => set.has(y * 16 + x) ? [25, 25, 25, 210] : CLEAR);
  }
}

// ---------- item sprites ----------
// Pixel-art painter: rows of chars -> colours, with automatic Minecraft-style dark outline + top-left lighting.
// pal[ch] = [r,g,b] | (x,y,rnd)=>[r,g,b]; chars listed in opt.raw skip outline/shading; opt.out = outline colour or factor.
function paint(name, src, pal, opt = {}) {
  const rnd = mulberry(name.length * 131 + name.charCodeAt(0) * 17 + (name.charCodeAt(name.length - 1) || 0) * 7);
  const ch = [];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = typeof src === 'function' ? src(x, y) : ((src[y] || '')[x] || '.');
    ch.push(c === ' ' ? '.' : c);
  }
  const raw = opt.raw || '', at = (x, y) => (x < 0 || y < 0 || x > 15 || y > 15) ? '.' : ch[y * 16 + x];
  const solid = (x, y) => { const c = at(x, y); return c !== '.' && !raw.includes(c); };
  const out = [];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = at(x, y);
    if (c === '.') { out.push(CLEAR); continue; }
    const p = pal[c]; let col = typeof p === 'function' ? p(x, y, rnd) : p;
    if (!col) { out.push(CLEAR); continue; }
    if (!raw.includes(c) && opt.out !== false) {
      const edge = !solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1);
      if (edge) col = Array.isArray(opt.out) ? opt.out : sc(col, opt.out || 0.42);
      else if (opt.shade !== false) {
        // light from the top-left: interior pixels near an up-left edge get brighter, near a down-right edge darker
        let l = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if ((dx || dy) && (!solid(x + dx * 2, y + dy * 2) || !solid(x + dx, y + dy))) l += -(dx + dy);
        }
        col = sc(col, l > 0 ? 1.16 : l < 0 ? 0.8 : 1);
      }
    }
    out.push(col);
  }
  texPainting = true;   // item sprites carry their own outline/bevel shading
  try { return tile(name, (x, y) => out[y * 16 + x]); } finally { texPainting = false; }
}
const jit = (c, a = 0.06) => (x, y, r) => sc(c, 1 - a + r() * a * 2);
// wooden handle along the x+y=15 diagonal: light, mid, dark bands (c = x + y)
const HANDLE = [[150, 114, 58], [110, 82, 38], [58, 41, 17]];
const handleCol = (x, y) => HANDLE[Math.max(0, Math.min(2, x + y - 14))];
// mirror the upper-left triangle across the handle diagonal (pickaxe head is symmetric about it)
const mirrorDiag = rows => (x, y) => x + y <= 15 ? ((rows[y] || '')[x] || '.') : ((rows[15 - x] || '')[15 - y] || '.');
const PICK = mirrorDiag([
  '................',
  '...HHHHHHH......',
  '..HHHHHHHHHH....',
  '.HHHHHHHHHHHH...',
  '.HHHH..HHHSH....',
  '.HHH.....SS.....',
  '.HH.....SS......',
  '.H.....SS.......',
  '......SS........',
  '.....SS.........',
  '....SS..........',
  '...SS...........',
  '..SS............',
  '.SS.............',
  'SS..............',
  'S...............']);
// axe: wedge blade on the upper-left of the handle top, small poll on the other side
const AXE = (x, y) => {
  const a = x - y, c = x + y, w = { 1: 2, 2: 4, 3: 6, 4: 7, 5: 8, 6: 8, 7: 7, 8: 4 }[a];
  if (w && c >= 14 - w && c <= 13) return 'H';
  if (a >= 3 && a <= 6 && c === 17) return 'H';
  if (a >= -15 && a <= 10 && c >= 14 && c <= 16) return a >= 2 && a <= 8 && c === 16 ? 'H' : 'S';
  return '.';
};
// a = x - y runs along the tool, c = x + y across it
const SHOVEL = (x, y) => {
  const a = x - y, c = x + y;
  if (a >= 2 && a <= 13 && Math.abs(c - 15) <= [3, 4, 4, 4, 4, 4, 4, 4, 4, 3, 2, 1][a - 2]) return 'H';
  if (a >= -15 && a <= 1 && c >= 14 && c <= 16) return 'S';
  return '.';
};
const SWORD = (x, y) => {
  const a = x - y, c = x + y;
  if (a === 13 && c === 15) return 'E';
  if (a >= -3 && a <= 12 && c >= 13 && c <= 17) return c === 13 || c === 17 || (a === 12 && c !== 15) ? 'E' : c === 14 ? 'L' : c === 15 ? 'M' : 'D';
  if (a >= -6 && a <= -4 && c >= 10 && c <= 20) return 'G';
  if (a >= -12 && a <= -7 && c >= 14 && c <= 16) return 'S';
  if (a >= -15 && a <= -13 && c >= 13 && c <= 17) return 'P';
  return '.';
};
const STICK = HANDLE[1], STICKD = HANDLE[2];
const MATS = {
  wood: { c: [166, 130, 76], o: [66, 47, 22] }, stone: { c: [140, 140, 138], o: [54, 54, 54] }, iron: { c: [220, 220, 220], o: [82, 82, 82] },
  gold: { c: [252, 222, 74], o: [150, 96, 14] }, diamond: { c: [84, 234, 216], o: [16, 100, 94] } };
for (const m in MATS) {
  const M = MATS[m], hp = { H: jit(M.c), S: handleCol }, o = { raw: 'S', out: M.o };
  paint(m + '_pickaxe', PICK, hp, o); paint(m + '_axe', AXE, hp, o); paint(m + '_shovel', SHOVEL, hp, o);
  paint(m + '_sword', SWORD, { E: M.o, L: sc(M.c, 1.18), M: sc(M.c, 0.98), D: sc(M.c, 0.72), G: sc(M.o, 1.25), S: handleCol, P: M.o }, { raw: 'ELMDGSP' });
}
// hoe: a short right-angled blade on the upper end of the handle
const HOE = (x, y) => {
  const a = x - y, c = x + y;
  if (a >= -15 && a <= 2 && c >= 14 && c <= 16) return 'S';
  if (a >= 2 && a <= 12 && c >= 10 && c <= 13) return 'H';
  if (a >= 2 && a <= 4 && c >= 8 && c <= 12) return 'H';
  return '.';
};
for (const m in MATS) paint(m + '_hoe', HOE, { H: jit(MATS[m].c), S: handleCol }, { raw: 'S', out: MATS[m].o });
paint('stick', (x, y) => { const a = x - y, c = x + y; return a >= -11 && a <= 11 && c >= 14 && c <= 16 ? 'S' : '.'; }, { S: handleCol }, { raw: 'S' });
const INGOT = [
  '', '', '', '',
  '.......TTTTTTT..',
  '......TTTTTTTTR.',
  '.....TTTTTTTTRR.',
  '....TTTTTTTTRRR.',
  '...FFFFFFFFRRR..',
  '..FFFFFFFFFRR...',
  '..FFFFFFFFFR....',
  '..FFFFFFFFF.....'];
const ingotPal = c => ({ T: jit(sc(c, 1.12), 0.04), F: jit(sc(c, 0.88), 0.04), R: jit(sc(c, 0.66), 0.04) });
paint('iron_ingot', INGOT, ingotPal(MATS.iron.c), { out: MATS.iron.o, shade: false });
paint('gold_ingot', INGOT, ingotPal(MATS.gold.c), { out: MATS.gold.o, shade: false });
paint('diamond', [
  '', '', '',
  '.....HHHHHH.....',
  '....HWLHHHHH....',
  '...HWLHHHHHHH...',
  '..HLLHHHHHHHHH..',
  '..DHHHHHHHHHHD..',
  '...DHHHHHHHHD...',
  '....DHHHHHHD....',
  '.....DHHHHD.....',
  '......DHHD......',
  '.......DD.......'], { H: jit(MATS.diamond.c, 0.04), W: [235, 255, 252], L: [170, 250, 240], D: sc(MATS.diamond.c, 0.7) }, { out: MATS.diamond.o, shade: false });
paint('coal', [
  '', '', '',
  '......CCCC......',
  '....CCCCCCCC....',
  '...CCWCCCCCCC...',
  '..CCWCCCCCCCCC..',
  '..CCCCCCCCCCCCC.',
  '.CCCCCCCCCCCCCC.',
  '.CCCCCCCCCCCCC..',
  '..CCCCCCCCCCCC..',
  '..CCCCCCCCCCC...',
  '...CCCCCCCCC....',
  '.....CCCCC......'], { C: (x, y, r) => { const v = [38, 46, 54, 62][(r() * 4) | 0]; return [v, v, v]; }, W: [120, 120, 124] }, { out: [14, 14, 14] });
const CHOP = [
  '', '',
  '........wwww....',
  '......wwppppw...',
  '.....wppppppPw..',
  '....wppppppppPw.',
  '...wppLppppppPw.',
  '..wpLLppppppPPw.',
  '..wpLpppppppPw..',
  '..wppppppppPPw..',
  '..wppppppPPPw...',
  '...wwpppPPww....',
  '.....wwwww......'];
paint('porkchop', CHOP, { w: [250, 214, 206], p: jit([236, 142, 146]), P: [200, 104, 110], L: [255, 186, 186] }, { out: [140, 62, 66] });
paint('cooked_porkchop', CHOP, { w: [226, 186, 124], p: jit([176, 108, 60]), P: [130, 72, 36], L: [206, 146, 90] }, { out: [70, 36, 14] });
const BEEF = [
  '', '',
  '.......bbbbb....',
  '.....bbrrrrrb...',
  '....brrmrrrrrb..',
  '...brrrmmrrrRrb.',
  '..brrrrrmrrrRrb.',
  '..brrmrrrrrrRrb.',
  '..brrmmrrrmrRb..',
  '..brrrmrrrmRRb..',
  '...brrrrrrRRb...',
  '....bbrrrRbb....',
  '......bbbb......'];
paint('beef', BEEF, { b: [150, 36, 36], r: jit([208, 52, 52]), R: [168, 36, 36], m: [240, 206, 206] }, { out: [96, 20, 20] });
paint('steak', BEEF, { b: [104, 56, 26], r: jit([142, 84, 44]), R: [110, 60, 28], m: [176, 118, 72] }, { out: [54, 28, 10] });
paint('rotten_flesh', [
  '', '',
  '.....ffff.......',
  '...ffggfffff....',
  '..ffggfffFfff...',
  '..fffffffFFgff..',
  '.ffFFffgggffff..',
  '.fffFffggffFff..',
  '..ffffffffFFfff.',
  '..fggffFfffffff.',
  '...ggfffFFffgf..',
  '....fffffffggf..',
  '.....ffff.fff...'], { f: jit([160, 92, 64], 0.1), F: [120, 60, 42], g: [110, 140, 62] }, { out: [70, 40, 24] });
paint('apple', [
  '',
  '........s.......',
  '........sgg.....',
  '.......sggg.....',
  '...rrrrsrrrr....',
  '..rrRRrrrrrrr...',
  '.rrRWRrrrrrrrr..',
  '.rrWRrrrrrrrrr..',
  '.rrRrrrrrrrrdr..',
  '.rrrrrrrrrrrdr..',
  '.rrrrrrrrrrddr..',
  '..rrrrrrrrddr...',
  '..rrrrrrrdddr...',
  '...rrrddrddr....',
  '....rrr.rrr.....'], { r: jit([214, 34, 30], 0.05), R: [240, 90, 80], W: [255, 214, 206], d: [160, 20, 20], s: [96, 66, 30], g: [70, 160, 46] }, { raw: 'sg', out: [100, 10, 10] });
{ // bone: diagonal shaft with double knobs at each end
  const knobs = [[11.5, 2.5], [13.5, 4.5], [2.5, 11.5], [4.5, 13.5]];
  paint('bone', (x, y) => {
    const a = x - y, c = x + y;
    if (a >= -7 && a <= 7 && c >= 14 && c <= 16) return 'B';
    for (const [kx, ky] of knobs) if ((x + 0.5 - kx) ** 2 + (y + 0.5 - ky) ** 2 < 2.6) return 'B';
    return '.';
  }, { B: jit([236, 232, 212], 0.03) }, { out: [150, 140, 116] });
}
// farming drops
paint('seeds', [
  '', '', '',
  '.....ss.........',
  '....sSSs....ss..',
  '.....ss....sSSs.',
  '................',
  '..........ss....',
  '...ss....sSSs...',
  '..sSSs....ss....',
  '...ss...........',
  '.......ss.......',
  '......sSSs......',
  '.......ss.......'], { s: [126, 178, 74], S: [82, 132, 46] }, { out: [46, 74, 26] });
paint('wheat', [
  '', '',
  '...w...w...w....',
  '..www.www.www...',
  '...w...w...w....',
  '...g...g...g....',
  '...g..g....g....',
  '..gg..g...gg....',
  '...g..gg...g....',
  '...g...g...g....',
  '..gg...g..gg....',
  '...g...g...g....',
  '...g...g...g....'], { w: jit([224, 188, 78], 0.05), g: jit([166, 138, 52], 0.06) }, { out: [96, 72, 22] });
paint('carrot', [
  '', '',
  '.......g........',
  '......ggg.......',
  '.....g.g.g......',
  '......ggg.......',
  '.......g........',
  '......ooo.......',
  '.....ooooo......',
  '.....ooooO......',
  '......ooo.......',
  '.......o........'], { g: jit([76, 156, 52], 0.06), o: jit([236, 128, 40], 0.05), O: [170, 82, 22] }, { out: [104, 46, 10] });
paint('potato', [
  '', '',
  '.....g...g......',
  '....ggg.ggg.....',
  '.....g...g......',
  '......ooo.......',
  '.....ooooo......',
  '....ooOoooo.....',
  '....ooooooo.....',
  '.....ooooo......',
  '......ooo.......'], { g: jit([86, 154, 54], 0.06), o: jit([174, 126, 76], 0.06), O: [124, 86, 52] }, { out: [80, 54, 30] });
paint('baked_potato', [
  '', '',
  '.....g...g......',
  '....ggg.ggg.....',
  '.....g...g......',
  '......OOO.......',
  '.....OooOo......',
  '....OoooOoo.....',
  '....oooOooo.....',
  '.....ooooo......',
  '......OOO.......'], { g: [110, 132, 62], o: jit([190, 134, 62], 0.06), O: [134, 84, 34] }, { out: [70, 40, 16] });
paint('bread', [
  '', '',
  '....BBBBBBBB....',
  '...BbbbbbbbbB...',
  '..BbbwbbwbbbbB..',
  '..BbbbbbbbbbbB..',
  '..BbbwbbwbbbbB..',
  '..BbbbbbbbbbbB..',
  '...BbbbbbbbbB...',
  '....BBBBBBBB....'], { B: [156, 104, 46], b: jit([214, 162, 84], 0.05), w: [244, 214, 148] }, { out: [82, 50, 18] });
paint('bone_meal', [
  '', '', '',
  '.......w........',
  '....w.www.w.....',
  '...wwwWwwwWw....',
  '..wwWwwwwwWww...',
  '..wwwwwwwwwww...',
  '...wwwwwwwww....',
  '....wwwwwww.....'], { w: jit([226, 222, 204], 0.04), W: [252, 250, 242] }, { out: [138, 132, 112] });
paint('bed', [
  '', '',
  '..WWWWWWWWWWWW..',
  '..WwwwwwwwwwwW..',
  '..WwwwwwwwwwwW..',
  '..WwwwwwwwwwwW..',
  '..WwwwwwwwwwwW..',
  '..RRRRRRRRRRRR..',
  '..RrrrrrrrrrrR..',
  '..RrrrrrrrrrrR..',
  '..RrrrrrrrrrrR..',
  '..RrrrrrrrrrrR..',
  '..RRRRRRRRRRRR..'], { W: [226, 222, 208], w: jit([244, 240, 230], 0.03), R: [138, 30, 38], r: jit([184, 48, 54], 0.05) }, { out: [78, 44, 26] });
// armour icons (same silhouette per piece, tinted per material)
const ARMOR_MATS = {
  leather: { c: [168, 112, 72], d: [104, 62, 34] }, iron: { c: [224, 224, 224], d: [116, 116, 116] },
  gold: { c: [248, 214, 74], d: [158, 110, 18] }, diamond: { c: [102, 236, 218], d: [28, 138, 126] } };
const ARMOR_SRC = {
  helmet: ['', '', '....HHHHHHHH....', '...HHHHHHHHHH...', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..HHHH....HHHH..', '..HHHH....HHHH..', '..HHHH....HHHH..', '..HHHH....HHHH..', '..DDDD....DDDD..'],
  chestplate: ['', '..HHHH....HHHH..', '.HHHHHHHHHHHHHH.', '.HHHHHHHHHHHHHH.', '.HHHHHHHHHHHHHH.', '.HHHHHHHHHHHHHH.', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..DDDDDDDDDDDD..'],
  leggings: ['', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..DDDDDDDDDDDD..', '..HHHH..HHHHHH..', '..HHHH..HHHHHH..', '..HHHH..HHHHHH..', '..HHHH..HHHHHH..', '..HHHH..HHHHHH..', '..DDDD..DDDDDD..'],
  boots: ['', '', '', '..HHHH....HHHH..', '..HHHH....HHHH..', '..HHHH....HHHH..', '..HHHH....HHHH..', '..HHHH....HHHH..', '..HHHH....HHHH..', '..HHHHHHHHHHHH..', '..DDDDDDDDDDDD..'],
};
for (const m in ARMOR_MATS) {
  const P = ARMOR_MATS[m];
  for (const p in ARMOR_SRC) paint(m + '_' + p, ARMOR_SRC[p], { H: jit(P.c, 0.04), D: P.d }, { out: P.d });
}
// ranged / fishing / shears
paint('bow', [
  '', '',
  '.........BB.....',
  '.......BBBs.....',
  '.....BB..s......',
  '....BB...s......',
  '...BB....s......',
  '..BB.....s......',
  '..BB.....s......',
  '.BB......s......',
  '.BB......s......',
  '.BB......s......',
  '..BB.....s......',
  '..BB.....s......',
  '...BB....s......',
  '....BB...s......',
  '.....BBBBs......'], { B: jit([150, 108, 58], 0.05), s: [232, 232, 220] }, { out: [66, 44, 20] });
paint('shears', [
  '', '',
  '..BB........BB..',
  '.BBB........BBB.',
  '.BB..........BB.',
  '..BB........BB..',
  '...BB......BB...',
  '....BB....BB....',
  '.....BB..BB.....',
  '......BBBB......',
  '.......PP.......',
  '......BBBB......',
  '.....BB..BB.....',
  '....BB....BB....',
  '...BB......BB...',
  '..BB........BB..',
  '.BB..........BB.'], { B: jit([206, 210, 216], 0.04), P: [54, 58, 64] }, { out: [72, 76, 84] });
paint('fishing_rod', [
  '', '',
  '............r...',
  '...........rr...',
  '..........ss....',
  '.........s......',
  '........s.......',
  '.......s........',
  '......s.........',
  '.....B..........',
  '....B...........',
  '...B............',
  '..B.............',
  '..B.............',
  '.B..............',
  'B...............'], { B: jit([150, 108, 58], 0.05), s: [228, 228, 216], r: [224, 54, 54] }, { out: [66, 44, 20] });
const fishSprite = (name, body, tail, dark) => paint(name, (x, y) => {
  const dx = (x - 9) / 5.6, dy = (y - 7) / 3.3;
  if (dx * dx + dy * dy <= 1) return x === 7 && y === 6 ? 'e' : 'b';
  if (x >= 2 && x < 6 && Math.abs(y - 7) <= (6 - x) * 0.65 + 0.4) return 't';
  return '.';
}, { b: jit(body, 0.05), t: jit(tail, 0.05), e: [22, 26, 32] }, { out: dark });
fishSprite('cod', [126, 154, 174], [90, 120, 140], [54, 74, 88]);
fishSprite('cooked_cod', [198, 164, 112], [158, 124, 76], [104, 76, 40]);
fishSprite('salmon', [222, 112, 92], [188, 80, 70], [126, 48, 40]);
fishSprite('cooked_salmon', [204, 136, 84], [170, 104, 58], [110, 62, 28]);
paint('string', [
  '', '',
  '..........ss....',
  '.........s..S...',
  '........s...S...',
  '........s..S....',
  '.........sS.....',
  '........s.......',
  '.......s........',
  '......s..ss.....',
  '.....s..s..S....',
  '....s...s..S....',
  '...s.....SS.....',
  '..s.............'], { s: [244, 244, 244], S: [196, 196, 204] }, { raw: 'sS' });
paint('gunpowder', (x, y) => {
  const dx = (x + 0.5 - 8) / 6.5, dy = (y + 0.5 - 10.5) / 4.2, d = dx * dx + dy * dy;
  return d < 1 && (d < 0.7 || hash2(x, y, 9) > 0.35) ? 'g' : (d < 1.5 && hash2(x, y, 11) > 0.8 ? 'g' : '.');
}, { g: (x, y, r) => { const v = [58, 80, 100, 124, 150][(r() * 5) | 0]; return [v, v, v * 1.04]; } }, { raw: 'g' });
paint('leather', [
  '', '',
  '..LLL......LLL..',
  '..LLLLLLLLLLLL..',
  '...LLLLLLLLLL...',
  '...LLLLLLLLLL...',
  '...LLLLLLLLLL...',
  '..LLLLLLLLLLLL..',
  '..LLLLLLLLLLLL..',
  '...LLLLLLLLLL...',
  '...LLLLLLLLLL...',
  '..LLLLLLLLLLLL..',
  '..LLL......LLL..'], { L: jit([160, 94, 48], 0.07) }, { out: [84, 44, 18] });
paint('arrow', (x, y) => {
  const a = x - y, c = x + y;
  if (a >= 7 && a <= 13 && Math.abs(c - 15) <= Math.min(3, 13 - a)) return a >= 12 || Math.abs(c - 15) >= 2 ? 'F' : 'f';
  if (a >= -9 && a <= 6 && c >= 15 && c <= 16) return c === 15 ? 'S' : 's';
  if (a >= -14 && a <= -8 && c >= 12 && c <= 18) return Math.abs(c - 15) >= 2 ? 'W' : 'w';
  return '.';
}, { F: [74, 74, 78], f: [150, 150, 156], S: [150, 114, 58], s: [92, 66, 30], W: [236, 236, 236], w: [190, 190, 196] }, { raw: 'FfSsWw' });

// ---------- round 8: Nether & End (appended so existing tile indices never move) ----------
const netherrackPx = (x, y, r) => sc(hash2(x, y, 621) < 0.15 ? [150, 60, 60] : [110, 40, 40], 0.75 + noise2(x / 2, y / 2, 622) * 0.35 + r() * 0.1);
// nylium: a spongy fungal carpet. c0 dark, c1 body, c2 bright specks
const nyliumPx = (c0, c1, c2, s) => (x, y, r) => {
  const n = noise2(x / 2.2, y / 2.2, s) * 0.6 + noise2(x / 1.1, y / 1.1, s + 1) * 0.4;
  if (hash2(x, y, s + 2) < 0.07) return sc(c2, 0.9 + r() * 0.15);
  return sc(n < 0.38 ? c0 : c1, 0.8 + n * 0.35 + r() * 0.08);
};
const crimsonNyl = nyliumPx([96, 12, 18], [150, 22, 28], [215, 70, 60], 801), warpedNyl = nyliumPx([14, 76, 72], [26, 122, 112], [70, 200, 170], 811);
tile('crimson_nylium', crimsonNyl);
tile('warped_nylium', warpedNyl);
const nylSide = top => (x, y, r) => {
  const lip = 3 + ((hash2(x, 0, 821) * 3) | 0) + (hash2(x, 1, 822) < 0.2 ? 2 : 0);   // ragged overhang with the odd long drip
  return y < lip ? top(x, y, r) : netherrackPx(x, y, r);
};
tile('crimson_nylium_side', nylSide(crimsonNyl));
tile('warped_nylium_side', nylSide(warpedNyl));
// stems: vertical fibrous bark with faintly glowing veins
const stemPx = (bark, vein, s) => (x, y, r) => {
  const col = hash2(x, 0, s), wav = Math.sin(y * 0.8 + col * 9) * 0.5 + 0.5;
  if (col < 0.18 && wav > 0.35) return sc(vein, 0.85 + r() * 0.2);
  return sc(bark, 0.62 + col * 0.3 + (x % 3 === 0 ? -0.1 : 0) + r() * 0.1);
};
tile('crimson_stem', stemPx([104, 34, 58], [220, 90, 70], 831));
tile('warped_stem', stemPx([42, 76, 88], [70, 225, 190], 841));
const stemTop = (bark, core, ring, s) => (x, y, r) => {
  const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
  if (d > 6) return stemPx(bark, ring, s)(x, y, r);
  return sc(Math.floor(d) % 2 ? core : cmix(core, ring, 0.35), 0.85 + r() * 0.12);
};
tile('crimson_stem_top', stemTop([104, 34, 58], [150, 70, 90], [210, 110, 110], 831));
tile('warped_stem_top', stemTop([42, 76, 88], [50, 110, 110], [80, 180, 160], 841));
// wart blocks: lumpy fleshy cubes
const wartPx = (c0, c1, s) => (x, y, r) => {
  const n = noise2(x / 2.5, y / 2.5, s), m = noise2(x / 1.3, y / 1.3, s + 1);
  return sc(cmix(c0, c1, n), 0.72 + m * 0.4 + r() * 0.06 - (hash2(x, y, s + 2) < 0.06 ? 0.25 : 0));
};
tile('nether_wart_block', wartPx([100, 6, 8], [168, 22, 22], 851));
tile('warped_wart_block', wartPx([14, 104, 104], [30, 164, 150], 861));
// fungi: a little mushroom sprite (cap with spots on a thin pale stalk)
const fungusPx = (cap, spot, stalk, s) => (x, y, r) => {
  const cx = x - 7.5;
  if (y >= 3 && y <= 7) { const w = y === 3 ? 3 : y === 4 ? 5 : 6; if (Math.abs(cx) <= w) return hash2(x, y, s) < 0.22 ? sc(spot, 0.95 + r() * 0.1) : sc(cap, (y === 7 ? 0.7 : 0.85) + r() * 0.2); }
  if (y > 7 && Math.abs(cx) <= 1 && y < 16) return sc(stalk, 0.8 + r() * 0.2 - (y > 13 ? 0.1 : 0));
  return CLEAR;
};
tile('crimson_fungus', fungusPx([170, 25, 30], [255, 180, 80], [220, 180, 160], 871));
tile('warped_fungus', fungusPx([20, 140, 130], [255, 140, 60], [200, 190, 180], 881));
// roots: tufts of thin curling blades
const rootsPx = (c, s) => (x, y, r) => {
  for (let k = 0; k < 5; k++) {
    const bx = 2 + k * 3 + ((hash2(k, 0, s) * 2) | 0), top = 3 + ((hash2(k, 1, s) * 7) | 0), sway = Math.round(Math.sin(y * 0.5 + k) * 1.2 * (1 - y / 16));
    if (y >= top && x === bx + sway) return sc(c, 0.7 + (16 - y) / 40 + r() * 0.15);
  }
  return CLEAR;
};
tile('crimson_roots', rootsPx([180, 30, 45], 891));
tile('warped_roots', rootsPx([30, 170, 150], 901));
tile('weeping_vines', (x, y, r) => {
  const cx = 7 + Math.round(Math.sin(y * 0.7) * 1.5);
  if (Math.abs(x - cx) <= 1) return sc(hash2(x, y, 911) < 0.2 ? [230, 80, 60] : [150, 20, 30], 0.8 + r() * 0.2);
  if (Math.abs(x - cx) === 2 && hash2(x, y, 912) < 0.35) return sc([120, 15, 25], 0.8 + r() * 0.2);
  return CLEAR;
});
// soul sand: brown grains with ghostly hollow "faces"; soul soil: finer and darker
tile('soul_sand', (x, y, r) => {
  const fx = x % 8, fy = y % 8, ox = (y >> 3) % 2 ? 4 : 0, qx = (x + ox) % 8;
  const eye = (fy === 2 || fy === 3) && (qx === 2 || qx === 5), mouth = fy === 5 && qx >= 3 && qx <= 4;
  if (eye || mouth) return sc([52, 38, 30], 0.85 + r() * 0.1);
  return sc([92, 70, 54], 0.78 + noise2(x / 2, y / 2, 921) * 0.3 + r() * 0.1 + (fx === 0 ? -0.04 : 0));
});
tile('soul_soil', (x, y, r) => sc(hash2(x, y, 931) < 0.1 ? [100, 80, 64] : [76, 58, 46], 0.8 + noise2(x / 2.5, y / 2.5, 932) * 0.3 + r() * 0.08));
// nether ores
const netherOre = (col, s, n = 6) => {
  const rr = mulberry(s), blobs = [];
  for (let i = 0; i < n; i++) blobs.push([1.5 + rr() * 13, 1.5 + rr() * 13, 0.8 + rr() * 0.8]);
  return (x, y, r) => {
    for (const b of blobs) { const dx = x - b[0], dy = y - b[1]; if (dx * dx + dy * dy < b[2] * b[2] * 1.4) return sc(col, 0.8 + r() * 0.3); }
    return netherrackPx(x, y, r);
  };
};
tile('nether_quartz_ore', netherOre([236, 226, 214], 941, 7));
tile('nether_gold_ore', netherOre([250, 205, 60], 951, 8));
tile('ancient_debris_side', (x, y, r) => {
  const ring = (y % 5 === 0) ? -0.18 : 0, c = hash2(x, y >> 2, 961) < 0.25 ? [120, 90, 80] : [92, 64, 58];
  return sc(c, 0.75 + ring + noise2(x / 2, y / 3, 962) * 0.3 + r() * 0.08);
});
tile('ancient_debris_top', (x, y, r) => {
  const d = Math.hypot(x - 7.5, y - 7.5);
  return sc(Math.floor(d * 0.9) % 2 ? [110, 80, 72] : [84, 58, 52], 0.8 + r() * 0.15);
});
// magma: dark crust plates separated by glowing cracks (re-painted in animateTextures for a slow pulse)
// The 9 crack centres are unrolled with their 3x3 tile-wrap copies once per repaint, and the per-pixel search compares
// squared distances (one sqrt pair at the end, not 81 Math.hypot calls); the pixel writes reuse one array. Same pixels.
const magmaFn = ph => {
  const rr = mulberry(9711), xs = new Float32Array(81), ys = new Float32Array(81), out = [0, 0, 0, 255];
  for (let i = 0; i < 9; i++) {
    const px = rr() * 16, py = rr() * 16; let n = i * 9;
    for (let ox = -16; ox <= 16; ox += 16) for (let oy = -16; oy <= 16; oy += 16) { xs[n] = px + ox; ys[n] = py + oy; n++; }
  }
  return (x, y, r) => {
    const X = x + 0.5, Y = y + 0.5; let d1 = 1e9, d2 = 1e9;
    for (let i = 0; i < 81; i++) {
      const dx = X - xs[i], dy = Y - ys[i], d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const e = Math.sqrt(d2) - Math.sqrt(d1), pulse = 0.85 + 0.15 * Math.sin(ph * 2 + x * 0.4 + y * 0.3);
    if (e < 1.2) { const f = (1.05 - e * 0.35) * pulse; out[0] = 255 * f; out[1] = 150 * f; out[2] = 40 * f; }
    else if (e < 2.0) { const f = 0.8 * pulse; out[0] = 200 * f; out[1] = 70 * f; out[2] = 20 * f; }
    else { const f = 0.75 + noise2(x / 2, y / 2, 972) * 0.3 + r() * 0.08; out[0] = 74 * f; out[1] = 28 * f; out[2] = 16 * f; }
    return out;
  };
};
tile('magma', magmaFn(0));
// nether portal: swirling violet sheet (animated in animateTextures)
const portalFn = ph => (x, y, r) => {
  const u = x - 7.5, v = y - 7.5, a = Math.atan2(v, u), d = Math.hypot(u, v);
  const sw = Math.sin(a * 2 + d * 0.9 - ph * 3) * 0.5 + 0.5, sw2 = Math.sin(a * 3 - d * 0.6 + ph * 2.1 + 1.3) * 0.5 + 0.5;
  const n = noise2((x + ph * 4) / 3, (y - ph * 2.5) / 3, 981);
  const t = sw * 0.5 + sw2 * 0.3 + n * 0.35;
  const c = t > 0.85 ? [236, 170, 255] : t > 0.62 ? [170, 70, 240] : t > 0.4 ? [110, 30, 200] : [70, 10, 150];
  return [c[0], c[1], c[2], 170 + t * 70];
};
tile('nether_portal', portalFn(0));
// end portal: a window onto drifting starfields in three parallax layers
const endPortalFn = ph => (x, y, r) => {
  let c = [8, 14, 22];
  const lay = [[0.6, 991, [40, 110, 110]], [1.0, 992, [110, 190, 170]], [1.6, 993, [200, 240, 230]]];
  for (const [sp, s, col] of lay) {
    const sx = (x + Math.floor(ph * sp * 3)) & 15, sy = (y + Math.floor(ph * sp * 1.7)) & 15;
    if (hash2(sx, sy, s) < 0.06 + 0.03 * sp) c = cmix(c, col, 0.8);
  }
  const g = noise2((x + ph * 1.3) / 5, (y + ph * 0.7) / 5, 994);
  return cmix(c, [20, 60, 70], g * 0.35);
};
tile('end_portal', endPortalFn(0));
tile('end_portal_frame_side', (x, y, r) => {
  if (y < 3) return sc([60, 120, 96], (y === 2 ? 0.7 : 0.95) + r() * 0.1);
  return sc(hash2(x, y, 1001) < 0.12 ? [200, 200, 150] : [222, 225, 165], 0.8 + noise2(x / 2.5, y / 2.5, 1002) * 0.15 + r() * 0.05);
});
tile('end_portal_frame_top', (x, y, r) => {
  const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)), e = Math.hypot(x - 7.5, y - 7.5);
  if (e < 2) return e < 1 ? [20, 40, 30] : [60, 200, 150];            // the eye: dark pupil, glowing green iris
  if (e < 3.3) return sc([30, 90, 70], 0.8 + r() * 0.2);
  if (d > 6.5) return sc([60, 120, 96], 0.8 + r() * 0.15);
  return sc([90, 150, 120], 0.8 + noise2(x / 2, y / 2, 1011) * 0.25 + r() * 0.08);
});
// chorus: knobbly purple stalks and pale lilac flower bulbs
tile('chorus_plant', (x, y, r) => {
  const w = Math.abs(x - 7.5);
  if (w < 3.5 || ((y === 4 || y === 11) && w < 6.5)) return sc(hash2(x, y, 1021) < 0.25 ? [150, 110, 160] : [100, 70, 110], 0.75 + r() * 0.25 - (w > 2.5 ? 0.15 : 0));
  return CLEAR;
});
tile('chorus_flower', (x, y, r) => {
  const d = Math.hypot(x - 7.5, y - 8.5);
  if (d < 6.5) { const petal = Math.sin(Math.atan2(y - 8.5, x - 7.5) * 5) > 0.3; return sc(petal ? [220, 190, 225] : [170, 130, 185], 0.8 + (1 - d / 6.5) * 0.25 + r() * 0.08); }
  if (Math.abs(x - 7.5) < 1.5 && y > 13) return sc([100, 70, 110], 0.8);
  return CLEAR;
});
tile('end_rod', (x, y, r) => {                                   // torch-shaped: a white glowing rod on a small purpur-grey base
  if (x < 7 || x > 8 || y < 6) return CLEAR;
  if (y < 8) return [255, 250, 240];
  return y > 13 ? sc([110, 90, 110], 0.9 + r() * 0.1) : sc([245, 240, 235], 0.92 + (x === 7 ? 0.08 : 0));
});
tile('crying_obsidian', (x, y, r) => {
  const base = sc([55, 35, 85], 0.5 + noise2(x / 3, y / 3, 9) * 0.6 + r() * 0.15);
  const tear = hash2(x, 0, 1031) < 0.3 && hash2(x, y >> 1, 1032) < 0.45;
  return tear ? cmix(base, [150, 60, 255], 0.75) : base;
});
tile('mirror', (x, y, r) => {                                    // 1px dark iron frame around a silvered, faintly blue glass with diagonal sheen
  if (x === 0 || y === 0 || x === 15 || y === 15) return sc([78, 80, 90], 0.9 + r() * 0.15);
  const band = (x + 15 - y) % 13, hi = band < 2 ? 1 : band === 2 ? 0.5 : 0;
  const base = sc([150, 168, 190], 0.92 + (x + y) / 30 * 0.12 + r() * 0.03);
  return cmix(base, [235, 242, 250], hi * 0.7);
});
// items
paint('flint_and_steel', [
  '', '',
  '.......SSSS.....',
  '......SsssSS....',
  '.....Ss...sS....',
  '.....S.....S....',
  '.....S.....S....',
  '......S...S.....',
  '...FFF.SSS......',
  '..FfffF.........',
  '.FffffF.........',
  '.FfffFF.........',
  '.FffFF..........',
  '..FFF...........'], { S: [150, 150, 158], s: [220, 220, 228], F: [40, 40, 44], f: [78, 78, 84] }, { out: [20, 20, 22], raw: 'Ss' });
paint('flint', [
  '', '', '',
  '.......FF.......',
  '.....FFfFF......',
  '....FfffffF.....',
  '...FfhfffffF....',
  '...FffffFfff....',
  '..FffffffffF....',
  '..FffFffffF.....',
  '...FfffffF......',
  '....FFFFF.......'], { F: [46, 46, 50], f: jit([82, 82, 90], 0.08), h: [160, 160, 170] }, { out: [18, 18, 20], raw: 'h' });
paint('quartz', [
  '', '',
  '.......W........',
  '......WQD.......',
  '..W...WQQD..W...',
  '.WQD..QQQD.WQD..',
  '.QQQD.QQQD.QQQ..',
  '..QQQDQQQDQQQ...',
  '...QQQQQQQQQ....',
  '....QQQQQQQ.....',
  '.....DDDDD......'], { W: [255, 255, 255], Q: jit([232, 222, 208], 0.05), D: [180, 165, 150] }, { out: [120, 100, 90] });
paint('ender_eye', [
  '', '', '',
  '.....GGGGGG.....',
  '....GGLLLLGG....',
  '...GGLLDDLLGG...',
  '...GLLDKKDLLG...',
  '...GLLDKKDLLG...',
  '...GGLLDDLLGG...',
  '....GGLLLLGG....',
  '.....GGGGGG.....'], { G: [26, 90, 70], L: [80, 200, 150], D: [30, 120, 90], K: [10, 20, 16] }, { out: [10, 40, 30] });
paint('chorus_fruit', [
  '', '', '', '',
  '......PPPP......',
  '....PPpPPPPP....',
  '...PpPPPPPPPP...',
  '...PPPPPPPPpP...',
  '...PPPPpPPPPP...',
  '....PPPPPPPP....',
  '.....PPPPPP.....',
  '.......SS.......'], { P: jit([150, 110, 170], 0.08), p: [210, 180, 225], S: [100, 70, 110] }, { out: [70, 45, 80] });

const BUCKET_SRC = [
  '', '', '',
  '..IIIIIIIIIIII..',
  '.IiwwwwwwwwwwiI.',
  '.IiwwwwwwwwwwiI.',
  '..IiwwwwwwwwiI..',
  '..IiiiiiiiiiiI..',
  '..IiiiiiiiiiiI..',
  '...IiiiiiiiiI...',
  '...IiiiiiiiiI...',
  '....IiiiiiiI....',
  '....IIIIIIII....'];
paint('bucket', BUCKET_SRC, { I: [120, 120, 128], i: [200, 200, 208], w: [70, 70, 76] }, { out: [40, 40, 44], raw: 'w' });
paint('water_bucket', BUCKET_SRC, { I: [120, 120, 128], i: [200, 200, 208], w: (x, y, r) => [40 + r() * 20, 90 + r() * 30, 220] }, { out: [40, 40, 44], raw: 'w' });
// coloured water buckets + dye icons (colours mirror data.js WATER_PAL; textures load before data.js)
const WPAL_ICON = { muddy: [115, 82, 44], swamp: [77, 97, 44], turquoise: [41, 189, 179], murky: [51, 102, 92], white: [249, 255, 254], orange: [249, 128, 29],
  magenta: [199, 78, 189], light_blue: [58, 179, 218], yellow: [254, 216, 61], lime: [128, 199, 31], pink: [243, 139, 170], gray: [71, 79, 82],
  light_gray: [157, 157, 151], cyan: [22, 156, 156], purple: [137, 50, 184], blue: [60, 68, 170], brown: [131, 84, 50], green: [94, 124, 22], red: [176, 46, 38], black: [29, 29, 33] };
const DYE_SRC_ICON = ['', '', '', '......oo........', '.....oddo.......', '....odddo.......', '...oddddddo.....', '..oddhdddddo....', '..oddhhddddo....',
  '..odddddddddo...', '..oddddddddddo..', '...oddddddddo...', '....oddddddo....', '.....oooooo.....'];
for (const k in WPAL_ICON) {
  const c = WPAL_ICON[k];
  paint('wbucket_' + k, BUCKET_SRC, { I: [120, 120, 128], i: [200, 200, 208], w: (x, y, r) => sc(c, 0.9 + r() * 0.2) }, { out: [40, 40, 44], raw: 'w' });
  if (!['muddy', 'swamp', 'turquoise', 'murky'].includes(k)) paint('dye_' + k, DYE_SRC_ICON, { d: jit(c, 0.07), h: sc(c, 1.35), o: sc(c, 0.45) }, { out: false });
}

// ---------- helpers ----------
let atlasCache = null;
function tileAvg(t) {
  if (!atlasCache) atlasCache = ac.getImageData(0, 0, ATLAS_PX, ATLAS_PX).data;
  let r = 0, g = 0, b = 0, n = 0; const tx = tileX(t), ty = tileY(t);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const o = ((ty + y) * ATLAS_PX + tx + x) * 4; if (atlasCache[o + 3] < 100) continue;
    r += atlasCache[o]; g += atlasCache[o + 1]; b += atlasCache[o + 2]; n++;
  }
  return n ? (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n) : 0xffffff;
}
function animateTextures(t) { tile('water', waterFn(t)); tile('lava', lavaFn(t)); tile('nether_portal', portalFn(t)); tile('end_portal', endPortalFn(t)); tile('magma', magmaFn(t)); tile('fire', fireFn(t)); tile('campfire', campfireFn(t)); }
// uv rect for a tile in the (flipY) three.js atlas texture
function tileUV(t) { return [(t % ATLAS_N) / ATLAS_N, 1 - (Math.floor(t / ATLAS_N) + 1) / ATLAS_N]; }

const ICONS = {};
function iconFor(id) {
  if (ICONS[id]) return ICONS[id];
  const d = itemDef(id), cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
  if (isBlockId(id) && d.shape === 'cube') {
    const w = 26, t = d.t, side = d.front ?? t[1];
    const face = (tl, m, shade) => {
      g.setTransform(...m);
      g.drawImage(atlas, tileX(tl), tileY(tl), 16, 16, 0, 0, 16, 16);
      if (shade) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(0,0,0,${shade})`; g.fillRect(0, 0, 16, 16); g.globalCompositeOperation = 'source-over'; }
    };
    face(side, [w / 32, w / 64, 0, w / 32, 16 - w / 2, 3 + w / 4], 0.2);
    face(t[1], [w / 32, -w / 64, 0, w / 32, 16, 3 + w / 2], 0.4);
    face(t[0], [w / 32, w / 64, -w / 32, w / 64, 16, 3], 0);
  } else if (isBlockId(id) && d.shape === 'box' && !d.icon && d.conn !== 3) {
    // isometric sub-box icon: same projection as the cube icon; each visible face draws the matching part of its tile
    const w = 26, P = (X, Y, Z) => [16 + (X - Z) * w / 2, 3 + w / 2 + (X + Z) * w / 4 - Y * w / 2];
    // per visible face: tile, shade, inverse positional UV (u,v -> 3D point on the face plane at `c`), box extents -> uv rect
    const FACE = [
      { t: 0, sh: 0, at: (b, u, v) => [1 - u, b[4], v], rect: b => [1 - b[3], 1 - b[0], b[2], b[5]] },          // +y
      { t: 1, sh: 0.4, at: (b, u, v) => [b[3], v, 1 - u], rect: b => [1 - b[5], 1 - b[2], b[1], b[4]] },        // +x
      { t: 1, sh: 0.2, at: (b, u, v) => [u, v, b[5]], rect: b => [b[0], b[3], b[1], b[4]] },                    // +z
    ];
    const ctr = b => b[0] + b[1] + b[2] + b[3] + b[4] + b[5], boxes = [...itemBoxes(id)].sort((a, b) => ctr(a) - ctr(b));
    for (const b of boxes) for (const F of [FACE[1], FACE[2], FACE[0]]) {
      const tl = d.t[F.t], [u0, u1, v0, v1] = F.rect(b); if (u1 - u0 <= 0 || v1 - v0 <= 0) continue;
      const o = P(...F.at(b, 0, 1)), pu = P(...F.at(b, 1, 1)), pv = P(...F.at(b, 0, 0));   // tile pixel (0,0), (16,0), (0,16)
      g.setTransform((pu[0] - o[0]) / 16, (pu[1] - o[1]) / 16, (pv[0] - o[0]) / 16, (pv[1] - o[1]) / 16, o[0], o[1]);
      const sx = Math.round(u0 * 16), sy = Math.round((1 - v1) * 16), sw = Math.max(1, Math.round(u1 * 16) - sx), sh = Math.max(1, Math.round((1 - v0) * 16) - sy);
      g.drawImage(atlas, tileX(tl) + sx, tileY(tl) + sy, sw, sh, sx, sy, sw, sh);
      if (F.sh) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(0,0,0,${F.sh})`; g.fillRect(sx, sy, sw, sh); g.globalCompositeOperation = 'source-over'; }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  } else {
    const tl = isBlockId(id) ? (d.icon ? TILE[d.icon] : d.t[1]) : d.tile;
    g.drawImage(atlas, tileX(tl), tileY(tl), 16, 16, 0, 0, 32, 32);
  }
  return ICONS[id] = cv.toDataURL();
}
