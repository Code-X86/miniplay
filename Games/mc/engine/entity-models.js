'use strict';
// ================= SKINS (procedural) =================
function skinTex(w, h, painter, seed) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), im = g.createImageData(w, h), r = mulberry(seed);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = painter(x, y, r), o = (y * w + x) * 4;
    im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}
const noisy = (col, amt = 0.15) => (x, y, r) => sc(col, 1 - amt + r() * amt * 2);
function faceSkin(base, draw, seed) { return skinTex(8, 8, (x, y, r) => draw(x, y, r) || sc(base, 0.9 + r() * 0.15), seed); }
const SKINS = {};
function getSkin(name) {
  if (SKINS[name]) return SKINS[name];
  let t;
  switch (name) {
    case 'pig_face': t = faceSkin([240, 160, 160], (x, y) => (y === 3 && (x === 1 || x === 6)) ? [30, 30, 30] : (y === 3 && (x === 2 || x === 5)) ? [255, 255, 255] : (y >= 5 && y <= 6 && x >= 2 && x <= 5) ? ((y === 6 && (x === 3 || x === 4)) ? [150, 80, 80] : [250, 190, 190]) : null, 1); break;
    case 'pig': t = skinTex(8, 8, noisy([240, 160, 160], 0.1), 2); break;
    case 'cow_face': t = faceSkin([80, 60, 45], (x, y) => (y === 3 && (x === 1 || x === 6)) ? [20, 20, 20] : (y >= 5 && x >= 2 && x <= 5) ? [220, 200, 190] : (x >= 3 && x <= 4 && y < 4) ? [240, 240, 240] : null, 3); break;
    case 'cow': t = skinTex(8, 8, (x, y, r) => noise2(x / 2, y / 2, 5) > 0.55 ? sc([235, 235, 235], 0.95) : sc([75, 55, 40], 0.9 + r() * 0.2), 4); break;
    case 'sheep_face': t = faceSkin([220, 200, 180], (x, y) => (y === 3 && (x === 1 || x === 6)) ? [30, 30, 30] : (y >= 5 && x >= 3 && x <= 4) ? [200, 150, 150] : null, 5); break;
    case 'wool': t = skinTex(8, 8, noisy([240, 240, 235], 0.12), 6); break;
    case 'zombie_face': t = faceSkin([90, 140, 80], (x, y) => ((y === 3 || y === 4) && (x === 1 || x === 2 || x === 5 || x === 6)) ? (y === 3 ? [20, 30, 20] : [60, 90, 50]) : (y === 6 && x >= 2 && x <= 5) ? [50, 80, 45] : null, 7); break;
    case 'zombie_skin': t = skinTex(8, 8, noisy([90, 140, 80]), 8); break;
    case 'zombie_shirt': t = skinTex(8, 8, noisy([40, 160, 170]), 9); break;
    case 'zombie_pants': t = skinTex(8, 8, noisy([60, 50, 150]), 10); break;
    case 'skel_face': t = faceSkin([200, 200, 200], (x, y) => ((y === 3 || y === 4) && (x === 1 || x === 2 || x === 5 || x === 6)) ? [30, 30, 30] : (y === 6 && x >= 2 && x <= 5 && x % 2 === 0) ? [60, 60, 60] : null, 11); break;
    case 'bone': t = skinTex(8, 8, noisy([200, 200, 195], 0.1), 12); break;
    case 'creeper_face': t = faceSkin([90, 190, 80], (x, y) => ((y >= 2 && y <= 3) && (x === 1 || x === 2 || x === 5 || x === 6)) || (y === 4 && (x === 3 || x === 4)) || (y >= 5 && y <= 6 && x >= 2 && x <= 5 && !(y === 6 && (x === 3 || x === 4))) ? [20, 30, 20] : null, 13); break;
    case 'creeper': t = skinTex(8, 8, (x, y, r) => sc([90, 190, 80], 0.6 + r() * 0.5), 14); break;
    case 'player_face': t = faceSkin([220, 170, 130], (x, y) => y < 2 ? [70, 45, 25] : (y === 4 && (x === 1 || x === 6)) ? [255, 255, 255] : (y === 4 && (x === 2 || x === 5)) ? [60, 60, 180] : (y === 6 && x >= 3 && x <= 4) ? [150, 90, 70] : null, 15); break;
    case 'player_hair': t = skinTex(8, 8, (x, y, r) => y < 3 ? sc([70, 45, 25], 0.9 + r() * 0.2) : sc([220, 170, 130], 0.95 + r() * 0.1), 16); break;
    case 'player_top': t = skinTex(8, 8, noisy([70, 45, 25]), 17); break;
    case 'player_skin': t = skinTex(8, 8, noisy([220, 170, 130], 0.08), 18); break;
    case 'player_shirt': t = skinTex(8, 8, noisy([60, 170, 200]), 19); break;
    case 'player_pants': t = skinTex(8, 8, noisy([50, 50, 140]), 20); break;
    // ---- round 4 mobs ----
    case 'chicken': t = skinTex(8, 8, noisy([245, 245, 240], 0.06), 21); break;
    case 'chicken_face': t = faceSkin([245, 245, 240], (x, y) => (y === 2 && (x === 1 || x === 6)) ? [20, 20, 20] : null, 22); break;
    case 'beak': t = skinTex(4, 4, noisy([240, 170, 40], 0.1), 23); break;
    case 'wattle': t = skinTex(4, 4, noisy([210, 40, 40], 0.1), 24); break;
    case 'chicken_leg': t = skinTex(4, 4, noisy([230, 160, 50], 0.1), 25); break;
    case 'wolf': t = skinTex(8, 8, (x, y, r) => sc(y > 5 ? [225, 220, 212] : [185, 180, 172], 0.85 + r() * 0.25), 26); break;
    case 'wolf_face': t = faceSkin([190, 185, 178], (x, y) => (y === 3 && (x === 1 || x === 6)) ? [30, 30, 30] : (y === 3 && (x === 2 || x === 5)) ? [240, 240, 240] : (y >= 5 && x >= 2 && x <= 5) ? [228, 224, 216] : null, 27); break;
    case 'wolf_angry': t = faceSkin([190, 185, 178], (x, y) => (y === 3 && (x === 1 || x === 6)) ? [200, 20, 20] : (y === 2 && x >= 1 && x <= 6 && x !== 3 && x !== 4) ? [90, 85, 80] : (y >= 5 && x >= 2 && x <= 5) ? [228, 224, 216] : null, 28); break;
    case 'snout_dark': t = faceSkin([220, 216, 208], (x, y) => (y < 3 && x >= 2 && x <= 5) ? [30, 30, 30] : null, 29); break;
    case 'fox': t = skinTex(8, 8, (x, y, r) => sc(y > 5 ? [245, 240, 230] : [225, 120, 40], 0.88 + r() * 0.2), 30); break;
    case 'fox_face': t = faceSkin([225, 120, 40], (x, y) => (y === 3 && (x === 1 || x === 6)) ? [20, 20, 20] : (y >= 4 && (x <= 1 || x >= 6)) ? [245, 240, 230] : null, 31); break;
    case 'fox_tail': t = skinTex(8, 8, (x, y, r) => sc(y > 5 ? [250, 248, 240] : [225, 120, 40], 0.88 + r() * 0.2), 32); break;
    case 'dark': t = skinTex(4, 4, noisy([40, 32, 28], 0.1), 33); break;
    case 'rabbit': t = skinTex(8, 8, noisy([150, 115, 80], 0.15), 34); break;
    case 'rabbit_face': t = faceSkin([150, 115, 80], (x, y) => (y === 3 && (x === 1 || x === 6)) ? [20, 20, 20] : (y === 5 && (x === 3 || x === 4)) ? [230, 150, 160] : (y === 6 && x >= 2 && x <= 5) ? [235, 225, 215] : null, 35); break;
    case 'rabbit_ear': t = skinTex(4, 8, (x, y, r) => (x === 1 || x === 2) && y > 1 ? [230, 160, 170] : sc([150, 115, 80], 0.9 + r() * 0.2), 36); break;
    case 'fish': t = skinTex(8, 8, (x, y, r) => sc(y < 3 ? [70, 110, 150] : y < 5 ? [120, 170, 190] : [220, 225, 215], 0.9 + r() * 0.15), 37); break;
    case 'fish_face': t = faceSkin([110, 150, 175], (x, y) => (y === 3 && (x === 1 || x === 6)) ? [10, 10, 10] : null, 38); break;
    case 'fish_fin': t = skinTex(4, 4, noisy([230, 140, 60], 0.15), 39); break;
    case 'squid': t = skinTex(8, 8, (x, y, r) => sc([40, 70, 110], 0.8 + r() * 0.35), 40); break;
    case 'squid_face': t = faceSkin([40, 70, 110], (x, y) => (y >= 3 && y <= 4 && (x === 1 || x === 6)) ? (y === 3 ? [240, 240, 240] : [15, 15, 15]) : null, 41); break;
    case 'villager_skin': t = skinTex(8, 8, noisy([190, 140, 105], 0.08), 42); break;
    case 'villager_face': t = faceSkin([190, 140, 105], (x, y) => y === 2 && x >= 1 && x <= 6 ? [80, 55, 40] : (y === 3 && (x === 1 || x === 6)) ? [255, 255, 255] : (y === 3 && (x === 2 || x === 5)) ? [40, 120, 50] : (y === 6 && x >= 2 && x <= 5) ? [120, 80, 60] : null, 43); break;
    case 'robe': t = skinTex(8, 8, (x, y, r) => sc(y === 5 ? [60, 40, 25] : [120, 80, 50], 0.85 + r() * 0.2), 44); break;
  }
  return SKINS[name] = t;
}
// ================= MODEL SKINS (Minecraft-style box UV, 16 px per block) =================
// Every model part is a box whose six faces map to the standard unfolded layout at (u,v) of its skin atlas:
//   row 1: [top w*d][bottom w*d] offset by d;  row 2: [right(-x) d*h][front(+z) w*h][left(+x) d*h][back(-z) w*h]
// Models face +z, so the anatomical right side is -x (as in Minecraft's 64x64 player skin).
const fr1 = x => x - Math.floor(x);
const hsh = (x, y, s = 0) => fr1(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);
function vn(x, y, s) { // smooth value noise 0..1
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hsh(xi, yi, s), b = hsh(xi + 1, yi, s), c = hsh(xi, yi + 1, s), d = hsh(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function boxUV(u, v, w, h, d) { return { top: [u + d, v, w, d], bot: [u + d + w, v, w, d], R: [u, v + d, d, h], F: [u + d, v + d, w, h], L: [u + d + w, v + d, d, h], B: [u + 2 * d + w, v + d, w, h] }; }
// f(face, i, j, faceW, faceH, atlasX, atlasY) -> [r,g,b(,a)] or null (transparent). Side faces: i=0 is the image left
// (R: back edge, L: front edge, B: the model's +x side), j=0 the top row. Top face: j=0 row is the back edge.
function paintBox(P, u, v, w, h, d, f) {
  const R = boxUV(u, v, w, h, d);
  for (const k in R) {
    const [x0, y0, fw, fh] = R[k];
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
      const c = f(k, i, j, fw, fh, x0 + i, y0 + j); if (!c) continue;
      const o = ((y0 + j) * P.W + x0 + i) * 4; P.d[o] = c[0]; P.d[o + 1] = c[1]; P.d[o + 2] = c[2]; P.d[o + 3] = c.length > 3 ? c[3] : 255;
    }
  }
}
const ATLAS = {};
function skinAtlas(name) {
  if (ATLAS[name]) return ATLAS[name];
  const s = SKIN_DEFS[name], cv = document.createElement('canvas'); cv.width = s.w; cv.height = s.h;
  const g = cv.getContext('2d'), im = g.createImageData(s.w, s.h), r = mulberry(s.seed);
  const P = { W: s.w, H: s.h, d: im.data, r, N: (c, a = 0.06) => sc(c, 1 - a + r() * a * 2) };
  s.paint(P); g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return ATLAS[name] = { tex: t, W: s.w, H: s.h, cv };
}
// box of w*h*d pixels at (x,y,z) px; BoxGeometry face order is +x,-x,+y,-y,+z,-z with 4 verts each (uv 0,1 / 1,1 / 0,0 / 1,0)
function sbox(par, A, u, v, w, h, d, x, y, z, o = {}) {
  const inf = o.inf || 0, geo = new THREE.BoxGeometry((w + 2 * inf) / 16, (h + 2 * inf) / 16, (d + 2 * inf) / 16);
  const R = boxUV(u, v, w, h, d), fs = o.mir ? [R.R, R.L, R.top, R.bot, R.F, R.B] : [R.L, R.R, R.top, R.bot, R.F, R.B], uv = geo.attributes.uv, e = 0.02;
  for (let f = 0; f < 6; f++) {
    const [rx, ry, rw, rh] = fs[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k; let a = uv.getX(i); const b = uv.getY(i); if (o.mir) a = 1 - a;
      uv.setXY(i, (rx + e + a * (rw - 2 * e)) / A.W, 1 - (ry + e + (1 - b) * (rh - 2 * e)) / A.H);
    }
  }
  uv.needsUpdate = true;
  const m = new THREE.Mesh(geo, entMat(A.tex, inf || o.cut ? { alphaTest: 0.5 } : {}));
  m.position.set(x / 16, y / 16, z / 16); par.add(m); return m;
}
function grp(par, x, y, z) { const g = new THREE.Group(); g.position.set(x / 16, y / 16, z / 16); par.add(g); return g; }
function limbBox(par, A, u, v, w, h, d, x, y, z, o) { const g = grp(par, x, y, z); sbox(g, A, u, v, w, h, d, 0, -h / 2, 0, o); return g; } // pivot at top
function legs4(par, A, u, v, w, h, d, x, y, z) { return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => limbBox(par, A, u, v, w, h, d, sx * x, y, sz * z, { mir: sx > 0 })); }

// ---------- skin painters ----------
function paintPlayer(P) {
  const N = P.N, S = [222, 172, 132], Sd = sc(S, 0.86), Hr = [78, 50, 28], Hl = [106, 72, 40], Hd = [52, 33, 19],
    T = [60, 170, 200], Td = sc(T, 0.74), Pt = [50, 50, 140], Pd = sc(Pt, 0.74), Sh = [66, 62, 64], Bt = [68, 45, 27];
  const hair = (x, y) => N(hsh(x, y, 3) > 0.7 ? Hl : Hr, 0.07);
  paintBox(P, 0, 0, 8, 8, 8, (k, i, j, w, h, x, y) => {
    if (k === 'top') return hair(x, y);
    if (k === 'bot') return N(Sd, 0.04);
    if (k === 'B') return j < 7 || i % 3 ? hair(x, y) : N(Sd, 0.04);
    if (k === 'R' || k === 'L') {
      const b = k === 'R' ? i : 7 - i; // 0 = back edge, 7 = front edge
      if (j < 2 || (j < 3 && b < 6) || (b < 3 && j < 7) || (b === 7 && j < 4)) return hair(x, y);
      if (b === 4 && (j === 4 || j === 5)) return N(sc(S, 0.8), 0.03); // ear
      return N(S, 0.035);
    }
    if (j === 0 || (j === 1 && (i < 4 || i === 7)) || ((i === 0 || i === 7) && j < 3)) return hair(x, y);
    if (j === 3 && (i === 1 || i === 2 || i === 5 || i === 6)) return N(Hd, 0.05);
    if (j === 4 && (i === 1 || i === 6)) return [246, 246, 246];
    if (j === 4 && (i === 2 || i === 5)) return [56, 86, 182];
    if (j === 5 && (i === 3 || i === 4)) return N(Sd, 0.02);
    if (j === 5 && (i === 1 || i === 6)) return N([230, 156, 132], 0.03);
    if (j === 6 && (i === 3 || i === 4)) return [152, 88, 78];
    if (j === 7) return N(sc(S, 0.92), 0.03);
    return N(S, 0.035);
  });
  paintBox(P, 32, 0, 8, 8, 8, (k, i, j, w, h, x, y) => { // hat layer: hair volume
    const c = N(hsh(x, y, 5) > 0.55 ? Hl : sc(Hr, 1.08), 0.08);
    if (k === 'top') return c; if (k === 'bot') return null;
    if (k === 'F') return j === 0 || (j === 1 && (i < 3 || i === 7)) ? c : null;
    if (k === 'B') return j < 6 || (j === 6 && i % 2 === 0) ? c : null;
    const b = k === 'R' ? i : 7 - i; return j === 0 || (j === 1 && b < 6) || (j < 4 && b < 2) ? c : null;
  });
  paintBox(P, 16, 16, 8, 12, 4, (k, i, j, w, h, x, y) => {
    if (k === 'top') return i >= 2 && i <= 5 && j >= 1 && j <= 2 ? N(Sd, 0.03) : N(T, 0.05);
    if (k === 'bot') return N(Pt, 0.05);
    if (j === 9) return k === 'F' && (i === 3 || i === 4) ? [210, 182, 86] : N(Bt, 0.08); // belt + buckle
    if (j > 9) return k === 'F' && i === 4 ? N(Pd, 0.03) : N(Pt, 0.05);
    if (k === 'F') {
      if (j === 0 && (i === 3 || i === 4)) return N(S, 0.03);
      if ((j === 0 && (i === 2 || i === 5)) || (j === 1 && (i === 3 || i === 4))) return N(Td, 0.03); // collar
      if (i === 4 && j >= 2 && j <= 7) return j === 3 || j === 6 ? [232, 238, 240] : N(sc(T, 0.86), 0.03); // placket + buttons
    }
    if (j === 8) return N(Td, 0.04);
    const edge = (k === 'F' || k === 'B') && (i === 0 || i === 7);
    return N(hsh(x, y, 6) > 0.84 || edge ? sc(T, 0.9) : T, 0.04);
  });
  const arm = (k, i, j) => {
    if (k === 'top') return N(T, 0.05); if (k === 'bot') return N(sc(S, 0.88), 0.03);
    if (j < 3) return N(T, 0.05); if (j === 3) return N(Td, 0.04);
    if (j === 10 && k === 'F') return N(sc(S, 0.9), 0.03);
    return N(sc(S, j === 11 ? 0.9 : j > 9 ? 0.97 : 1), 0.03);
  };
  paintBox(P, 40, 16, 4, 12, 4, arm); paintBox(P, 32, 48, 4, 12, 4, arm);
  const leg = (k, i, j, w, h, x, y) => {
    if (k === 'top') return N(Pt, 0.05); if (k === 'bot') return N([40, 38, 40], 0.05);
    if (j < 9) return N(hsh(x, y, 9) > 0.82 || (k === 'F' && j === 5) ? Pd : Pt, 0.04);
    if (j === 9) return N(sc(Pd, 0.9), 0.04);
    if (j === 10) return k === 'F' && (i === 1 || i === 2) ? [150, 150, 156] : N(Sh, 0.05);
    return N([40, 38, 40], 0.05);
  };
  paintBox(P, 0, 16, 4, 12, 4, leg); paintBox(P, 16, 48, 4, 12, 4, leg);
}
function paintZombie(P) {
  const N = P.N, G = [92, 142, 82], Gd = [64, 104, 58], Rot = [104, 98, 58], Hr = [40, 60, 36], T = [42, 158, 168], Td = sc(T, 0.7), Pt = [62, 52, 150], Pd = sc(Pt, 0.7);
  const skin = (x, y) => { const h = hsh(x, y, 17); return N(h > 0.9 ? Rot : h > 0.74 ? Gd : G, 0.06); };
  const hair = (x, y) => N(hsh(x, y, 4) > 0.6 ? sc(Hr, 1.25) : Hr, 0.08);
  paintBox(P, 0, 0, 8, 8, 8, (k, i, j, w, h, x, y) => {
    if (k === 'top') return hair(x, y); if (k === 'bot') return N(Gd, 0.05);
    if (k === 'B') return j < 3 || (j < 5 && hsh(x, y, 2) > 0.5) ? hair(x, y) : skin(x, y);
    if (k === 'R' || k === 'L') { const b = k === 'R' ? i : 7 - i; if (j < 2 || (j < 4 && b < 3)) return hair(x, y); if (b === 4 && (j === 4 || j === 5)) return N(Gd, 0.04); return skin(x, y); }
    const eye = i === 1 || i === 2 || i === 5 || i === 6;
    if (j === 0 || (j === 1 && (i < 2 || i > 5))) return hair(x, y);
    if (j === 2 && eye) return N(Gd, 0.04);
    if (j === 3 && eye) return i === 2 || i === 5 ? [16, 20, 16] : [30, 44, 30];
    if (j === 4 && eye) return N(sc(Gd, 0.85), 0.05);
    if (j === 5 && (i === 3 || i === 4)) return N(sc(Gd, 0.9), 0.03);
    if (j === 6 && i >= 2 && i <= 5) return i === 3 ? [178, 172, 134] : [34, 50, 32];
    if (j === 7 && (i === 3 || i === 4)) return N(Rot, 0.05);
    return skin(x, y);
  });
  paintBox(P, 32, 0, 8, 8, 8, (k, i, j, w, h, x, y) => { // hat layer: matted hair clumps
    if (k === 'bot') return null;
    if (k === 'top') return hsh(x, y, 23) > 0.25 ? hair(x, y) : null;
    if (k === 'F') return j === 0 && i % 3 !== 1 ? hair(x, y) : null;
    if (k === 'B') return j < 2 || (j < 4 && hsh(x, y, 24) > 0.5) ? hair(x, y) : null;
    return j === 0 || (j === 1 && hsh(x, y, 25) > 0.5) ? hair(x, y) : null;
  });
  paintBox(P, 16, 16, 8, 12, 4, (k, i, j, w, h, x, y) => { // torn shirt
    if (k === 'top') return i >= 2 && i <= 5 && j >= 1 && j <= 2 ? skin(x, y) : N(T, 0.06);
    if (k === 'bot') return N(Pt, 0.06);
    if (j >= 10) return N(hsh(x, y, 6) > 0.8 ? Pd : Pt, 0.06);
    if (j >= 7 + Math.floor(hsh(x, 3, 8) * 3) || hsh(x, y, 11) > 0.93) return skin(x, y);
    if (k === 'F' && j === 0 && (i === 3 || i === 4)) return skin(x, y);
    return N(hsh(x, y, 12) > 0.82 ? Td : T, 0.06);
  });
  paintBox(P, 16, 32, 8, 12, 4, (k, i, j, w, h, x, y) => { // jacket layer: hanging tatters
    if (k === 'top' || k === 'bot') return null;
    const len = hsh(x, 1, 21); if (len > 0.45 && j >= 7 && j <= 7 + Math.floor(len * 4)) return N(Td, 0.06);
    return null;
  });
  const arm = (k, i, j, w, h, x, y) => {
    if (k === 'top') return N(T, 0.06); if (k === 'bot') return N(Gd, 0.05);
    const sl = 2 + Math.floor(hsh(x, 0, 5) * 3); if (j < sl) return N(j === sl - 1 ? Td : T, 0.05);
    return j >= 10 ? N(Gd, 0.05) : skin(x, y);
  };
  paintBox(P, 40, 16, 4, 12, 4, arm); paintBox(P, 32, 48, 4, 12, 4, arm);
  const leg = (k, i, j, w, h, x, y) => {
    if (k === 'top') return N(Pt, 0.06); if (k === 'bot') return N(Gd, 0.05);
    const pl = 7 + Math.floor(hsh(x, 1, 7) * 3);
    if (j < pl && hsh(x, y, 13) < 0.96) return N(hsh(x, y, 14) > 0.88 ? Pd : Pt, 0.05);
    return j === 11 ? N(Gd, 0.05) : skin(x, y);
  };
  paintBox(P, 0, 16, 4, 12, 4, leg); paintBox(P, 16, 48, 4, 12, 4, leg);
}
function paintSkeleton(P) {
  const N = P.N, B0 = [210, 210, 202], Bd = [148, 148, 142], Bl = [230, 230, 224], K = [34, 34, 36];
  const bone = (x, y) => N(hsh(x, y, 101) > 0.92 ? Bd : hsh(x, y, 102) > 0.85 ? Bl : B0, 0.04);
  paintBox(P, 0, 0, 8, 8, 8, (k, i, j, w, h, x, y) => {
    if (k === 'bot') return N(Bd, 0.04);
    if (k !== 'F') return bone(x, y);
    const eye = i === 1 || i === 2 || i === 5 || i === 6;
    if (j === 2 && eye) return N(sc(B0, 0.85), 0.03);
    if ((j === 3 || j === 4) && eye) return j === 4 && (i === 2 || i === 5) ? [62, 62, 64] : K;
    if (j === 5 && (i === 3 || i === 4)) return K;
    if (j === 6 && i > 0 && i < 7) return i % 2 ? N(Bl, 0.02) : [72, 72, 74];
    if (j === 7 && i > 0 && i < 7) return N(Bd, 0.04);
    return bone(x, y);
  });
  paintBox(P, 16, 16, 8, 12, 4, (k, i, j, w, h, x, y) => { // rib cage, spine and pelvis; the rest is cut out
    if (k === 'top') return bone(x, y);
    if (k === 'bot') return i >= 1 && i <= 6 ? N(Bd, 0.05) : null;
    if (k === 'F' || k === 'B') {
      if (j === 0) return bone(x, y);
      if (i === 3 || i === 4) return j < 9 ? N(k === 'F' ? Bl : B0, 0.04) : bone(x, y);
      if (j === 2 || j === 4 || j === 6) return i >= 1 && i <= 6 ? bone(x, y) : null;
      if (j === 9 || j === 10) return i >= 1 && i <= 6 ? bone(x, y) : null;
      if (j === 11) return i <= 2 || i >= 5 ? N(Bd, 0.05) : null;
      return null;
    }
    if (j === 0 || j === 2 || j === 4 || j === 6) return N(sc(B0, 0.9), 0.05);
    if (j === 9 || j === 10) return bone(x, y);
    return null;
  });
  const limbF = (k, i, j, w, h, x, y) => j === 5 || j === 6 ? N(Bl, 0.03) : j === 11 || k === 'bot' ? N(Bd, 0.04) : bone(x, y);
  paintBox(P, 40, 16, 2, 12, 2, limbF); paintBox(P, 0, 16, 2, 12, 2, limbF);
}
function paintCreeper(P) {
  const N = P.N, cols = [[40, 94, 34], [62, 140, 50], [92, 176, 72], [140, 214, 112]], K = [14, 20, 14];
  const mot = (x, y) => { const v = vn(x / 2.2, y / 2.2, 31) * 0.55 + hsh(x, y, 32) * 0.45; return hsh(x, y, 33) > 0.97 ? N([196, 214, 186], 0.04) : N(cols[v < 0.3 ? 0 : v < 0.45 ? 1 : v < 0.72 ? 2 : 3], 0.04); };
  paintBox(P, 0, 0, 8, 8, 8, (k, i, j, w, h, x, y) => {
    if (k !== 'F') return mot(x, y);
    if ((j === 2 || j === 3) && (i === 1 || i === 2 || i === 5 || i === 6)) return K;
    if (j === 4 && (i === 3 || i === 4)) return K;
    if ((j === 5 || j === 6) && i >= 2 && i <= 5) return K;
    if (j === 7 && (i === 2 || i === 5)) return K;
    return mot(x, y);
  });
  paintBox(P, 16, 16, 8, 12, 4, (k, i, j, w, h, x, y) => mot(x, y));
  paintBox(P, 0, 16, 4, 6, 4, (k, i, j, w, h, x, y) => k === 'bot' ? N(cols[0], 0.05) : j === 5 ? sc(mot(x, y), 0.72) : mot(x, y));
}
function paintPig(P) {
  const N = P.N, Pk = [242, 168, 164], Pd = [218, 136, 136], Pl = [250, 192, 188];
  const fl = (x, y, b = Pk) => N(hsh(x, y, 41) > 0.86 ? Pd : hsh(x, y, 42) > 0.9 ? Pl : b, 0.035);
  paintBox(P, 0, 0, 8, 8, 8, (k, i, j, w, h, x, y) => {
    if (k === 'F') {
      if (j === 3 && (i === 1 || i === 6)) return [248, 248, 248];
      if (j === 3 && (i === 2 || i === 5)) return [34, 22, 24];
      if (j === 2 && ((i >= 1 && i <= 2) || (i >= 5 && i <= 6))) return N(Pd, 0.03);
      if (j === 7) return N(Pd, 0.04);
    }
    if (k === 'top') return fl(x, y, Pl); if (k === 'bot') return N(Pd, 0.04);
    return fl(x, y);
  });
  paintBox(P, 0, 16, 4, 3, 1, (k, i, j) => k === 'F' ? (j === 1 && (i === 1 || i === 2) ? [148, 76, 90] : j === 0 ? N(Pl, 0.02) : N([246, 180, 178], 0.03)) : N(Pd, 0.04));
  paintBox(P, 12, 16, 3, 3, 1, (k, i, j) => k === 'F' && j > 0 && i === 1 ? N([204, 118, 124], 0.03) : N(Pd, 0.04));
  paintBox(P, 24, 16, 1, 3, 1, () => N(Pd, 0.05));
  paintBox(P, 32, 0, 4, 6, 4, (k, i, j, w, h, x, y) => k === 'bot' ? N(i === 1 || i === 2 ? [70, 46, 46] : [96, 62, 62], 0.04) : j >= 4 ? N([122, 80, 78], 0.04) : fl(x, y));
  paintBox(P, 0, 24, 10, 8, 16, (k, i, j, w, h, x, y) => {
    if (k === 'top') return hsh(x, y, 43) > 0.96 ? N([150, 112, 92], 0.05) : fl(x, y, Pl);
    if (k === 'bot') return N(Pd, 0.04);
    return N(mixc(Pl, Pd, j / 8 + (hsh(x, y, 44) - 0.5) * 0.3), 0.03);
  });
}
function paintCow(P) {
  const N = P.N, Br = [80, 57, 40], Bd = [56, 40, 28], W = [236, 232, 226], Pk = [228, 176, 168];
  const coat = (x, y) => vn(x / 3.2, y / 2.6, 51) > 0.58 ? N(hsh(x, y, 52) > 0.8 ? sc(W, 0.93) : W, 0.03) : N(hsh(x, y, 53) > 0.8 ? Bd : Br, 0.06);
  paintBox(P, 0, 0, 8, 8, 6, (k, i, j, w, h, x, y) => {
    if (k === 'F') {
      if (j >= 5 && i >= 1 && i <= 6) { if (j === 6 && (i === 2 || i === 5)) return [108, 66, 66]; if (j === 7 && (i === 3 || i === 4)) return N(sc(Pk, 0.82), 0.03); return N(Pk, 0.03); }
      if (j === 3 && (i === 1 || i === 6)) return [22, 18, 16];
      if (j === 2 && (i === 1 || i === 6)) return N(Bd, 0.04);
      if ((i === 3 || i === 4) && j < 5) return N(W, 0.03);
      return N(hsh(x, y, 54) > 0.8 ? Bd : Br, 0.05);
    }
    if (k === 'top') return i === 3 || i === 4 ? N(W, 0.03) : N(Br, 0.06);
    return coat(x, y);
  });
  paintBox(P, 28, 0, 1, 3, 1, (k, i, j) => j === 0 || k === 'top' ? N([112, 106, 98], 0.04) : N([226, 218, 196], 0.04));
  paintBox(P, 32, 0, 1, 8, 1, (k, i, j) => N(j >= 6 ? (j === 7 ? Bd : [72, 52, 38]) : Br, 0.05));
  paintBox(P, 36, 0, 4, 2, 3, (k, i, j) => k === 'bot' && (i === 0 || i === 3) && (j === 0 || j === 2) ? N([206, 136, 136], 0.03) : N(Pk, 0.03));
  paintBox(P, 0, 44, 4, 12, 4, (k, i, j, w, h, x, y) => k === 'bot' ? N([50, 46, 44], 0.04) : j >= 10 ? N([66, 62, 58], 0.04) : j >= 7 ? N(W, 0.03) : coat(x, y));
  paintBox(P, 0, 14, 12, 10, 18, (k, i, j, w, h, x, y) => coat(x, y));
}
function paintSheep(P) {
  const N = P.N, Sk = [214, 190, 168], Sd = sc(Sk, 0.84);
  const wool = (x, y) => N(mixc([194, 192, 184], [252, 251, 246], vn(x / 1.7, y / 1.7, 61) * 0.6 + hsh(x, y, 62) * 0.4), 0.02);
  paintBox(P, 0, 0, 6, 6, 8, (k, i, j) => {
    if (k === 'F') {
      if (j === 2 && (i === 1 || i === 4)) return [30, 26, 26];
      if (j === 2 && (i === 0 || i === 5)) return [242, 242, 238];
      if (j === 4 && (i === 2 || i === 3)) return [212, 144, 146];
      if (j === 5 && (i === 2 || i === 3)) return N(sc(Sd, 0.9), 0.03);
    }
    return N(k === 'bot' ? Sd : Sk, 0.04);
  });
  paintBox(P, 28, 0, 6, 6, 8, (k, i, j, w, h, x, y) => { // woolly cap over the head (face left open)
    if (k === 'bot') return null;
    if (k === 'F') return j === 0 || (j === 1 && (i === 0 || i === 5)) ? wool(x, y) : null;
    if (k === 'R' || k === 'L') { const b = k === 'R' ? i : 7 - i; return b < 5 || j < 2 ? wool(x, y) : null; }
    return wool(x, y);
  });
  paintBox(P, 0, 14, 8, 6, 16, (k, i, j, w, h, x, y) => wool(x, y));
  paintBox(P, 0, 36, 4, 12, 4, (k, i, j, w, h, x, y) => k === 'top' ? wool(x, y) : k === 'bot' ? N([84, 72, 66], 0.04) : j < 4 ? wool(x, y) : j === 11 ? N([96, 84, 76], 0.04) : N(Sk, 0.04));
}
function paintChicken(P) {
  const N = P.N, W = [246, 246, 240], Wd = [222, 222, 214], O = [240, 168, 40], R = [210, 42, 40], K = [22, 22, 22];
  paintBox(P, 0, 0, 4, 6, 3, (k, i, j) => (j === 1 && ((k === 'F' && (i === 0 || i === 3)) || (k === 'R' && i === 2) || (k === 'L' && i === 0))) ? K : N(j > 4 ? Wd : W, 0.03));
  paintBox(P, 14, 0, 4, 2, 2, (k, i, j) => k === 'top' ? N(sc(O, 1.05), 0.03) : j === 1 && k !== 'bot' ? N(sc(O, 0.8), 0.03) : N(O, 0.04));
  paintBox(P, 14, 4, 2, 2, 2, (k, i, j) => N(j === 1 ? sc(R, 0.82) : R, 0.04));
  paintBox(P, 44, 12, 1, 2, 3, () => N(R, 0.05));
  paintBox(P, 0, 9, 6, 6, 8, (k, i, j, w, h, x, y) => k === 'bot' ? N(Wd, 0.03) : k === 'B' && j < 3 ? N([204, 204, 198], 0.04) : N(hsh(x, y, 71) > 0.8 ? Wd : W, 0.03));
  paintBox(P, 28, 9, 1, 4, 6, (k, i, j) => N(j === 3 ? [200, 200, 192] : (i + j) % 3 === 0 ? Wd : W, 0.03));
  paintBox(P, 44, 0, 1, 5, 1, () => N([232, 164, 52], 0.05));
  paintBox(P, 44, 6, 3, 1, 3, () => N([212, 144, 44], 0.05));
}
function paintWolf(P, angry) {
  const N = P.N, F = [206, 201, 193], Fd = [168, 163, 155], Fl = [234, 230, 224], D = [90, 84, 78], K = [34, 30, 30];
  const fur = (x, y) => N(hsh(x, y, 81) > 0.78 ? Fd : hsh(x, y, 82) > 0.9 ? Fl : F, 0.04);
  paintBox(P, 0, 0, 6, 6, 4, (k, i, j, w, h, x, y) => {
    if (k === 'F') {
      if (angry) {
        if (j === 1 && (i === 0 || i === 5)) return N(D, 0.03);
        if (j === 2 && (i === 1 || i === 4)) return [214, 32, 28];
        if (j === 2 && (i === 0 || i === 5)) return N(D, 0.03);
        if (j === 1 && (i === 1 || i === 4)) return N(sc(D, 1.2), 0.03);
      } else {
        if (j === 2 && (i === 1 || i === 4)) return [26, 24, 24];
        if (j === 2 && (i === 0 || i === 5)) return N(Fl, 0.03);
        if (j === 1 && (i === 1 || i === 4)) return N(Fd, 0.03);
      }
      if (j >= 4) return N(Fl, 0.03);
    }
    if (k === 'bot') return N(Fl, 0.03);
    return fur(x, y);
  });
  paintBox(P, 20, 0, 3, 3, 4, (k, i, j, w, h, x, y) => {
    if (k === 'F') return j === 0 ? K : j === 2 ? N(angry ? [150, 60, 60] : [150, 142, 136], 0.03) : N(Fl, 0.03);
    if (k === 'top') return j === h - 1 && i === 1 ? K : fur(x, y);
    if (k === 'bot') return N(Fl, 0.03);
    if (j === 2) return angry && i % 2 === 0 ? [240, 238, 232] : N([150, 142, 136], 0.03); // bared teeth when angry
    return N(j === 0 ? F : Fl, 0.03);
  });
  paintBox(P, 34, 0, 2, 2, 1, (k, i, j) => k === 'F' && j === 1 ? N([120, 100, 96], 0.03) : N(Fd, 0.04));
  paintBox(P, 0, 10, 6, 6, 9, (k, i, j, w, h, x, y) => k === 'top' ? N(hsh(x, y, 83) > 0.5 ? Fd : sc(Fd, 0.92), 0.04) : k === 'bot' || j >= 4 ? N(Fl, 0.03) : fur(x, y));
  paintBox(P, 30, 10, 8, 7, 6, (k, i, j, w, h, x, y) => k === 'bot' || (j === 6 && (i + x) % 2) ? N(Fl, 0.03) : N(mixc(F, Fl, vn(x / 1.5, y / 1.5, 84)), 0.05));
  paintBox(P, 0, 25, 2, 8, 2, (k, i, j, w, h, x, y) => k === 'bot' ? N([70, 66, 62], 0.03) : j >= 6 ? N(Fl, 0.03) : fur(x, y));
  paintBox(P, 8, 25, 2, 8, 2, (k, i, j, w, h, x, y) => j >= 6 ? N(mixc(F, D, 0.55), 0.04) : k === 'F' ? N(Fl, 0.03) : fur(x, y));
}
function paintFox(P) {
  const N = P.N, O = [226, 122, 44], Od = [192, 92, 30], W = [246, 240, 230], K = [42, 32, 30];
  const of = (x, y) => N(hsh(x, y, 91) > 0.8 ? Od : O, 0.04);
  paintBox(P, 0, 0, 8, 6, 6, (k, i, j, w, h, x, y) => {
    if (k === 'F') {
      if (j === 2 && (i === 1 || i === 6)) return [26, 20, 18];
      if (j === 1 && (i === 1 || i === 6)) return N(Od, 0.03);
      if ((j >= 3 && (i <= 2 || i >= 5)) || j === 5) return N(W, 0.03);
      return of(x, y);
    }
    if (k === 'bot' || ((k === 'R' || k === 'L') && j >= 3)) return N(W, 0.03);
    return of(x, y);
  });
  paintBox(P, 28, 0, 4, 2, 3, (k, i, j, w, h, x, y) => k === 'F' ? (j === 0 && (i === 1 || i === 2) ? K : N(W, 0.03)) : k === 'top' ? (j === h - 1 && (i === 1 || i === 2) ? K : of(x, y)) : k === 'bot' || j === 1 ? N(W, 0.03) : of(x, y));
  paintBox(P, 42, 0, 2, 2, 1, (k, i, j) => j === 0 ? K : k === 'F' ? N([70, 46, 38], 0.03) : N(Od, 0.04));
  paintBox(P, 0, 12, 6, 6, 10, (k, i, j, w, h, x, y) => k === 'bot' || ((k === 'R' || k === 'L') && j >= 5) ? N(W, 0.03) : k === 'top' ? N(Od, 0.05) : of(x, y));
  paintBox(P, 32, 12, 2, 6, 2, (k, i, j) => j >= 2 || k === 'bot' ? N(K, 0.08) : N(Od, 0.04));
  paintBox(P, 40, 12, 4, 9, 5, (k, i, j, w, h, x, y) => k === 'bot' || (k !== 'top' && j >= 6) ? N(W, 0.03) : of(x, y));
}
function paintRabbit(P) {
  const N = P.N, Br = [152, 116, 82], Bd = [118, 88, 60], Bl = [216, 200, 180], Pk = [228, 152, 162], K = [24, 20, 18];
  const fur = (x, y) => N(hsh(x, y, 111) > 0.78 ? Bd : Br, 0.05);
  paintBox(P, 0, 0, 6, 5, 8, (k, i, j, w, h, x, y) => k === 'bot' || (k !== 'top' && j === 4) ? N(Bl, 0.03) : fur(x, y));
  paintBox(P, 28, 0, 5, 5, 5, (k, i, j, w, h, x, y) => {
    if (k === 'F') { if (j === 1 && (i === 0 || i === 4)) return K; if (j === 2 && i === 2) return Pk; if (j >= 3 && i >= 1 && i <= 3) return N([238, 230, 220], 0.03); }
    if (j === 1 && ((k === 'R' && i === 4) || (k === 'L' && i === 0))) return K;
    return k === 'bot' ? N(Bl, 0.03) : fur(x, y);
  });
  paintBox(P, 48, 0, 2, 5, 1, (k, i, j) => k === 'F' && j >= 1 && j <= 4 ? N(Pk, 0.04) : N(j === 0 ? Bd : Br, 0.05));
  paintBox(P, 48, 6, 2, 4, 2, (k, i, j, w, h, x, y) => j === 3 || k === 'bot' ? N(Bl, 0.03) : fur(x, y));
  paintBox(P, 0, 13, 2, 3, 6, (k, i, j, w, h, x, y) => k === 'bot' || k === 'F' || j === 2 ? N(Bl, 0.03) : fur(x, y));
  paintBox(P, 16, 13, 3, 3, 2, () => N([244, 242, 238], 0.03));
}
function paintFish(P) {
  const N = P.N, Bk = [70, 110, 150], Md = [120, 170, 190], Bl = [226, 230, 220], Fn = [232, 140, 60];
  paintBox(P, 0, 0, 2, 4, 7, (k, i, j, w, h, x, y) => {
    if (k === 'top') return N(Bk, 0.06); if (k === 'bot') return N(Bl, 0.03);
    if (k === 'F') return j === 2 ? [50, 58, 70] : N(j < 2 ? Bk : Bl, 0.04);
    if (k === 'B') return N(j < 2 ? Bk : Md, 0.05);
    const f = k === 'R' ? i : 6 - i; // 6 = front
    if (j === 1 && f === 5) return [14, 14, 18];
    if (j === 1 && f === 6) return [236, 236, 232];
    if (f === 4 && (j === 1 || j === 2)) return N(sc(Md, 0.78), 0.03); // gill
    if (j === 0) return N(Bk, 0.06);
    if (j === 1) return N(hsh(x, y, 121) > 0.6 ? sc(Bk, 0.85) : mixc(Bk, Md, 0.5), 0.05);
    return N(j === 2 ? Md : Bl, 0.04);
  });
  paintBox(P, 0, 11, 1, 2, 4, (k, i, j) => N(j === 0 ? sc(Fn, 1.05) : sc(Fn, 0.86), 0.05));
  paintBox(P, 0, 17, 1, 4, 3, (k, i, j) => N((i + j) % 2 ? Fn : sc(Fn, 0.8), 0.04));
}
function paintSquid(P) {
  const N = P.N, c = [[28, 48, 78], [42, 72, 112], [60, 94, 138], [92, 128, 172]];
  const skin = (x, y) => { const v = vn(x / 2, y / 2, 131) * 0.7 + hsh(x, y, 132) * 0.3; return N(c[v < 0.3 ? 0 : v < 0.55 ? 1 : v < 0.8 ? 2 : 3], 0.03); };
  paintBox(P, 0, 0, 10, 13, 10, (k, i, j, w, h, x, y) => {
    if (k === 'F' && (j === 5 || j === 6) && (i === 1 || i === 2 || i === 7 || i === 8)) return j === 6 && (i === 2 || i === 7) ? [14, 14, 20] : [228, 232, 236];
    if (k === 'bot') { if (i >= 4 && i <= 5 && j >= 4 && j <= 5) return i === 4 && j === 4 ? [200, 188, 150] : [18, 22, 32]; if (i >= 3 && i <= 6 && j >= 3 && j <= 6) return N(c[0], 0.03); }
    return skin(x, y);
  });
  paintBox(P, 40, 0, 2, 10, 2, (k, i, j, w, h, x, y) => k !== 'top' && k !== 'bot' && j % 2 === 1 && j < 9 && i === 0 ? N([196, 168, 180], 0.05) : j >= 8 ? N(c[3], 0.04) : skin(x, y));
}
function paintVillager(P) {
  const N = P.N, S = [192, 142, 106], Sd = sc(S, 0.85), R = [122, 82, 50], Rd = [86, 56, 34], Rl = [152, 108, 70], Hb = [70, 45, 30], Sh = [66, 50, 38];
  paintBox(P, 0, 0, 8, 10, 8, (k, i, j) => {
    if (k === 'F') {
      if (j === 3 && i >= 1 && i <= 6) return N(Hb, 0.04); // unibrow
      if (j === 4 && (i === 1 || i === 6)) return [240, 240, 236];
      if (j === 4 && (i === 2 || i === 5)) return [48, 130, 58];
      if (j === 8 && i >= 2 && i <= 5) return N(sc(S, 0.7), 0.03);
      if (j === 9) return N(Sd, 0.03);
    }
    if ((k === 'R' || k === 'L') && j >= 4 && j <= 5 && (k === 'R' ? i : 7 - i) === 4) return N(Sd, 0.03); // ears
    return N(k === 'top' ? sc(S, 0.95) : k === 'bot' ? Sd : S, 0.035);
  });
  paintBox(P, 24, 0, 2, 4, 2, (k, i, j) => N(j === 3 || k === 'bot' ? Sd : sc(S, 0.95), 0.03));
  paintBox(P, 0, 36, 8, 18, 6, (k, i, j, w, h, x, y) => {
    if (k === 'top') return i >= 2 && i <= 5 && j >= 1 && j <= 4 ? N(Sd, 0.03) : N(R, 0.05);
    if (k === 'bot') return N(Rd, 0.05);
    if (j === 0 || j === 17) return N(Rd, 0.05);
    if (j === 9) return k === 'F' && (i === 3 || i === 4) ? [184, 152, 72] : N([58, 38, 22], 0.05);
    if (k === 'F' && j === 1 && i >= 2 && i <= 5) return N(Rd, 0.04);
    if (k === 'F' && (i === 3 || i === 4)) return N(Rl, 0.04);
    return N(hsh(x, y, 141) > 0.8 ? sc(R, 0.9) : R, 0.05);
  });
  paintBox(P, 44, 18, 4, 12, 4, (k, i, j) => k === 'top' ? N(R, 0.05) : k === 'bot' ? N(Sd, 0.03) : j < 8 ? N(R, 0.05) : j === 8 ? N(Rd, 0.04) : N(j === 11 ? Sd : S, 0.03));
  paintBox(P, 0, 18, 4, 12, 4, (k, i, j) => k === 'bot' || j >= 10 ? N(Sh, 0.05) : N(sc(R, 0.8), 0.05));
}
const SKIN_DEFS = {
  m_player: { w: 64, h: 64, seed: 501, paint: paintPlayer }, m_zombie: { w: 64, h: 64, seed: 502, paint: paintZombie },
  m_skeleton: { w: 64, h: 32, seed: 503, paint: paintSkeleton }, m_creeper: { w: 64, h: 32, seed: 504, paint: paintCreeper },
  m_pig: { w: 64, h: 64, seed: 505, paint: paintPig }, m_cow: { w: 64, h: 64, seed: 506, paint: paintCow },
  m_sheep: { w: 64, h: 64, seed: 507, paint: paintSheep }, m_chicken: { w: 64, h: 32, seed: 508, paint: paintChicken },
  m_wolf: { w: 64, h: 64, seed: 509, paint: P => paintWolf(P, false) }, m_wolf_angry: { w: 64, h: 64, seed: 509, paint: P => paintWolf(P, true) },
  m_fox: { w: 64, h: 32, seed: 510, paint: paintFox }, m_rabbit: { w: 64, h: 32, seed: 511, paint: paintRabbit },
  m_fish: { w: 32, h: 32, seed: 512, paint: paintFish }, m_squid: { w: 64, h: 32, seed: 513, paint: paintSquid },
  m_villager: { w: 64, h: 64, seed: 514, paint: paintVillager },
};
// ================= ENTITY MATERIAL =================
// Lights mobs / avatar / items / debris like the terrain: in shaders mode (uMode=1) it uses the same sun, sky
// ambient, shadow map and torch colour, plus a rim light; output is gamma-encoded like the chunk shader.
// In raster mode it keeps the simple flat "sky/block light * face shade" look.
const ENT_VS = `
uniform vec3 uTileOff;
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vDepth; varying vec3 vCol;
void main(){
  vUv = uTileOff.xy + uv * uTileOff.z;
#ifdef USE_COLOR
  vCol = color;
#else
  vCol = vec3(1.0);
#endif
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 mv = viewMatrix * w;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const ENT_FS = `
uniform sampler2D map; uniform vec3 uL; uniform vec3 uTint; uniform float uWhite; uniform float uOp; uniform float uAlphaTest;
uniform float uMode; uniform float uDay; uniform float uMinLight; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmbCol;
uniform sampler2D uShadow; uniform mat4 uShadowMat; uniform float uShadowOn; uniform float uShadowTexel;
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform vec3 uTorchCol; uniform float uTime;
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vDepth; varying vec3 vCol;
float eHash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float eShadow(vec3 wp){
  if (uShadowOn < 0.5) return -1.0;
  vec4 sp = uShadowMat * vec4(wp, 1.0);
  vec3 s = sp.xyz / sp.w * 0.5 + 0.5;
  if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 || s.z > 1.0) return -1.0;
  float a = eHash(gl_FragCoord.xy) * 6.2831853;
  vec2 r = vec2(cos(a), sin(a)) * uShadowTexel * 1.8;
  vec2 q = vec2(-r.y, r.x);
  float z = s.z - 0.0012, sum = 0.0;
  sum += z > texture2D(uShadow, s.xy + r).r ? 0.0 : 1.0;
  sum += z > texture2D(uShadow, s.xy - r).r ? 0.0 : 1.0;
  sum += z > texture2D(uShadow, s.xy + q).r ? 0.0 : 1.0;
  sum += z > texture2D(uShadow, s.xy - q).r ? 0.0 : 1.0;
  return sum * 0.25;
}
void main(){
  vec4 c = texture2D(map, vUv);
  if (c.a < uAlphaTest) discard;
  c.rgb *= vCol * uTint;
  vec3 n = normalize(vN);
  float f = smoothstep(uFogNear, uFogFar, vDepth);
  float sky = uL.x, blk = uL.y;
  if (uMode < 0.5) {
    float fs = n.y > 0.5 ? 1.0 : (n.y < -0.5 ? 0.55 : (abs(n.x) > 0.5 ? 0.8 : 0.68));
    vec3 lit = max(vec3(sky * uDay), blk * vec3(1.0, 0.86, 0.62));
    lit = max(lit, vec3(uMinLight * 2.0));
    vec3 rc = mix(c.rgb * lit * fs, vec3(1.0), uWhite);
    gl_FragColor = vec4(mix(rc, uFogColor, f), c.a * uOp);
    return;
  }
  vec3 albedo = pow(max(c.rgb, 0.0), vec3(2.2));
  vec3 v = normalize(cameraPosition - vW);
  float sh = eShadow(vW + n * 0.04);
  if (sh < 0.0) sh = step(0.9, sky);
  float sunUp = clamp(uSunDir.y * 3.0 + 0.1, 0.0, 1.0);
  float wrap = max((dot(n, uSunDir) + 0.2) / 1.2, 0.0);
  vec3 sun = uSunCol * wrap * sh;
  vec3 amb = uAmbCol * (0.6 + 0.4 * n.y) * sky
           + uSunCol * sunUp * 0.10 * (0.55 - 0.45 * n.y) * sky * vec3(1.0, 0.85, 0.65)
           + vec3(0.012, 0.012, 0.018);
  float flick = 0.93 + 0.04 * sin(uTime * 11.0 + vW.x * 0.4) + 0.03 * sin(uTime * 17.3 + vW.z * 0.3);
  vec3 torch = uTorchCol * flick * (blk / (4.0 - 3.0 * blk) * 2.6 + sqrt(blk) * 0.075);   // same curve as terrain (mesher.js)
  float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  float back = clamp(dot(-v, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
  vec3 rim = fr * (uAmbCol * sky * 0.7 + uSunCol * sh * back * 0.45 + torch * 0.35);
  vec3 col = albedo * (amb + sun + torch + rim);
  col = mix(col, vec3(1.0), uWhite);
  col = mix(col, pow(uFogColor, vec3(2.2)), f);
  gl_FragColor = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), c.a * uOp);
}`;
// instanced variant (Options > Graphics > Optimizations "Instanced dropped items"): per-instance matrix + iL = (sky, block light, glint)
const ENT_VS_I = ENT_VS.replace('uniform vec3 uTileOff;', 'uniform vec3 uTileOff; attribute vec3 iL; varying vec3 vIL;')
  .replace('vec4 w = modelMatrix * vec4(position, 1.0);', 'vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vIL = iL;')
  .replace('vN = normalize(mat3(modelMatrix) * normal);', 'vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);');
const ENT_FS_I = ENT_FS.replace('varying vec3 vCol;\nfloat eHash', 'varying vec3 vCol; varying vec3 vIL;\nfloat eHash')
  .replace('float sky = uL.x, blk = uL.y;', 'float sky = vIL.x, blk = vIL.y;').split('uWhite)').join('vIL.z)');
const ENT_SHARED = ['uMode', 'uDay', 'uMinLight', 'uSunDir', 'uSunCol', 'uAmbCol', 'uShadow', 'uShadowMat', 'uShadowOn', 'uShadowTexel', 'uFogColor', 'uFogNear', 'uFogFar', 'uTorchCol', 'uTime'];
function entMat(map, o = {}) {
  const u = {};
  for (const k of ENT_SHARED) u[k] = chunkShared[k]; // shared references: follow sun/shadow/fog updates
  u.map = { value: map }; u.uL = { value: new THREE.Vector3(1, 0, 0) }; u.uTint = { value: new THREE.Color(1, 1, 1) };
  u.uWhite = { value: 0 }; u.uOp = { value: 1 }; u.uAlphaTest = { value: o.alphaTest || 0.1 }; u.uTileOff = { value: new THREE.Vector3(0, 0, 1) };
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: ENT_VS, fragmentShader: ENT_FS, vertexColors: !!o.vc, side: o.side || THREE.FrontSide, transparent: !!o.transparent });
  m.userData.ent = o;
  return m;
}
// ShaderMaterial.clone() would deep-copy the shared uniforms, so clone entity materials by rebuilding
function cloneMat(m) {
  if (m.userData && m.userData.ent) { const n = entMat(m.uniforms.map.value, m.userData.ent); n.uniforms.uTileOff.value.copy(m.uniforms.uTileOff.value); return n; }
  return m.clone();
}
const _entL = [0, 0];   // every caller destructures immediately, so one shared pair avoids an array per entity per frame
function entLight(x, y, z) {
  const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
  _entL[0] = typeof softSky === 'function' ? softSky(bx, by, bz) : (HOST.skyAt(bx, by, bz) ? 1 : 0);
  const c = HOST.chunks.get(HOST.ck(bx >> 4, bz >> 4));
  _entL[1] = c ? blockLight(x, y, z, nearbyLights(c.cx, c.cz)) : 0;
  return _entL;
}
// sky, block light, hurt amount 0..1, white flash 0..1, opacity
function setEntLight(g, s, b, hurt = 0, white = 0, op = 1, cache = false) {
  // mobs keep the same materials for their whole life: skip the whole traversal while the lighting inputs are unchanged
  if (cache) {
    const u = g.userData;
    if (u._ls === s && u._lb === b && u._lh === hurt && u._lw === white && u._lo === op) return;
    u._ls = s; u._lb = b; u._lh = hurt; u._lw = white; u._lo = op;
  }
  g.traverse(o => {
    if (!o.material) return;
    for (const m of [].concat(o.material)) {
      if (!m.uniforms || !m.uniforms.uL) continue;
      const u = m.uniforms; u.uL.value.set(s, b, 0); u.uTint.value.setRGB(1, 1 - hurt * 0.6, 1 - hurt * 0.6);
      u.uWhite.value = white; u.uOp.value = op;
      const tr = op < 0.999 || !!m.userData.ent.transparent; if (m.transparent !== tr) m.transparent = tr;
    }
  });
}
// ---------- blob / contact shadows ----------
const blobTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.62)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
})();
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function makeBlob(r) {
  const m = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, fog: false }));
  m.renderOrder = 1; m.userData.r = r; scene.add(m); allBlobs.add(m); return m;
}
const allBlobs = new Set(); let blobSweepT = 0;
function sweepBlobs(dt) { // world resets remove entities without going through removeMob: drop orphaned blobs
  const mobs = HOST.mobs, dyingMobs = HOST.dyingMobs, droppedItems = HOST.droppedItems;   // host data, read once per call (hot loops below)
  if ((blobSweepT -= dt) > 0) return; blobSweepT = 1;
  for (const b of allBlobs) { const o = b.userData.owner; if (o && !mobs.includes(o) && !dyingMobs.includes(o) && !droppedItems.includes(o)) killBlob(b); }
}
function placeBlob(b, x, y, z, visible, fade = 1) {
  const isSolid = HOST.isSolid, getBlock = HOST.getBlock;   // host data, read once per call (hot loops below)
  if (!b) return;
  let gy = null;
  const fx = Math.floor(x), fz = Math.floor(z);
  for (let k = 0; k < 5; k++) { const by = Math.floor(y - 0.02) - k; if (isSolid(getBlock(fx, by, fz))) { gy = by + 1; break; } }
  if (!visible || gy === null) { b.visible = false; return; }
  const h = Math.max(0, y - gy), r = b.userData.r * (1 + h * 0.3);
  b.visible = true; b.position.set(x, gy + 0.01, z); b.scale.set(r * 2, 1, r * 2);
  b.material.opacity = Math.max(0, 1 - h / 4) * fade * (chunkShared.uMode.value > 0.5 ? 0.75 : 1);
}
function killBlob(b) { if (b) { scene.remove(b); b.material.dispose(); allBlobs.delete(b); } }

// box with optional face texture on +z (front)
function part(w, h, d, skin, face, back) {
  const mat = entMat(getSkin(skin));
  const mats = face ? [mat, mat, back ? entMat(getSkin(back)) : mat, mat, entMat(getSkin(face)), back ? entMat(getSkin(back)) : mat] : mat;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
  return m;
}
function limb(w, h, d, skin, px, py, pz) { // pivot at top
  const g = new THREE.Group(), m = part(w, h, d, skin); m.position.y = -h / 2; g.add(m); g.position.set(px, py, pz); return g;
}
const HUMAN_KIND = { player_hair: 'm_player', zombie_skin: 'm_zombie', bone: 'm_skeleton' };
// Minecraft-proportioned biped (head 8, body 8x12x4, limbs 4x12x4 or 2x12x2 for skeletons) with hat / jacket overlays
function buildBiped(kind) {
  const A = skinAtlas(kind), g = new THREE.Group(), L = {}, thin = kind === 'm_skeleton', aw = thin ? 2 : 4, ax = thin ? 5 : 6;
  L.head = grp(g, 0, 24, 0); sbox(L.head, A, 0, 0, 8, 8, 8, 0, 4, 0);
  if (!thin) sbox(L.head, A, 32, 0, 8, 8, 8, 0, 4, 0, { inf: 0.5 });
  sbox(g, A, 16, 16, 8, 12, 4, 0, 18, 0, thin ? { cut: 1 } : {});
  if (kind === 'm_zombie') sbox(g, A, 16, 32, 8, 12, 4, 0, 18, 0, { inf: 0.25 });
  // anatomical right limbs sit at -x (L.armL / L.legL)
  L.armL = limbBox(g, A, 40, 16, aw, 12, aw, -ax, 24, 0); L.armR = thin ? limbBox(g, A, 40, 16, aw, 12, aw, ax, 24, 0, { mir: true }) : limbBox(g, A, 32, 48, aw, 12, aw, ax, 24, 0);
  L.legL = limbBox(g, A, 0, 16, aw, 12, aw, -2, 12, 0); L.legR = thin ? limbBox(g, A, 0, 16, aw, 12, aw, 2, 12, 0, { mir: true }) : limbBox(g, A, 16, 48, aw, 12, aw, 2, 12, 0);
  return { g, L };
}
function humanoid(sk) {
  const kind = sk.model || HUMAN_KIND[sk.head];
  if (kind && SKIN_DEFS[kind]) return buildBiped(kind);
  const g = new THREE.Group(), L = {};
  L.head = new THREE.Group(); const head = part(0.5, 0.5, 0.5, sk.head, sk.face, sk.hair); head.position.y = 0.25; L.head.add(head); L.head.position.y = 1.5;
  if (sk.hair) { const hat = part(0.54, 0.14, 0.54, sk.hair); hat.position.y = 0.46; L.head.add(hat); }
  const body = part(0.5, 0.75, 0.25, sk.body); body.position.y = 1.125;
  L.legL = limb(0.25, 0.75, 0.25, sk.legs, -0.125, 0.75, 0); L.legR = limb(0.25, 0.75, 0.25, sk.legs, 0.125, 0.75, 0);
  L.armL = limb(0.25, 0.75, 0.25, sk.arms, -0.375, 1.5, 0); L.armR = limb(0.25, 0.75, 0.25, sk.arms, 0.375, 1.5, 0);
  g.add(L.head, body, L.legL, L.legR, L.armL, L.armR);
  return { g, L };
}
function quadruped(bodySkin, faceSkin_, headSkin, size = 1, woolly) {
  const g = new THREE.Group(), L = {};
  const body = part(0.62 * size, 0.55 * size, 0.95 * size, bodySkin); body.position.y = 0.72 * size;
  L.head = new THREE.Group(); const head = part(0.5 * size, 0.5 * size, 0.45 * size, headSkin, faceSkin_);
  L.head.add(head); L.head.position.set(0, 0.9 * size, 0.62 * size);
  const legSk = woolly ? 'sheep_face' : bodySkin;
  L.legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => limb(0.24 * size, 0.45 * size, 0.24 * size, legSk, sx * 0.18 * size, 0.45 * size, sz * 0.32 * size));
  g.add(body, L.head, ...L.legs);
  if (!woolly) { const tl = size > 1.2 ? 0.5 : 0.16; L.tail = limb(0.08 * size, tl, 0.08 * size, bodySkin, 0, 0.95 * size, -0.475 * size); g.add(L.tail); }
  return { g, L };
}

// ---- round 4 builders ----
function addBox(parent, w, h, d, skin, x, y, z, face) { const m = part(w, h, d, skin, face); m.position.set(x, y, z); parent.add(m); return m; }
// All model builders below work in Minecraft pixels (1/16 block); L.* pivots keep the animation contract of updateMobs.
function buildCreeper() {
  const A = skinAtlas('m_creeper'), g = new THREE.Group(), L = {};
  sbox(g, A, 16, 16, 8, 12, 4, 0, 12, 0);
  L.head = grp(g, 0, 18, 0); sbox(L.head, A, 0, 0, 8, 8, 8, 0, 4, 0);
  L.legs = legs4(g, A, 0, 16, 4, 6, 4, 2, 6, 4);
  return { g, L };
}
function buildPig() {
  const A = skinAtlas('m_pig'), g = new THREE.Group(), L = {};
  sbox(g, A, 0, 24, 10, 8, 16, 0, 10, 0);
  L.head = grp(g, 0, 12, 6); sbox(L.head, A, 0, 0, 8, 8, 8, 0, 0, 4); sbox(L.head, A, 0, 16, 4, 3, 1, 0, -1.5, 8.5);
  for (const sx of [-1, 1]) { const e = sbox(L.head, A, 12, 16, 3, 3, 1, sx * 3.4, 4.3, 2, { mir: sx > 0 }); e.rotation.set(0.35, 0, -sx * 0.55); }
  L.legs = legs4(g, A, 32, 0, 4, 6, 4, 3, 6, 5);
  L.tail = grp(g, 0, 13, -8); sbox(L.tail, A, 24, 16, 1, 3, 1, 0, -1.5, 0);
  return { g, L };
}
function buildCow() {
  const A = skinAtlas('m_cow'), g = new THREE.Group(), L = {};
  sbox(g, A, 0, 14, 12, 10, 18, 0, 17, 0);
  sbox(g, A, 36, 0, 4, 2, 3, 0, 11, -3); // udder
  L.head = grp(g, 0, 20, 8); sbox(L.head, A, 0, 0, 8, 8, 6, 0, 0, 3);
  for (const sx of [-1, 1]) sbox(L.head, A, 28, 0, 1, 3, 1, sx * 4.5, 4, 1.5, { mir: sx > 0 });
  L.legs = legs4(g, A, 0, 44, 4, 12, 4, 4, 12, 6.5);
  L.tail = grp(g, 0, 21, -9); sbox(L.tail, A, 32, 0, 1, 8, 1, 0, -4, 0);
  return { g, L };
}
function buildSheep() {
  const A = skinAtlas('m_sheep'), g = new THREE.Group(), L = {};
  sbox(g, A, 0, 14, 8, 6, 16, 0, 15, 0, { inf: 1.75 }); // fleece
  L.head = grp(g, 0, 18, 7); sbox(L.head, A, 0, 0, 6, 6, 8, 0, 1, 4); sbox(L.head, A, 28, 0, 6, 6, 8, 0, 1, 4, { inf: 0.6 });
  L.legs = legs4(g, A, 0, 36, 4, 12, 4, 3, 12, 5);
  return { g, L };
}
function buildChicken() {
  const A = skinAtlas('m_chicken'), g = new THREE.Group(), L = {};
  sbox(g, A, 0, 9, 6, 6, 8, 0, 8, 0);
  L.head = grp(g, 0, 9, 4); sbox(L.head, A, 0, 0, 4, 6, 3, 0, 3.5, 0);
  sbox(L.head, A, 14, 0, 4, 2, 2, 0, 4, 2.5); sbox(L.head, A, 14, 4, 2, 2, 2, 0, 2, 2); sbox(L.head, A, 44, 12, 1, 2, 3, 0, 7, 0.2);
  const leg = x => { const lg = grp(g, x, 5, 0.5); sbox(lg, A, 44, 0, 1, 5, 1, 0, -2.5, 0); sbox(lg, A, 44, 6, 3, 1, 3, 0, -4.5, 0.8); return lg; };
  L.legL = leg(-1.5); L.legR = leg(1.5);
  L.wingL = limbBox(g, A, 28, 9, 1, 4, 6, -3.5, 11, 0); L.wingR = limbBox(g, A, 28, 9, 1, 4, 6, 3.5, 11, 0, { mir: true });
  return { g, L };
}
function buildWolf() {
  const A = skinAtlas('m_wolf'), g = new THREE.Group(), L = {};
  sbox(g, A, 0, 10, 6, 6, 9, 0, 11, -1.5); sbox(g, A, 30, 10, 8, 7, 6, 0, 11.5, 2.5); // body + mane
  L.head = grp(g, 0, 12.5, 5.5); sbox(L.head, A, 0, 0, 6, 6, 4, 0, 0, 2); sbox(L.head, A, 20, 0, 3, 3, 4, 0, -1.5, 6);
  for (const sx of [-1, 1]) sbox(L.head, A, 34, 0, 2, 2, 1, sx * 2, 4, 0.5, { mir: sx > 0 });
  L.legs = legs4(g, A, 0, 25, 2, 8, 2, 1.5, 8, 3.5);
  L.tail = grp(g, 0, 12, -6); sbox(L.tail, A, 8, 25, 2, 8, 2, 0, -4, 0);
  return { g, L };
}
function buildFox() {
  const A = skinAtlas('m_fox'), g = new THREE.Group(), L = {};
  sbox(g, A, 0, 12, 6, 6, 10, 0, 9, -1);
  L.head = grp(g, 0, 10, 4); sbox(L.head, A, 0, 0, 8, 6, 6, 0, 0.5, 2.5); sbox(L.head, A, 28, 0, 4, 2, 3, 0, -1.5, 7);
  for (const sx of [-1, 1]) sbox(L.head, A, 42, 0, 2, 2, 1, sx * 2.5, 4.5, 1, { mir: sx > 0 });
  L.legs = legs4(g, A, 32, 12, 2, 6, 2, 1.5, 6, 3.5);
  L.tail = grp(g, 0, 11, -6); sbox(L.tail, A, 40, 12, 4, 9, 5, 0, -4.5, 0);
  return { g, L };
}
function buildCanine(body, face, size, tailSkin, fox) { return fox ? buildFox() : buildWolf(); }
function buildRabbit() {
  const A = skinAtlas('m_rabbit'), g = new THREE.Group(), L = {};
  sbox(g, A, 0, 0, 6, 5, 8, 0, 4.5, 0);
  sbox(g, A, 16, 13, 3, 3, 2, 0, 5.5, -4.5); // cotton tail
  L.head = grp(g, 0, 7, 3.5); sbox(L.head, A, 28, 0, 5, 5, 5, 0, 1, 1.5);
  for (const sx of [-1, 1]) { const e = sbox(L.head, A, 48, 0, 2, 5, 1, sx * 1.2, 5.3, 0.5, { mir: sx > 0 }); e.rotation.z = -sx * 0.15; }
  L.legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => sz > 0 ? limbBox(g, A, 48, 6, 2, 4, 2, sx * 1.8, 4, 3, { mir: sx > 0 }) : limbBox(g, A, 0, 13, 2, 3, 6, sx * 2.5, 3, -1.5, { mir: sx > 0 }));
  return { g, L };
}
function buildFish() {
  const A = skinAtlas('m_fish'), g = new THREE.Group(), L = {};
  sbox(g, A, 0, 0, 2, 4, 7, 0, 2.4, 0); sbox(g, A, 0, 11, 1, 2, 4, 0, 5, -0.5);
  L.tail = grp(g, 0, 2.4, -3.5); sbox(L.tail, A, 0, 17, 1, 4, 3, 0, 0, -1.5);
  return { g, L };
}
function buildSquid() {
  const A = skinAtlas('m_squid'), g = new THREE.Group(), L = {};
  L.body = sbox(g, A, 0, 0, 10, 13, 10, 0, 12, 0);
  L.tent = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, t = limbBox(g, A, 40, 0, 2, 10, 2, Math.sin(a) * 3.84, 5.76, Math.cos(a) * 3.84); t.userData.a = a; L.tent.push(t); }
  return { g, L };
}
function buildVillager() {
  const A = skinAtlas('m_villager'), g = new THREE.Group(), L = {};
  L.head = grp(g, 0, 24, 0); sbox(L.head, A, 0, 0, 8, 10, 8, 0, 5, 0); sbox(L.head, A, 24, 0, 2, 4, 2, 0, 4, 5); // head + nose
  sbox(g, A, 0, 36, 8, 18, 6, 0, 15, 0, { inf: 0.5 }); // robe
  L.armL = limbBox(g, A, 44, 18, 4, 12, 4, -6, 24, 0); L.armR = limbBox(g, A, 44, 18, 4, 12, 4, 6, 24, 0, { mir: true });
  L.legL = limbBox(g, A, 0, 18, 4, 12, 4, -2, 12, 0); L.legR = limbBox(g, A, 0, 18, 4, 12, 4, 2, 12, 0, { mir: true });
  return { g, L };
}
function nameTag(text) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d');
  x.font = 'bold 34px monospace'; const w = Math.min(250, x.measureText(text).width + 20);
  x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(128 - w / 2, 8, w, 48); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(cv); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  sp.scale.set(1.2, 0.3, 1); return sp;
}

// one InstancedMesh per item kind: all dropped items of that kind in one draw call (the per-item meshes stay for logic only)
const ITEM_INST = (() => {
  const pools = new Map(); let mat = null;
  function material() {
    if (mat) return mat;
    const u = {}; for (const k of ENT_SHARED) u[k] = chunkShared[k];
    u.map = { value: atlasTex }; u.uL = { value: new THREE.Vector3(1, 0, 0) }; u.uTint = { value: new THREE.Color(1, 1, 1) }; u.uWhite = { value: 0 };
    u.uOp = { value: 1 }; u.uAlphaTest = { value: 0.5 }; u.uTileOff = { value: new THREE.Vector3(0, 0, 1) };
    mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: ENT_VS_I, fragmentShader: ENT_FS_I, vertexColors: true });
    return mat;
  }
  function pool(id, need) {
    let p = pools.get(id);
    if (p && p.cap >= need) return p;
    const cap = Math.max(16, p ? p.cap * 2 : 16, need);
    if (p) { scene.remove(p.im); p.im.dispose && p.im.dispose(); }
    const geo = p ? p.geo : itemGeometry(id, 0.25).geo.clone();
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iL', attr);
    const im = new THREE.InstancedMesh(geo, material(), cap); im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0;
    scene.add(im);
    p = { im, geo, attr, cap, n: 0 }; pools.set(id, p); return p;
  }
  const cnt = new Map();
  function frame(list) {
    cnt.clear();
    for (const e of list) if (e.instVis) cnt.set(e.stack.id, (cnt.get(e.stack.id) || 0) + 1);
    for (const [id, n] of cnt) pool(id, n);
    for (const p of pools.values()) p.n = 0;
    for (const e of list) {
      if (!e.instVis) continue;
      const p = pools.get(e.stack.id);
      e.mesh.updateMatrix(); p.im.setMatrixAt(p.n, e.mesh.matrix);
      const u = e.mesh.material.uniforms; p.attr.setXYZ(p.n, u.uL.value.x, u.uL.value.y, u.uWhite.value); p.n++;
    }
    for (const p of pools.values()) { p.im.count = p.n; p.im.visible = p.n > 0; if (p.n) { p.im.instanceMatrix.needsUpdate = true; p.attr.needsUpdate = true; } }
  }
  return { frame, material, get pools() { return pools.size; } };   // material: also for the shader warm-up (main.js SHWARM)
})();

// ================= HELD ITEM MODELS (first-person hand: game/player.js; avatar below; LAN players: game/net.js) =================
// orientation for a flat item: sprite diagonal (handle -> head) along D, sprite face normal along N (camera space)
function spriteBasis(D, N) {
  const d = new THREE.Vector3(...D).normalize(), n = new THREE.Vector3(...N);
  n.addScaledVector(d, -n.dot(d)).normalize();
  const v = new THREE.Vector3().crossVectors(n, d), ex = d.clone().sub(v).normalize(), ey = d.clone().add(v).normalize();
  return new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, ey, n));
}
const HAND_GRIP = [4.5, 11.5]; // grip pixel of tool sprites (handle end)
// held item model with its grip at the origin; flat sprites lie in XY with the handle->head diagonal along (1,1,0).
// Upright sprites (torch, plants, food) are turned onto that diagonal. Shared by the first-person hand and the avatar.
function heldItemMesh(id, size, mat) {
  const g = itemGeometry(id, size), m = new THREE.Mesh(g.geo, mat || (g.flat ? itemMatFlat : itemMatCube));
  m.userData.flat = g.flat;
  if (g.flat) {
    const d = HOST.itemDef(id), tool = !!(d.tool || id === HOST.ITN.stick || id === HOST.ITN.arrow || id === HOST.ITN.bone), upright = !tool;
    const sz = tool ? 1 : HOST.isBlockId(id) ? (d.lantern !== undefined ? 0.7 : d.door || d.conn || d.ladder !== undefined ? 0.8 : 1) : 0.75, S = size * 1.6 * sz;
    const [gx, gy] = tool ? HAND_GRIP : HOST.isBlockId(id) ? [7.5, 13.5] : [8, 15];
    const v = new THREE.Vector3(-(gx / 16 - 0.5) * S, -(0.5 - gy / 16) * S, 0);
    m.rotation.z = upright ? -Math.PI / 4 : 0; v.applyAxisAngle(new THREE.Vector3(0, 0, 1), m.rotation.z);
    m.position.copy(v); m.scale.setScalar(sz);
  }
  return m;
}

// ================= PLAYER AVATAR =================
let avatar = null;
// Shader mode: put a model's body parts on layer 4 so the sun's shadow pass (fx.js) draws them.
// Meshes only (name tags are sprites and would cast square shadows); layer 0 stays on for the screen.
function markShadowCaster(group) { group.traverse(o => { if (o.isMesh) o.layers.enable(4); }); }
// held items cast shadows on their own layer (5): fx.js draws it with the atlas alpha-tested depth material, so flat sprite
// items (tools, torches, flowers) cast their real outline instead of a square
function markHeldCaster(group) { group.traverse(o => { if (o.isMesh) o.layers.enable(5); }); }
function disposeAvatar() {
  if (!avatar) return;
  scene.remove(avatar.g);
  if (typeof killBlob === 'function') killBlob(avatar.blob);
  avatar.g.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) { if (o.isSprite && m.map) m.map.dispose(); m.dispose(); } // skin textures are cached/shared: keep them
  });
  avatar = null;
}
function buildAvatar() {
  disposeAvatar(); // rebuilding (e.g. name change) must not leak the old group, blob, materials or name-tag texture
  const h = humanoid({ head: 'player_hair', face: 'player_face', hair: 'player_top', body: 'player_shirt', legs: 'player_pants', arms: 'player_skin' });
  avatar = h; markShadowCaster(h.g); scene.add(h.g); h.g.visible = false;
  // name tag
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48; const g = cv.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, 256, 48); g.fillStyle = '#fff'; g.font = '28px monospace'; g.textAlign = 'center'; g.fillText(HOST.playerName, 128, 34);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
  tag.scale.set(1.3, 0.25, 1); tag.position.y = 2.25; h.g.add(tag);
}
function updateAvatar(dt, visible) {
  if (!avatar) return;
  if (!avatar.blob) { avatar.blob = makeBlob(0.42); avatar.t = 0; avatar.squash = 0; avatar.lastVy = 0; avatar.hurtS = 0; }
  // First person with shaders: keep the (hidden) body posed so it still casts your shadow.
  // (also when a mirror is in view: you must show up in it, in any render mode)
  avatar.shadowOnly = !visible && typeof HOST.S !== 'undefined' && ((HOST.S.renderer === 'shaders' && HOST.S.shadowRes > 0) || (HOST.S.mirrors !== false && HOST.S.renderer !== 'path' && typeof MIRROR !== 'undefined' && MIRROR.wantAvatar));
  avatar.g.visible = visible; if (!visible) { avatar.blob.visible = false; if (!avatar.shadowOnly) return; }
  const p = HOST.player.pos, L = avatar.L;
  avatar.t += dt;
  // landing squash (from the previous frame's downward speed), idle breathing
  if (HOST.player.onGround && avatar.lastVy < -7) avatar.squash = Math.min(0.18, -avatar.lastVy * 0.012);
  avatar.lastVy = HOST.player.vel.y; avatar.squash *= Math.max(0, 1 - dt * 7);
  const hsA = Math.hypot(HOST.player.vel.x, HOST.player.vel.z), br = Math.sin(avatar.t * 2.2) * 0.01 * (hsA < 0.3 ? 1 : 0.3);
  avatar.g.scale.set(1 + avatar.squash * 0.5, 1 - avatar.squash + br, 1 + avatar.squash * 0.5);
  if (hsA < 0.3) { L.armL.rotation.z = -0.04 - Math.sin(avatar.t * 2.2) * 0.03; L.armR.rotation.z = 0.04 + Math.sin(avatar.t * 2.2) * 0.03; } else L.armL.rotation.z = L.armR.rotation.z = 0;
  placeBlob(avatar.blob, p.x, p.y, p.z, true);
  if (avatar.shadowOnly) avatar.blob.visible = false; // first person: the real shadow is enough
  avatar.g.position.set(p.x, p.y + (HOST.player.sneak ? -0.15 : 0), p.z);
  avatar.g.rotation.y = HOST.player.yaw + Math.PI;
  L.head.rotation.x = -HOST.player.pitch * 0.8;
  const hs = Math.hypot(HOST.player.vel.x, HOST.player.vel.z);
  HOST.player.animWalk = (HOST.player.animWalk || 0) + hs * dt * 2.2;
  const sw = Math.sin(HOST.player.animWalk) * Math.min(1, hs / 4) * 0.9;
  L.legL.rotation.x = sw; L.legR.rotation.x = -sw; L.armR.rotation.x = sw;
  // held item (the model faces +z, so its anatomical right arm is L.armL at -x) in the right hand (extruded sprite / mini block), lit with the avatar
  const hst = HOST.held(), hid = hst ? hst.id : 0;
  if (avatar.heldId !== hid) {
    if (avatar.heldG) { L.armL.remove(avatar.heldG); avatar.heldG.traverse(o => { if (o.material) o.material.dispose(); }); avatar.heldG = null; }
    avatar.heldId = hid;
    if (hid && typeof heldItemMesh === 'function') {
      const flat = itemIsFlat(hid), m = heldItemMesh(hid, flat ? 0.27 : 0.2, entMat(atlasTex, { alphaTest: 0.5, vc: true }));
      const hg = new THREE.Group(); hg.add(m); hg.position.set(0, -0.66, 0.04);
      if (flat) hg.rotation.copy(spriteBasis([0, 0.55, 1], [1, 0, 0.35])); else hg.position.z = 0.1;
      markHeldCaster(hg); L.armL.add(hg); avatar.heldG = hg;
    }
  }
  const swp = typeof HOST.handSwingP !== 'undefined' && HOST.handSwingP < 1 ? Math.sin(HOST.handSwingP * Math.PI) : 0;
  L.armL.rotation.x = -sw * (hid ? 0.6 : 1) - (hid ? 0.3 : 0) - swp * 1.4;
  avatar.hurtS += ((HOST.player.hurtFlash > 0 ? 1 : 0) - avatar.hurtS) * Math.min(1, dt * 12);
  const [ls, lb] = entLight(p.x, p.y + 1, p.z);
  setEntLight(avatar.g, ls, lb, avatar.hurtS);
}
