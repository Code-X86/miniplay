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
  _entL[0] = typeof softSky === 'function' ? softSky(bx, by, bz) : (skyAt(bx, by, bz) ? 1 : 0);
  const c = chunks.get(ck(bx >> 4, bz >> 4));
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
  if ((blobSweepT -= dt) > 0) return; blobSweepT = 1;
  for (const b of allBlobs) { const o = b.userData.owner; if (o && !mobs.includes(o) && !dyingMobs.includes(o) && !droppedItems.includes(o)) killBlob(b); }
}
function placeBlob(b, x, y, z, visible, fade = 1) {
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
  const fleece = sbox(g, A, 0, 14, 8, 6, 16, 0, 15, 0, { inf: 1.75 }); // fleece
  L.head = grp(g, 0, 18, 7); sbox(L.head, A, 0, 0, 6, 6, 8, 0, 1, 4);
  const cap = sbox(L.head, A, 28, 0, 6, 6, 8, 0, 1, 4, { inf: 0.6 });
  L.fleece = [fleece, cap];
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
const VILLAGER_NAMES = ['Bram', 'Odile', 'Tomas', 'Wren', 'Hilde', 'Aldo', 'Maren', 'Pip', 'Garrick', 'Ysolde', 'Fenn', 'Rosa'];
function nameTag(text) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d');
  x.font = 'bold 34px monospace'; const w = x.measureText(text).width + 20;
  cv.width = Math.max(256, Math.ceil(w) + 6); x.font = 'bold 34px monospace';   // widen the canvas for long names (resizing resets the context)
  x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(cv.width / 2 - w / 2, 8, w, 48); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, cv.width / 2, 33);
  const t = new THREE.CanvasTexture(cv); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  sp.scale.set(1.2 * cv.width / 256, 0.3, 1); return sp;
}
// distance-attenuated mob voices (snd = filtered noise burst); multi-step calls via timeouts
function mobVoice(m, dist) {
  const v = Math.max(0, 1 - dist / 20) * (m.baby ? 0.8 : 1); if (v <= 0.02 || typeof snd !== 'function') return;
  const seq = { pig: [[500, 0.09, 0.25], [420, 0.08, 0.2, 110]], cow: [[220, 0.5, 0.35], [180, 0.4, 0.25, 350]], sheep: [[900, 0.12, 0.2], [850, 0.12, 0.2, 130], [800, 0.15, 0.18, 260]],
    zombie: [[160, 0.6, 0.35], [120, 0.5, 0.3, 450]], skeleton: [[3000, 0.04, 0.15], [2600, 0.04, 0.15, 90], [2800, 0.04, 0.15, 180]], chicken: [[2200, 0.05, 0.15], [2000, 0.06, 0.15, 90]],
    wolf: m.angry ? [[300, 0.3, 0.35]] : [[1300, 0.12, 0.2], [1100, 0.12, 0.15, 150]], fox: [[1800, 0.1, 0.18]], villager: [[350, 0.18, 0.25], [450, 0.15, 0.2, 170]], squid: [[140, 0.3, 0.12]] }[m.type];
  if (!seq) return;
  const pf = m.baby ? 1.5 : 1;
  for (const [f, d, vol, del] of seq) { const go = () => { if (typeof playing !== 'undefined' && !playing) return; if (del && !mobs.includes(m)) return; snd(f * pf, d, vol * v, m.pos.x, m.pos.y + (m.def.h || 1) * 0.5, m.pos.z); }; if (del) setTimeout(go, del); else go(); }
}
function blockAt(x, y, z) { return getBlock(Math.floor(x), Math.floor(y), Math.floor(z)); }

// ================= MOB DEFINITIONS =================
const MOBS = {
  pig: { n: 'Pig', hp: 10, hw: 0.45, h: 0.9, speed: 1.6, hostile: false, drops: () => [['porkchop', 1 + (Math.random() * 3 | 0)]], build: buildPig },
  cow: { n: 'Cow', hp: 10, hw: 0.45, h: 1.3, speed: 1.5, hostile: false, drops: () => [['beef', 1 + (Math.random() * 3 | 0)], ['leather', Math.random() * 3 | 0]], build: buildCow },
  sheep: { n: 'Sheep', hp: 8, hw: 0.45, h: 1.2, speed: 1.5, hostile: false, drops: m => m && m.sheared ? [] : [['wool', 1]], build: buildSheep },
  zombie: { n: 'Zombie', hp: 20, hw: 0.3, h: 1.9, speed: 2.4, hostile: true, dmg: 3, burns: true, drops: () => [['rotten_flesh', Math.random() * 3 | 0]], build: () => humanoid({ head: 'zombie_skin', face: 'zombie_face', body: 'zombie_shirt', legs: 'zombie_pants', arms: 'zombie_skin' }) },
  skeleton: { n: 'Skeleton', hp: 20, hw: 0.3, h: 1.9, speed: 2.5, hostile: true, ranged: true, dmg: 3, burns: true, drops: () => [['bone', Math.random() * 3 | 0], ['arrow', Math.random() * 3 | 0]], build: () => humanoid({ head: 'bone', face: 'skel_face', body: 'bone', legs: 'bone', arms: 'bone' }) },
  creeper: { n: 'Creeper', hp: 20, hw: 0.3, h: 1.6, speed: 2.2, hostile: true, creeper: true, drops: () => [['gunpowder', Math.random() * 3 | 0]],
    build: buildCreeper },
  chicken: { n: 'Chicken', hp: 4, hw: 0.2, h: 0.7, speed: 1.4, hostile: false, flutter: true, drops: () => [['string', Math.random() * 2 | 0]], build: buildChicken },
  wolf: { n: 'Wolf', hp: 8, hw: 0.3, h: 0.85, speed: 2.6, hostile: false, neutral: true, pack: true, dmg: 2, drops: () => [['bone', Math.random() * 2 | 0]], build: () => buildCanine('wolf', 'wolf_face', 0.85, 'wolf') },
  fox: { n: 'Fox', hp: 10, hw: 0.28, h: 0.7, speed: 2.4, hostile: false, shy: true, drops: () => [['leather', Math.random() * 2 | 0]], build: () => buildCanine('fox', 'fox_face', 0.68, 'fox_tail', true) },
  rabbit: { n: 'Rabbit', hp: 3, hw: 0.2, h: 0.5, speed: 2.2, hostile: false, hop: true, shy: true, drops: () => [['leather', Math.random() < 0.4 ? 1 : 0]], build: buildRabbit },
  fish: { n: 'Fish', hp: 3, hw: 0.15, h: 0.3, speed: 2.2, hostile: false, aquatic: true, school: true, drops: () => [['cod', 1]], build: buildFish },
  squid: { n: 'Squid', hp: 10, hw: 0.4, h: 0.95, speed: 1.6, hostile: false, aquatic: true, drops: () => [['string', 1 + (Math.random() * 2 | 0)]], build: buildSquid },
  villager: { n: 'Villager', hp: 20, hw: 0.3, h: 1.95, speed: 1.3, hostile: false, npc: true, drops: () => [['apple', Math.random() < 0.3 ? 1 : 0]], build: buildVillager },
};
const MOB_XP = { zombie: 5, skeleton: 5, creeper: 5, pig: 1, cow: 1, sheep: 1, chicken: 1, wolf: 2, fox: 2, rabbit: 1, fish: 1, squid: 1, villager: 0 };
// ---- animal breeding (round 9) ----
const BREED_FOOD = { cow: ['wheat'], sheep: ['wheat'], pig: ['carrot', 'potato'], chicken: ['seeds'], rabbit: ['carrot', 'flower_yellow'] };
const BREED_IDS = {}; for (const k in BREED_FOOD) BREED_IDS[k] = BREED_FOOD[k].map(itemId);
const APPLE_ID = itemId('apple');
function mobInteract(m, s, d) {
  if (!m || !s || !d || m.dead || m.def.hostile || m.def.aquatic || m.def.npc) return false;
  if (d.shears) {                                  // shear a woolly sheep
    if (m.type !== 'sheep' || m.baby || m.sheared) return false;
    m.sheared = true; m.woolT = 90 + Math.random() * 60;
    if (m.L.fleece) for (const f of m.L.fleece) {
      f.scale.setScalar(0.84);
      const u = f.material && f.material.uniforms && f.material.uniforms.uTint;
      if (u) u.value.setRGB(0.86, 0.66, 0.6);
    }
    if (typeof dropItem === 'function') dropItem(stack(itemId('wool'), 1), m.pos.x, m.pos.y + 0.6, m.pos.z);
    sndc('shears', 680, 0.1, 0.35, m.pos.x, m.pos.y + 0.5, m.pos.z);
    damageHeld();
    return true;
  }
  const foods = BREED_IDS[m.type]; if (!foods || !foods.includes(s.id)) return false;
  const surv = world.mode === 'survival', eat = () => { if (surv) consumeHeld(); };
  const hearts = () => burstColor(m.pos.x, m.pos.y + m.def.h + 0.15, m.pos.z, 0xff6f9a, 6);
  if (m.baby) {                                     // feeding a baby shortens its growth
    if ((m.growT || 0) > 45) { m.growT -= 60; eat(); hearts(); sndc('eat', 760, 0.1, 0.3, m.pos.x, m.pos.y + 0.5, m.pos.z); return true; }
    return false;
  }
  if (m.loveCd > 0 || m.hurt > 0.2) return false;
  if (m.inLove > 0) { eat(); m.inLove = 30; hearts(); return true; }
  m.inLove = 30; m.panic = 0; eat(); hearts(); sndc('eat', 760, 0.1, 0.3, m.pos.x, m.pos.y + 0.5, m.pos.z);
  for (const o of mobs) {                            // two fed animals of the same kind make a baby
    if (o === m || o.type !== m.type || o.baby || !(o.inLove > 0) || o.pos.distanceTo(m.pos) > 8) continue;
    const bx = (m.pos.x + o.pos.x) / 2, bz = (m.pos.z + o.pos.z) / 2, by = Math.max(m.pos.y, o.pos.y);
    const baby = spawnMob(m.type, bx, by, bz, { baby: true });
    if (baby) { baby.yaw = Math.random() * 6.28; hearts(); burstColor(bx, by + m.def.h, bz, 0xff9ec0, 8); sndc('pickup', 900, 0.18, 0.35, bx, by + 0.6, bz); }
    m.inLove = o.inLove = 0; m.loveCd = o.loveCd = 45;
    break;
  }
  return true;
}
const mobs = [];
function spawnMob(type, x, y, z, opts) {
  const def = MOBS[type]; if (!def) return null;
  const { g, L } = def.build();
  g.traverse(o => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map(cloneMat) : cloneMat(o.material); });
  scene.add(g);
  // generous bounds for the renderer's occlusion test: a mob fully behind terrain is not drawn in the player's view
  const reach = Math.max(def.hw * 2, 0.5) + 0.5;
  g.occlusionBox = { x: 0, y: def.h * 0.5 + 0.2, z: 0, hx: reach, hy: def.h * 0.5 + 0.5, hz: reach };
  const m = { type, def, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), yaw: Math.random() * 6.28, hp: def.hp, g, L, onGround: false, walk: 0,
    ai: 0, target: null, hurt: 0, attackCD: 0, fuse: 0, wander: null, fall: 0, inLove: 0, loveCd: 0, sheared: false, woolT: 0,
    blob: makeBlob(def.hw * 1.35 + 0.1), t: Math.random() * 10, squash: 0, headYaw: 0, headPitch: 0, graze: 0, wasWater: false };
  m.blob.userData.owner = m; mobs.push(m);
  m.voiceT = 4 + Math.random() * 12;
  if (opts && opts.baby && !def.hostile && !def.npc && !def.aquatic) {
    m.baby = true; m.scl = 0.5; m.hp = Math.ceil(def.hp / 2); m.growT = 240 + Math.random() * 120;
    if (L.head) L.head.scale.setScalar(1.45); // big-headed babies
  }
  if (def.npc) {
    m.name = VILLAGER_NAMES[Math.random() * VILLAGER_NAMES.length | 0];
    m.tag = nameTag(m.name); m.tag.position.y = def.h + 0.35; g.add(m.tag);
  }
  if (def.aquatic) { m.swim = new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw)); m.dry = 0; }
  return m;
}
function removeMob(m) {
  scene.remove(m.g);
  m.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const mt of [].concat(o.material)) { if (o.isSprite && mt.map) mt.map.dispose(); mt.dispose(); } });
  killBlob(m.blob); m.blob = null;
  const i = mobs.indexOf(m); if (i >= 0) mobs.splice(i, 1);
  const j = dyingMobs.indexOf(m); if (j >= 0) dyingMobs.splice(j, 1);
}
const dyingMobs = [];
function updateDying(dt) {
  for (const m of [...dyingMobs]) {
    m.deathT += dt;
    const t = m.deathT, tip = Math.min(1, t / 0.4), e = 1 - (1 - tip) * (1 - tip) * (1 - tip);
    m.g.rotation.set(0, m.yaw, e * Math.PI / 2 * m.fallDir);
    m.g.position.set(m.pos.x, m.pos.y + Math.sin(tip * Math.PI) * 0.15, m.pos.z);
    const op = t < 0.75 ? 1 : Math.max(0, 1 - (t - 0.75) / 0.3);
    const [s, b] = entLight(m.pos.x, m.pos.y + 0.5, m.pos.z);
    setEntLight(m.g, s, b, 1, 0, op);
    placeBlob(m.blob, m.pos.x, m.pos.y, m.pos.z, true, op);
    if (t > 1.05) {
      const h = m.def.h;
      for (let i = 0; i < 10; i++) smokePuff(m.pos.x + (Math.random() - 0.5) * m.def.hw * 3, m.pos.y + Math.random() * h * 0.5, m.pos.z + (Math.random() - 0.5) * m.def.hw * 3, 0xeeeeee, 0.35 + Math.random() * 0.3, 0.6 + Math.random() * 0.4, 1.2);
      removeMob(m);
    }
  }
}
function lightAt(x, y, z) {
  const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
  const s = skyAt(bx, by, bz) * dayLight;
  const c = chunks.get(ck(bx >> 4, bz >> 4));
  const bl = c ? blockLight(x, y, z, nearbyLights(c.cx, c.cz)) : 0;
  return Math.max(0.08, s, bl);
}
function setModelLight(g, l, hurt) { // legacy API: single light level
  setEntLight(g, l, 0, hurt === true ? 1 : +hurt || 0);
}
function damageMob(m, amt, fromX, fromZ, byPlayer) {
  if (m.dead || m.hurt > 0.35) return;
  m.hp -= amt; m.hurt = 0.5;
  const dx = m.pos.x - fromX, dz = m.pos.z - fromZ, d = Math.hypot(dx, dz) || 1;
  m.vel.x += dx / d * 6; m.vel.z += dz / d * 6; m.vel.y = 5;
  const far = Math.hypot(dx, dz) > 0.01;
  if (m.def.neutral && far && !m.baby) {
    m.angry = 30;
    for (const o of mobs) if (o.type === m.type && o !== m && !o.baby && o.pos.distanceTo(m.pos) < 14) o.angry = 30; // the pack joins in
  } else if (!m.def.hostile) {
    m.panic = 5; if (far) { m.fleeYaw = Math.atan2(dx, dz); }
    for (const o of mobs) if (o.type === m.type && o !== m && !o.def.neutral && o.pos.distanceTo(m.pos) < 8) { o.panic = 3.5; if (far) o.fleeYaw = Math.atan2(o.pos.x - fromX, o.pos.z - fromZ); }
  }
  if (byPlayer) m.target = true;
  sndc(SFX.mobHit(m), m.def.hostile ? 250 : 500, 0.15, 0.4, m.pos.x, m.pos.y + m.def.h * 0.5, m.pos.z);
  if (m.hp <= 0) {
    for (const [key, n] of m.def.drops(m)) if (n > 0) dropItem(stack(itemId(key), n), m.pos.x, m.pos.y + 0.5, m.pos.z, true);
    if (byPlayer && typeof gainXP === 'function') gainXP(MOB_XP[m.type] || 1);
    m.dead = true; m.deathT = 0; m.fallDir = Math.random() < 0.5 ? -1 : 1;
    const i = mobs.indexOf(m); if (i >= 0) mobs.splice(i, 1);
    dyingMobs.push(m);
  }
}
// everyone mobs can see / chase: the local player
const _zeroV = new THREE.Vector3();
function mobPlayers() {
  const L = [{ id: 0, pos: player.pos, vel: player.vel || _zeroV, dead: !!player.dead, heldId: (typeof held === 'function' && held()?.id) || 0 }];
  return L;
}
function nearestPlayer(L, p) {
  let best = L[0], bd = Infinity;
  for (const t of L) { const d = (t.pos.x - p.x) ** 2 + (t.pos.y - p.y) ** 2 + (t.pos.z - p.z) ** 2 + (t.dead ? 1e6 : 0); if (d < bd) { bd = d; best = t; } }
  return best;
}
// hurt the local player (the only target mobPlayers() returns)
function hurtTarget(tgt, n, fromX, fromZ, src) {
  if (!tgt.id) hurtPlayer(n, fromX, fromZ, src);
}
// interpolation for server-driven mob snapshots; single-player worlds do not use it
function netMobStep(m, dt) {
  const p = m.pos, nt = m.nt; if (!nt) return;
  const ox = p.x, oy = p.y, oz = p.z;
  if (Math.hypot(nt.x - p.x, nt.y - p.y, nt.z - p.z) > 8) p.set(nt.x, nt.y, nt.z);
  else { const k = Math.min(1, dt * 10); p.x += (nt.x - p.x) * k; p.y += (nt.y - p.y) * k; p.z += (nt.z - p.z) * k; }
  const id = Math.max(dt, 1e-3);
  m.vel.set((p.x - ox) / id, (p.y - oy) / id, (p.z - oz) / id);
  const wasGround = m.onGround; m.onGround = Math.abs(nt.y - p.y) < 0.05 && Math.abs(m.vel.y) < 0.6;
  if (m.onGround && !wasGround && m.fallV < -5) m.squash = Math.min(0.22, -m.fallV * 0.016);
  m.fallV = m.vel.y;
  let dy = nt.yaw - m.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); m.yaw += dy * Math.min(1, dt * 12);
}
function updateMobs(dt) {
  const PL = mobPlayers();
  RSTATS.mobAnim = RSTATS.mobSkip = 0;
  // reverse index loop avoids the per-frame [...mobs] copy. A creeper's explode() can remove several mobs below i, so
  // re-check the slot each step instead of assuming i is still in range.
  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i]; if (!m) continue;
    const def = m.def, p = m.pos;
    const tgt = m.remote ? PL[0] : (m.foe || nearestPlayer(PL, p)), pp = tgt.pos;
    const dx = pp.x - p.x, dz = pp.z - p.z, dy = pp.y - p.y, dist = Math.hypot(dx, dz, dy);
    if (!m.remote && !m.keep && !m.foe && (dist > 100 || (dist > 40 && def.hostile && Math.random() < dt / 30))) { removeMob(m); continue; } // far away: despawn (also when their chunk is unloaded)
    const c = chunks.get(ck(Math.floor(p.x) >> 4, Math.floor(p.z) >> 4));
    if (!c || !c.meshed) { m.g.visible = false; if (m.blob) m.blob.visible = false; continue; }
    m.g.visible = true;
    m.hurt = Math.max(0, m.hurt - dt); m.attackCD -= dt; m.ai -= dt;
    if (m.sheared && (m.woolT -= dt) <= 0) m.sheared = false;
    if (m.L.fleece) for (const f of m.L.fleece) {
      f.visible = true;
      f.scale.setScalar(m.sheared ? 0.84 : 1);
      const u = f.material && f.material.uniforms && f.material.uniforms.uTint;
      if (u) u.value.setRGB(m.sheared ? 0.86 : 1, m.sheared ? 0.66 : 1, m.sheared ? 0.6 : 1);
    }
    if (m.loveCd > 0) m.loveCd -= dt;
    if (m.inLove > 0) {
      m.inLove -= dt; if (m.inLove <= 0) { m.inLove = 0; m.loveCd = Math.max(m.loveCd, 8); }
      else if (Math.random() < dt * 2.5) burstColor(p.x, p.y + def.h + 0.15, p.z, 0xff6f9a, 3);
    }
    if ((m.voiceT -= dt) <= 0) { m.voiceT = 6 + Math.random() * 14; if (!(def.npc && dayLight < 0.35)) mobVoice(m, dist); }
    if (m.remote) netMobStep(m, dt);
    else if (m.baby && (m.growT -= dt) <= 0) { m.baby = false; m.scl = 1; if (m.L.head) m.L.head.scale.setScalar(1); }
    if (def.aquatic) { updateAquatic(m, dt, dist, dx, dy, dz); continue; }
    let chase = false;
    if (!m.remote) {
    if (m.angry > 0) m.angry -= dt;
    let wantX = 0, wantZ = 0, speed = def.speed;
    chase = m.foe ? !tgt.dead && !tgt.follow && dist < 40 : !m.calm && (def.hostile || m.angry > 0) && !tgt.dead && world.mode === 'survival' && dist < 18;
    if (chase) {
      m.yaw = Math.atan2(dx, dz);
      if (def.ranged && dist < 7) speed = 0;
      wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw);
      if (def.creeper && dist < 3) { speed = 0; m.fuse += dt; if (m.fuse > 1.5) { const cx = p.x, cy = p.y, cz = p.z; removeMob(m); explode(Math.floor(cx), Math.floor(cy), Math.floor(cz), 3); continue; } }
      else if (def.creeper) m.fuse = Math.max(0, m.fuse - dt);
      if (!def.creeper && !def.ranged && dist < 1.5 && m.attackCD <= 0) { m.attackCD = 1; hurtTarget(tgt, def.dmg || 2, p.x, p.z, def.n); m.swing = 0.4; }
      if (def.ranged && dist < 16 && m.attackCD <= 0) { m.attackCD = 2; shootArrow(m, pp); }
    } else {
      const lured = !def.npc && !def.neutral && dist < 10 && !tgt.dead && (tgt.heldId === APPLE_ID || (BREED_IDS[m.type] && BREED_IDS[m.type].includes(tgt.heldId)));
      if (!(m.panic > 0) && def.shy && dist < 4.5 && !lured && (Math.hypot(tgt.vel.x, tgt.vel.z) > 0.5 || dist < 2.5)) { m.panic = 1.5; m.fleeYaw = Math.atan2(-dx, -dz); }
      if (m.panic > 0) {
        m.panic -= dt; speed *= 2;
        if (m.fleeYaw !== undefined && m.panic > 0.5) { m.yaw = m.fleeYaw + Math.sin(m.t * 3) * 0.5; } // run away from the attacker, zig-zagging
        else if (m.ai <= 0) { m.yaw = Math.random() * 6.28; m.ai = 1; }
        wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw);
        if (m.panic <= 0) m.fleeYaw = undefined;
      } else if (lured) { // follow the player holding food, stop at arm's length
        const ty = Math.atan2(dx, dz); m.yaw += Math.atan2(Math.sin(ty - m.yaw), Math.cos(ty - m.yaw)) * Math.min(1, dt * 6);
        if (Math.hypot(dx, dz) > 2.2) { wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw); speed *= 0.9; }
      } else if (def.npc && dayLight < 0.35) { /* villagers stand still at night */ }
      else {
        if (m.ai <= 0) {
          m.ai = 2 + Math.random() * 5; m.wander = Math.random() < 0.55 ? Math.random() * 6.28 : null;
          // herding: drift back towards the group's centre when straying
          let cx = 0, cz = 0, n = 0;
          for (const o of mobs) if (o !== m && o.type === m.type) { const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z); if (d < 16) { cx += o.pos.x; cz += o.pos.z; n++; } }
          if (n && m.wander !== null && Math.hypot(cx / n - p.x, cz / n - p.z) > 4) m.wander = Math.atan2(cx / n - p.x, cz / n - p.z) + (Math.random() - 0.5) * 0.8;
          if (m.baby && Math.random() < 0.7) { const mom = mobs.find(o => o.type === m.type && !o.baby && o.pos.distanceTo(p) < 12); if (mom) m.wander = Math.atan2(mom.pos.x - p.x, mom.pos.z - p.z); }
        }
        if (m.wander !== null) { m.yaw += Math.atan2(Math.sin(m.wander - m.yaw), Math.cos(m.wander - m.yaw)) * Math.min(1, dt * 4); wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw); speed *= 0.6; }
      }
    }
    if (typeof DBG_MOVE === 'function') [wantX, wantZ, speed] = DBG_MOVE(m, wantX, wantZ, speed, dist, dx, dz);
    // ledge / lava avoidance: look one step ahead, refuse drops > 3 and lava or fire (panicking animals still can)
    if ((wantX || wantZ) && m.onGround && !(m.panic > 0 && !def.hostile)) {
      const ax = p.x + wantX * (def.hw + 0.6), az = p.z + wantZ * (def.hw + 0.6);
      let drop = 0; while (drop < 4 && !isSolid(blockAt(ax, p.y - 0.5 - drop, az)) && !isWater(blockAt(ax, p.y - 0.5 - drop, az))) drop++;
      const danger = [blockAt(ax, p.y + 0.2, az), blockAt(ax, p.y - 0.5 - drop, az)].some(b => b === BL.lava || (BL.fire && b === BL.fire));
      if (drop >= 4 || danger) {
        if (chase) { const side = (m.sideStep = m.sideStep || (Math.random() < 0.5 ? 1 : -1)); const ny = m.yaw + side * Math.PI / 2; wantX = Math.sin(ny) * 0.6; wantZ = Math.cos(ny) * 0.6; }
        else { wantX = wantZ = 0; m.yaw += Math.PI * (0.5 + Math.random()); m.wander = m.yaw; m.ai = 1.5; }
        m.vel.x *= 0.5; m.vel.z *= 0.5;
      }
    }
    if (def.hop && m.onGround && (wantX || wantZ)) m.vel.y = 5.5; // rabbits bound along
    // physics
    const inWater = isWater(getBlock(Math.floor(p.x), Math.floor(p.y + 0.3), Math.floor(p.z)));
    const acc = Math.min(1, dt * (m.onGround ? 10 : 2));
    m.vel.x += (wantX * speed - m.vel.x) * acc; m.vel.z += (wantZ * speed - m.vel.z) * acc;
    if (inWater && typeof waterFlowVec === 'function') { const fv = waterFlowVec(Math.floor(p.x), Math.floor(p.y + 0.3), Math.floor(p.z)); m.vel.x += fv[0] * 14 * dt; m.vel.z += fv[1] * 14 * dt; }
    if (inWater) { m.vel.y = Math.min(m.vel.y + 18 * dt, 2); } else { m.vel.y -= 28 * dt; if (def.flutter && m.vel.y < -2.5) { m.vel.y = -2.5; m.fall = 0; } }
    const startY = p.y;
    if (inWater && !m.wasWater && m.vel.y < -3) spawnSplash(p.x, Math.floor(p.y + 0.3) + 0.9, p.z, Math.min(2, -m.vel.y / 6));
    m.wasWater = inWater;
    if (moveBox(p, def.hw, def.h, 'y', m.vel.y * dt)) { if (m.vel.y < 0) { if (!m.onGround && m.vel.y < -5) m.squash = Math.min(0.22, -m.vel.y * 0.016); m.onGround = true; if (m.fall > 3.5) damageMob(m, Math.floor(m.fall - 3), p.x, p.z); m.fall = 0; } m.vel.y = 0; } else { m.onGround = false; if (m.vel.y < 0) m.fall += startY - p.y; }
    // horizontal move with the player's <= 0.6 step-up (slabs, stair steps) when walking on the ground
    const moveH = (ax, amt) => {
      const sx = p.x, sy = p.y, sz = p.z;
      if (!moveBox(p, def.hw, def.h, ax, amt)) return false;
      if (!m.onGround || m.vel.y > 0.01 || inWater || def.fly) return true;
      const bx = p.x, by = p.y, bz = p.z;
      p.set(sx, sy, sz);
      if (moveBox(p, def.hw, def.h, 'y', 0.6)) { p.set(bx, by, bz); return true; }
      const blocked = moveBox(p, def.hw, def.h, ax, amt);
      moveBox(p, def.hw, def.h, 'y', -0.6);
      if (Math.abs(p[ax] - (ax === 'x' ? bx : bz)) < 1e-4 || p.y - sy < 1e-3 || boxHits(p.x, p.y, p.z, def.hw, def.h)) { p.set(bx, by, bz); return true; }
      return blocked;
    };
    const hx = moveH('x', m.vel.x * dt), hz = moveH('z', m.vel.z * dt);
    if ((hx || hz) && m.onGround && (wantX || wantZ)) {
      // only jump if the obstacle is one block high (headroom above it); otherwise turn to walk around it
      const fx = p.x + wantX * (def.hw + 0.4), fz = p.z + wantZ * (def.hw + 0.4);
      if (!isSolid(blockAt(fx, p.y + 1.2, fz)) && !isSolid(blockAt(fx, p.y + 1.2 + Math.min(def.h, 1.8), fz))) m.vel.y = 8.2;
      else if (!chase) { m.yaw += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2; m.wander = m.yaw; }
      else { const ny = m.yaw + Math.PI / 2 * (m.sideStep || 1); m.vel.x += Math.sin(ny) * 2; m.vel.z += Math.cos(ny) * 2; }
    }
    if (p.y < -20) { removeMob(m); continue; }
    if (getBlock(Math.floor(p.x), Math.floor(p.y + 0.2), Math.floor(p.z)) === BL.lava) damageMob(m, 4, p.x, p.z);
    // burn in daylight
    if (def.burns && dayLight > 0.7 && skyAt(Math.floor(p.x), Math.floor(p.y + 1.6), Math.floor(p.z)) && !inWater) { m.burnT = (m.burnT || 0) + dt; if (m.burnT > 1) { m.burnT = 0; m.hurt = 0; damageMob(m, 2, p.x, p.z); if (Math.random() < 0.8) burstColor(p.x - 0.5, p.y + 1, p.z - 0.5, 0xff8020, 4); } }
    } // !m.remote
    // animation: off-screen (and not right next to you) -> only keep the model where the mob is; no pose/light work
    if (m.swing > 0) m.swing -= dt;
    if (dist > 14 && typeof CULL !== 'undefined' && !CULL.sees(p.x, p.y + def.h * 0.5, p.z, Math.max(def.h, def.hw * 2) + 0.5)) {
      m.t += dt; m.g.position.copy(p); m.g.rotation.y = m.yaw; m.g.visible = false;   // keep it out of the render list entirely
      placeBlob(m.blob, p.x, p.y, p.z, true); RSTATS.mobSkip++; continue;
    }
    RSTATS.mobAnim++;
    const hs = Math.hypot(m.vel.x, m.vel.z);
    m.walk += hs * dt * 4;
    const sw = Math.sin(m.walk) * Math.min(1, hs / 1.5) * 0.8;
    const L = m.L;
    if (L.legs) { L.legs[0].rotation.x = sw; L.legs[3].rotation.x = sw; L.legs[1].rotation.x = -sw; L.legs[2].rotation.x = -sw; }
    if (L.legL) { L.legL.rotation.x = sw; L.legR.rotation.x = -sw; }
    if (L.armL) {
      if (m.type === 'zombie') { L.armL.rotation.x = L.armR.rotation.x = -Math.PI / 2 + Math.sin(m.walk * 0.5) * 0.1 - (m.swing > 0 ? Math.sin(m.swing * 8) * 0.4 : 0); }
      else if (m.type === 'skeleton') { L.armR.rotation.x = -Math.PI / 2; L.armL.rotation.x = -sw; }
      else { L.armL.rotation.x = -sw; L.armR.rotation.x = sw; }
    }
    m.t += dt;
    const idle = hs < 0.2;
    // head: look at the player when close (passive) or chasing; sheep graze when idle
    let hy = 0, hp = 0;
    if (L.head && m.remote) { const k = Math.min(1, dt * 8); m.headYaw += ((m.nhy || 0) - m.headYaw) * k; m.headPitch += ((m.nhp || 0) - m.headPitch) * k; L.head.rotation.y = m.headYaw; L.head.rotation.x = m.headPitch; }
    else if (L.head) {
      const lookD = Math.hypot(dx, dz);
      if (chase || (!def.hostile && dist < 7 && !m.panic)) {
        hy = Math.atan2(Math.sin(Math.atan2(dx, dz) - m.yaw), Math.cos(Math.atan2(dx, dz) - m.yaw));
        hy = Math.max(-1.1, Math.min(1.1, hy));
        hp = -Math.atan2(dy + 1.6 - def.h * 0.85, lookD) * 0.6;
      } else hy = Math.sin(m.t * 0.37) * 0.25 * (idle ? 1 : 0.3);
      if (m.type === 'sheep' || m.type === 'cow') {
        if (m.graze > 0) m.graze -= dt; else if (idle && !m.panic && m.wander === null && Math.random() < dt * 0.12) m.graze = 2 + Math.random() * 2;
        if (m.graze > 0) { hp = 0.95 + Math.sin(m.t * 9) * 0.06; hy = 0; }
      }
      const k = Math.min(1, dt * 8);
      m.headYaw += (hy - m.headYaw) * k; m.headPitch += (hp - m.headPitch) * k;
      L.head.rotation.y = m.headYaw; L.head.rotation.x = m.headPitch;
    }
    if (L.tail) {
      if (m.type === 'wolf') { L.tail.rotation.x = m.angry > 0 ? 1.3 : 0.6; L.tail.rotation.z = m.angry > 0 ? 0 : Math.sin(m.t * (dist < 6 ? 14 : 5)) * 0.5; }
      else if (m.type === 'fox') { L.tail.rotation.x = 0.9 + Math.sin(m.t * 1.1) * 0.08; L.tail.rotation.z = Math.sin(m.t * 2) * 0.2; }
      else { L.tail.rotation.x = 0.35 + Math.sin(m.t * 1.3) * 0.08; L.tail.rotation.z = Math.sin(m.t * (idle ? 3 : 9)) * (idle ? 0.25 : 0.4); }
    }
    if (L.wingL) { const fl = m.onGround ? Math.max(0, Math.sin(m.t * 3) - 0.95) * 8 : 0.6 + Math.sin(m.t * 40) * 0.6; L.wingL.rotation.z = -fl; L.wingR.rotation.z = fl; }
    if (def.npc && L.armL) { L.armL.rotation.x = L.armR.rotation.x = -0.75; L.armL.rotation.z = 0.35; L.armR.rotation.z = -0.35; }
    if (m.type === 'wolf' && L.head) { const want = m.angry > 0 ? 'm_wolf_angry' : 'm_wolf'; if (m.face !== want) { m.face = want; const t = skinAtlas(want).tex; L.head.traverse(o => { if (o.material && o.material.uniforms) o.material.uniforms.map.value = t; }); } }
    if (m.tag) m.tag.visible = dist < 16;
    if (L.armL && m.type === 'zombie' && idle) { L.armL.rotation.z = Math.sin(m.t * 1.7) * 0.05; L.armR.rotation.z = -Math.sin(m.t * 1.9) * 0.05; }
    // squash & stretch: landing squash (damped spring), idle breathing, stretch while rising
    m.squash *= Math.max(0, 1 - dt * 7);
    const breathe = Math.sin(m.t * 2.2) * 0.012 * (idle ? 1 : 0.3);
    const air = m.onGround ? 0 : Math.max(-0.06, Math.min(0.06, m.vel.y * 0.006));
    let sy = 1 - m.squash + breathe + air, sxz = 1 + m.squash * 0.6 - air * 0.5;
    // creeper: swell and pulse white while the fuse burns
    let white = 0;
    if (def.creeper && m.fuse > 0) {
      const f = Math.min(1, m.fuse / 1.5), pulse = 0.5 + 0.5 * Math.sin(m.fuse * (8 + f * 22));
      sxz *= 1 + f * 0.18 + pulse * f * 0.06; sy *= 1 + f * 0.08;
      white = pulse * (0.25 + f * 0.55);
    }
    const ks = m.scl || 1;
    m.g.position.copy(p); m.g.rotation.y = m.yaw; m.g.scale.set(sxz * ks, sy * ks, sxz * ks);
    const [ls, lb] = entLight(p.x, p.y + 1, p.z);
    setEntLight(m.g, ls, lb, Math.min(1, m.hurt / 0.3), white, 1, true);
    placeBlob(m.blob, p.x, p.y, p.z, true);
  }
  updateDying(dt);
  sweepBlobs(dt);
  updateArrows(dt);
}
// ---------- aquatic mobs (fish schools, squid) ----------
const _schAl = new THREE.Vector3(), _schCo = new THREE.Vector3(), _schSep = new THREE.Vector3(), _schAh = new THREE.Vector3(); // scratch (no per-fish allocations)
function updateAquatic(m, dt, dist, dx, dy, dz) {
  const def = m.def, p = m.pos, L = m.L;
  const wet = isWater(blockAt(p.x, p.y + def.h * 0.5, p.z));
  m.t += dt;
  if (m.remote) { /* position/yaw come from the authority's snapshots (netMobStep) */ }
  else if (wet) {
    m.dry = 0;
    if (m.ai <= 0) {
      m.ai = 1.5 + Math.random() * 3;
      m.swim.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.5, Math.random() - 0.5).normalize();
    }
    if (m.panic > 0) { m.panic -= dt; if (dist > 0.1) m.swim.set(-dx, -dy * 0.3, -dz).normalize(); }
    if (def.school) { // boids-lite: align with & stay near schoolmates
      const al = _schAl.set(0, 0, 0), co = _schCo.set(0, 0, 0); let n = 0;
      for (const o of mobs) if (o !== m && o.type === m.type) { const d2 = o.pos.distanceToSquared(p); if (d2 < 25) { al.add(o.swim); co.add(o.pos); n++; if (d2 < 0.36 && d2 > 1e-6) m.swim.addScaledVector(_schSep.subVectors(p, o.pos).normalize(), dt * 3); if (n >= 8) break; } }
      if (n) { co.divideScalar(n).sub(p); m.swim.addScaledVector(al.divideScalar(n), dt * 1.5).addScaledVector(co, dt * 0.4).normalize(); }
    }
    // keep inside water: probe ahead, steer back if it's not water
    const ah = _schAh.copy(p).addScaledVector(m.swim, 1.2);
    if (!isWater(blockAt(ah.x, ah.y + def.h * 0.5, ah.z))) { m.swim.multiplyScalar(-1); m.swim.y = -Math.abs(m.swim.y) * 0.5; m.ai = 1; }
    let sp = def.speed * (m.panic > 0 ? 2.2 : 1);
    if (m.type === 'squid') { const ph = (m.t * 1.2) % 1; sp *= ph < 0.3 ? 2.2 : 0.25; } // jet pulses
    const k = Math.min(1, dt * 3);
    m.vel.x += (m.swim.x * sp - m.vel.x) * k; m.vel.y += (m.swim.y * sp - m.vel.y) * k; m.vel.z += (m.swim.z * sp - m.vel.z) * k;
  } else { // stranded: flop about and slowly suffocate
    m.vel.y -= 28 * dt; m.vel.x *= 0.9; m.vel.z *= 0.9;
    if (m.onGround && Math.random() < dt * 3) { m.vel.y = 4; m.vel.x = (Math.random() - 0.5) * 3; m.vel.z = (Math.random() - 0.5) * 3; }
    if ((m.dry += dt) > 2) { m.dry = 0.5; m.hurt = 0; damageMob(m, 1, p.x, p.z); if (m.dead) return; }
  }
  if (!m.remote) {
    if (moveBox(p, def.hw, def.h, 'y', m.vel.y * dt)) { m.onGround = m.vel.y < 0; m.vel.y = 0; } else m.onGround = false;
    if (moveBox(p, def.hw, def.h, 'x', m.vel.x * dt)) { m.vel.x = 0; m.swim.x *= -1; }
    if (moveBox(p, def.hw, def.h, 'z', m.vel.z * dt)) { m.vel.z = 0; m.swim.z *= -1; }
    if (p.y < -20) { removeMob(m); return; }
  }
  const hs = Math.hypot(m.vel.x, m.vel.z);
  if (hs > 0.1 && !m.remote) { const ty = Math.atan2(m.vel.x, m.vel.z); m.yaw += Math.atan2(Math.sin(ty - m.yaw), Math.cos(ty - m.yaw)) * Math.min(1, dt * 5); }
  if (m.type === 'fish') {
    if (L.tail) L.tail.rotation.y = Math.sin(m.t * (8 + hs * 6)) * 0.6;
    m.g.rotation.set(wet ? -Math.atan2(m.vel.y, hs + 0.01) * 0.7 : 0, m.yaw, wet ? 0 : Math.PI / 2, 'YXZ');
  } else {
    const ph = (m.t * 1.2) % 1, spread = ph < 0.3 ? 0.9 - ph * 2 : 0.3 + Math.sin(ph * Math.PI) * 0.5;
    for (const t of L.tent) { t.rotation.x = Math.cos(t.userData.a) * spread; t.rotation.z = -Math.sin(t.userData.a) * spread; }
    m.g.rotation.set(wet ? 0.3 + Math.sin(m.t * 0.7) * 0.15 : 0, m.yaw, 0, 'YXZ');
  }
  m.g.position.copy(p);
  const [ls, lb] = entLight(p.x, p.y + 0.5, p.z);
  setEntLight(m.g, ls, lb, Math.min(1, m.hurt / 0.3), 0, 1, true);
  placeBlob(m.blob, p.x, p.y, p.z, !wet);
}
// ---------- spawning ----------
let spawnTimer = 0;
function spawnTick(dt) {
  spawnTimer -= dt; if (spawnTimer > 0) return; spawnTimer = 0.6;
  if (!gameRule('doMobSpawning')) return;
  const PL = mobPlayers().filter(t => !t.dead), pp = (PL[Math.random() * PL.length | 0] || { pos: player.pos }).pos; // spawn around a random player
  let passive = 0, hostile = 0, aquatic = 0, npcs = 0;
  for (const m of mobs) { const d = m.def; if (d.hostile) hostile++; else if (d.aquatic) aquatic++; if (d.npc) npcs++; else if (!d.hostile && !d.aquatic) passive++; }
  for (let tries = 0; tries < 3; tries++) {
    const a = Math.random() * 6.28, r = 24 + Math.random() * 30;
    const x = Math.floor(pp.x + Math.cos(a) * r), z = Math.floor(pp.z + Math.sin(a) * r);
    const c = chunks.get(ck(x >> 4, z >> 4)); if (!c || !c.meshed) continue;
    const top = c.hm[(z & 15) * CS + (x & 15)];
    // water spawn: fish schools and squid in water columns at least 3 deep
    if (aquatic < 12 && Math.random() < 0.35) {
      let wy = Math.max(top, SEA); while (wy > 1 && !isWaterSource(getBlock(x, wy, z)) && wy > top - 2) wy--;
      if (isWaterSource(getBlock(x, wy, z))) {
        let depth = 0; while (depth < 12 && isWaterSource(getBlock(x, wy - depth, z))) depth++;
        if (depth >= 3) {
          const my = wy - Math.floor(depth / 2);
          if (Math.random() < 0.3 && depth >= 4) spawnMob('squid', x + 0.5, my - 0.5, z + 0.5);
          else { const n = 3 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) spawnMob('fish', x + 0.2 + Math.random() * 0.6, my + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6); }
          return;
        }
      }
    }
    if (Math.random() < 0.5) {
      // surface spawn
      const ground = getBlock(x, top, z);
      if (getBlock(x, top + 1, z) || getBlock(x, top + 2, z)) continue;
      if ((ground === BL.grass || (BL.snow && ground === BL.snow)) && passive < 12 && dayLight > 0.5) {
        const b = typeof surface === 'function' ? surface(x, z).b : 'plains';
        if (npcs < 3 && ground === BL.grass && (b === 'plains' || b === 'meadow') && Math.random() < 0.12) {
          const n = 1 + (Math.random() * 2 | 0); for (let i = 0; i < n; i++) spawnMob('villager', x + 0.5 + i * 0.6, top + 1, z + 0.5); return;
        }
        let pool = ['pig', 'cow', 'sheep', 'chicken'];
        if (b === 'taiga') pool = ['wolf', 'wolf', 'fox', 'fox', 'rabbit', 'sheep'];
        else if (b === 'snow') pool = ['fox', 'rabbit', 'rabbit', 'wolf'];
        else if (b === 'forest' || b === 'birch_forest') pool = ['pig', 'cow', 'chicken', 'wolf', 'rabbit'];
        else if (b === 'plains' || b === 'meadow') pool = ['pig', 'cow', 'sheep', 'chicken', 'chicken', 'rabbit'];
        else if (ground !== BL.grass) continue;
        const t = pool[Math.random() * pool.length | 0];
        if (MOBS[t].hostile && world && world.difficulty === 'peaceful') continue;
        const n = t === 'wolf' ? 2 + (Math.random() * 3 | 0) : t === 'fox' ? 1 + (Math.random() * 2 | 0) : 1 + (Math.random() * 3 | 0);
        const babies = Math.random() < 0.3 && t !== 'wolf';
        for (let i = 0; i < n; i++) spawnMob(t, x + 0.5 + i * 0.3, top + 1, z + 0.5, { baby: babies && i > 0 && Math.random() < 0.6 });
        return;
      }
      if (dayLight < 0.35 && hostile < 14 && ground && B[ground].solid && world.mode === 'survival') {
        spawnMob(['zombie', 'zombie', 'skeleton', 'creeper'][Math.random() * 4 | 0], x + 0.5, top + 1, z + 0.5); return;
      }
    } else if (hostile < 14 && world.mode === 'survival' && top > 8) {
      // cave spawn in darkness
      const y = 5 + Math.floor(Math.random() * (top - 8));
      if (getBlock(x, y, z) || getBlock(x, y + 1, z) || !isSolid(getBlock(x, y - 1, z))) continue;
      if (skyAt(x, y, z) || blockLight(x + 0.5, y + 0.5, z + 0.5, nearbyLights(c.cx, c.cz)) > 0.3) continue;
      if (PL.some(t => Math.hypot(x - t.pos.x, y - t.pos.y, z - t.pos.z) < 16)) continue;
      spawnMob(['zombie', 'skeleton', 'creeper'][Math.random() * 3 | 0], x + 0.5, y, z + 0.5); return;
    }
  }
}
// ---------- arrows ----------
const arrows = [];
const arrowGeo = new THREE.BoxGeometry(0.05, 0.05, 0.5), arrowMat = new THREE.MeshBasicMaterial({ color: 0x8a6a3a });
function shootArrow(m, at) {
  at = at || player.pos;
  const from = new THREE.Vector3(m.pos.x, m.pos.y + 1.5, m.pos.z);
  const to = new THREE.Vector3(at.x, at.y + 1.2, at.z);
  const d = to.clone().sub(from), dist = d.length();
  d.normalize(); const v = d.multiplyScalar(18); v.y += dist * 0.28;
  const mesh = new THREE.Mesh(arrowGeo, arrowMat); scene.add(mesh);
  const a = { pos: from, vel: v, mesh, life: 6, dmg: m.def.dmg, from: m.def.n };
  arrows.push(a);
  sndc('bow', 1800, 0.08, 0.3);
  return a;
}
// player-fired arrow: charge 0..1 sets speed and damage; the block collision still stops it
function playerArrow(power) {
  const from = new THREE.Vector3(player.pos.x, player.pos.y + EYE, player.pos.z), dir = lookDir().clone().normalize();
  const start = from.addScaledVector(dir, 0.45);
  const v = dir.multiplyScalar(26 + power * 16);
  const spread = (1 - power) * 0.9;
  v.x += (Math.random() - 0.5) * spread; v.y += (Math.random() - 0.5) * spread; v.z += (Math.random() - 0.5) * spread;
  const mesh = new THREE.Mesh(arrowGeo, arrowMat); scene.add(mesh);
  const a = { owner: 'player', pos: start, vel: v, mesh, life: 8, dmg: 2 + power * 7, from: 'Player' };
  arrows.push(a);
  sndc('bow', 1750, 0.08, 0.35);
  return a;
}
// visual-only arrow (damage is decided by the caller)
function ghostArrow(x, y, z, vx, vy, vz) {
  const mesh = new THREE.Mesh(arrowGeo, arrowMat); scene.add(mesh);
  arrows.push({ pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(vx, vy, vz), mesh, life: 6, dmg: 0, visual: true });
}
const _arrowAim = new THREE.Vector3();   // scratch: lookAt target without a per-arrow allocation every frame
function updateArrows(dt) {
  for (let i = arrows.length - 1; i >= 0; i--) {
    const a = arrows[i];
    a.life -= dt;
    if (!a.stuck) {
      a.vel.y -= 16 * dt;
      a.pos.addScaledVector(a.vel, dt);
      a.mesh.position.copy(a.pos); a.mesh.lookAt(_arrowAim.copy(a.pos).add(a.vel));
      if (isSolid(getBlock(Math.floor(a.pos.x), Math.floor(a.pos.y), Math.floor(a.pos.z)))) a.stuck = true;
      if (!a.stuck) {
        if (a.owner === 'player') {
          for (const m of mobs) {
            if (m.dead) continue;
            const hw = m.def.hw + 0.35;
            if (Math.abs(a.pos.x - m.pos.x) < hw && Math.abs(a.pos.z - m.pos.z) < hw && a.pos.y > m.pos.y - 0.1 && a.pos.y < m.pos.y + m.def.h + 0.3) {
              damageMob(m, a.dmg, player.pos.x, player.pos.z, true); a.life = 0; break;
            }
          }
        } else if (!a.visual) {
          for (const t of mobPlayers()) {
            const pp = t.pos;
            if (!t.dead && Math.abs(a.pos.x - pp.x) < 0.4 && Math.abs(a.pos.z - pp.z) < 0.4 && a.pos.y > pp.y && a.pos.y < pp.y + 1.8) { hurtTarget(t, a.dmg, a.pos.x - a.vel.x, a.pos.z - a.vel.z, a.from); a.life = 0; break; }
          }
        } else { const pp = player.pos; if (Math.abs(a.pos.x - pp.x) < 0.4 && Math.abs(a.pos.z - pp.z) < 0.4 && a.pos.y > pp.y && a.pos.y < pp.y + 1.8) a.life = 0; }
      }
    }
    if (a.life <= 0) { scene.remove(a.mesh); arrows.splice(i, 1); }
  }
}
function raycastMobs(o, dir, maxD) {
  let best = null, bt = maxD;
  for (const m of mobs) {
    const hw = m.def.hw + 0.1, min = [m.pos.x - hw, m.pos.y, m.pos.z - hw], max = [m.pos.x + hw, m.pos.y + m.def.h, m.pos.z + hw];
    let t0 = 0, t1 = bt;
    const oa = [o.x, o.y, o.z], da = [dir.x, dir.y, dir.z];
    let hit = true;
    for (let k = 0; k < 3; k++) {
      const inv = 1 / (da[k] || 1e-9); let a = (min[k] - oa[k]) * inv, b = (max[k] - oa[k]) * inv;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { hit = false; break; }
    }
    if (hit && t0 < bt) { bt = t0; best = m; }
  }
  return best ? { mob: best, t: bt } : null;
}

// ================= DROPPED ITEMS =================
const droppedItems = [], EMPTY_ITEMS = [];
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
function dropItem(st, x, y, z, burst, vel) {
  if (!st || st.count <= 0) return;
  // extruded voxel sprite / mini block (cached per id; cloned because pickup disposes the mesh geometry)
  const g = itemGeometry(st.id, 0.25);
  const mesh = new THREE.Mesh(g.geo.clone(), entMat(atlasTex, { alphaTest: 0.5, vc: true }));
  scene.add(mesh);
  const e = { stack: st, pos: new THREE.Vector3(x, y, z), vel: vel || new THREE.Vector3(burst ? (Math.random() - 0.5) * 3 : 0, burst ? 4 : 0, burst ? (Math.random() - 0.5) * 3 : 0), mesh, age: 0, pickupDelay: vel ? 1.5 : 0.4, spin: Math.random() * 6,
    blob: makeBlob(0.22), squash: 0, wasWater: false };
  e.blob.userData.owner = e; droppedItems.push(e);
  return e;
}
let dropMergeT = 0;
function updateDropped(dt) {
  const pp = player.pos, inst = !!S.instItems;
  const mergeScan = (dropMergeT -= dt) <= 0; if (mergeScan) dropMergeT = 0.5; // O(n^2) merge only twice a second
  for (let i = droppedItems.length - 1; i >= 0; i--) {
    const e = droppedItems[i], p = e.pos;
    e.age += dt; e.pickupDelay -= dt;
    const c = chunks.get(ck(Math.floor(p.x) >> 4, Math.floor(p.z) >> 4));
    if (!c || !c.meshed) { if (e.age > 300) { scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); killBlob(e.blob); droppedItems.splice(i, 1); } continue; }
    const inWater = isWater(getBlock(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)));
    e.vel.y -= (inWater ? 4 : 20) * dt; if (inWater) e.vel.y = Math.max(e.vel.y, -1);
    if (inWater && !e.wasWater && e.vel.y < -4) spawnSplash(p.x, Math.floor(p.y) + 0.9, p.z, 0.4);
    e.wasWater = inWater;
    if (moveBox(p, 0.12, 0.25, 'y', e.vel.y * dt)) { if (e.vel.y < -3) e.squash = Math.min(0.3, -e.vel.y * 0.03); e.vel.y = 0; e.vel.x *= 0.6; e.vel.z *= 0.6; }
    if (moveBox(p, 0.12, 0.25, 'x', e.vel.x * dt)) e.vel.x = 0;
    if (moveBox(p, 0.12, 0.25, 'z', e.vel.z * dt)) e.vel.z = 0;
    e.vel.x *= 1 - dt * 2; e.vel.z *= 1 - dt * 2;
    // stuck inside a block: pop up
    if (boxHits(p.x, p.y, p.z, 0.1, 0.2)) p.y += dt * 4;
    // merge with nearby identical stacks
    if (mergeScan) for (let j = i - 1; j >= 0; j--) {
      const o = droppedItems[j];
      if (o.stack.id === e.stack.id && !e.stack.dur && !o.nid && !e.nid && o.pos.distanceToSquared(p) < 0.8 && o.stack.count + e.stack.count <= maxStack(e.stack.id)) {
        o.stack.count += e.stack.count; e.stack.count = 0; break;
      }
    }
    // magnet + pickup
    const dx = pp.x - p.x, dy = pp.y + 0.8 - p.y, dz = pp.z - p.z, d = Math.hypot(dx, dy, dz);
    if (e.pickupDelay <= 0 && !player.dead && d < 1.8 && e.stack.count > 0) {
      if (d < 0.9) {
        const left = addItem(e.stack.id, e.stack.count, e.stack.dur);
        if (left < e.stack.count) sndc('pickup', 2400, 0.05, 0.2);
        e.stack.count = left;
      } else if (canAdd(e.stack.id)) { p.x += dx / d * dt * 8; p.y += dy / d * dt * 8; p.z += dz / d * dt * 8; }
    }
    if (e.stack.count <= 0 || e.age > 300 || p.y < -20) { scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); killBlob(e.blob); droppedItems.splice(i, 1); continue; }
    // smooth bob + spin, landing squash, periodic glint sweep, blink before despawn
    const bob = (Math.sin(e.age * 2.2 + e.spin) * 0.5 + 0.5) * 0.09;
    e.squash *= Math.max(0, 1 - dt * 9);
    e.mesh.position.set(p.x, p.y + 0.16 + bob, p.z);
    e.mesh.rotation.y = e.age * 1.4 + e.spin;
    e.mesh.rotation.z = Math.sin(e.age * 1.1 + e.spin) * 0.08;
    const sc0 = (e.stack.count > 1 ? 1.15 : 1) * Math.min(1, 0.4 + e.age * 4);
    e.mesh.scale.set(sc0 * (1 + e.squash * 0.5), sc0 * (1 - e.squash), sc0 * (1 + e.squash * 0.5));
    const gp = (e.age * 0.45 + e.spin * 0.1) % 1, glint = Math.pow(Math.max(0, 1 - Math.abs(gp - 0.5) * 12), 2) * 0.45;
    if (!(e.lightT > 0)) { const [ls, lb] = entLight(p.x, p.y + 0.3, p.z); e.mesh.material.uniforms.uL.value.set(ls, lb, 0); e.lightT = 0.25; } else e.lightT -= dt; // light lookup cached ~0.25s
    e.mesh.material.uniforms.uWhite.value = glint;
    e.instVis = e.age < 290 || Math.sin(e.age * 20) > 0;
    e.mesh.visible = e.instVis && !inst;
    placeBlob(e.blob, p.x, p.y, p.z, true, 0.8);
  }
  ITEM_INST.frame(inst ? droppedItems : EMPTY_ITEMS);
}

// ================= PARTICLES =================
// every particle is a scene object in `particles` (world reset should call clearParticles() so owned materials are disposed); behaviour in userData.kind
const particles = [], partGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1), partMats = {}, addMats = {};
const PART_CAP = 700;
const softTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(cv);
})();
const ringGeo = new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2);
// debris: small boxes whose UVs cover a random 3x3-texel patch of a tile; tile placement comes from the material's uTileOff
const debrisGeos = [];
for (let i = 0; i < 12; i++) {
  const g = new THREE.BoxGeometry(1, 1, 1), uv = g.attributes.uv, a = Math.floor(Math.random() * 13) / 16, b = Math.floor(Math.random() * 13) / 16;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, a + uv.getX(k) * 0.1875, b + uv.getY(k) * 0.1875);
  debrisGeos.push(g);
}
const debrisMats = {};
function debrisMat(tile) {
  let m = debrisMats[tile];
  if (!m) { m = debrisMats[tile] = entMat(atlasTex, { alphaTest: 0.5 }); const [u, v] = tileUV(tile); m.uniforms.uTileOff.value.set(u, v, 1 / ATLAS_N); }
  return m;
}
// see-through particles go on layer 7 so the shader pipeline draws them after the (refracting) water surface
// Batched particles: soft sprites and coloured cubes are lightweight proxies (pooled, never added to the scene) that are written into
// a few instanced draws each frame, instead of one draw call + one material per particle.
const PB_CAP = 1024;
class PSprite {
  constructor() { this.isPS = true; this.position = new THREE.Vector3(); this.scale = new THREE.Vector3(1, 1, 1); this.material = { color: new THREE.Color(), opacity: 1, rotation: 0, transparent: true, dispose() {} }; this.additive = false; this.userData = null; }
}
class PCube {
  constructor() { this.isPC = true; this.position = new THREE.Vector3(); this.rotation = new THREE.Euler(); this.scale = new THREE.Vector3(1, 1, 1); this.material = null; this.userData = null; }
}
const psPool = [], pcPool = [];
const SPRITE_BATCH = (() => {
  const VS = `attribute vec4 iPos; attribute vec4 iCol; attribute float iRot; varying vec2 vUv; varying vec4 vCol;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vCol = iCol;
  vec4 mvPosition = modelViewMatrix * vec4(iPos.xyz, 1.0);
  vec2 s = position.xy * iPos.w; float c = cos(iRot), sn = sin(iRot);
  mvPosition.xy += vec2(c * s.x - sn * s.y, sn * s.x + c * s.y);
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
  const FS = `uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  gl_FragColor = vec4(vCol.rgb * t.rgb, vCol.a * t.a);
#include <tonemapping_fragment>
#include <encodings_fragment>
#include <fog_fragment>
}`;
  function mk(additive) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const pos = new THREE.InstancedBufferAttribute(new Float32Array(PB_CAP * 4), 4), col = new THREE.InstancedBufferAttribute(new Float32Array(PB_CAP * 4), 4), rot = new THREE.InstancedBufferAttribute(new Float32Array(PB_CAP), 1);
    for (const a of [pos, col, rot]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', pos); g.setAttribute('iCol', col); g.setAttribute('iRot', rot); g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null } }]), vertexShader: VS, fragmentShader: FS,
      fog: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    mat.uniforms.map.value = softTex;
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.layers.set(7); m.visible = false; scene.add(m);
    return { m, g, pos, col, rot, list: [] };
  }
  const B = [mk(false), mk(true)], cp = new THREE.Vector3(), cd = new THREE.Vector3();
  function fill(b, sort) {
    const L = b.list, n = Math.min(L.length, PB_CAP);
    if (sort && n > 1) {   // back-to-front, like three's per-object transparent sort
      for (const s of L) s._d = (s.position.x - cp.x) * cd.x + (s.position.y - cp.y) * cd.y + (s.position.z - cp.z) * cd.z;
      L.sort((a, c) => c._d - a._d);
    }
    const P = b.pos.array, C = b.col.array, R = b.rot.array;
    for (let i = 0; i < n; i++) {
      const s = L[i], mt = s.material, j = i * 4;
      P[j] = s.position.x; P[j + 1] = s.position.y; P[j + 2] = s.position.z; P[j + 3] = s.scale.x;
      C[j] = mt.color.r; C[j + 1] = mt.color.g; C[j + 2] = mt.color.b; C[j + 3] = mt.opacity; R[i] = mt.rotation;
    }
    b.g.instanceCount = n; b.m.visible = n > 0;
    if (n) { b.pos.needsUpdate = b.col.needsUpdate = b.rot.needsUpdate = true; }
    L.length = 0;
  }
  return {
    add(s) { B[s.additive ? 1 : 0].list.push(s); },
    flush() { camera.getWorldPosition(cp); camera.getWorldDirection(cd); fill(B[0], true); fill(B[1], false); },
  };
})();
// coloured cubes / sparks: one InstancedMesh per material (created on first use)
const CUBE_BATCH = (() => {
  const map = new Map(), dummy = new THREE.Object3D();
  return {
    add(c) {
      let b = map.get(c.material);
      if (!b) {
        const im = new THREE.InstancedMesh(partGeo, c.material, PB_CAP); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0;
        if (c.material.transparent) im.layers.set(7);
        scene.add(im); map.set(c.material, b = { im, list: [] });
      }
      b.list.push(c);
    },
    flush() {
      for (const b of map.values()) {
        const n = Math.min(b.list.length, PB_CAP);
        for (let i = 0; i < n; i++) { const c = b.list[i]; dummy.position.copy(c.position); dummy.rotation.copy(c.rotation); dummy.scale.copy(c.scale); dummy.updateMatrix(); b.im.setMatrixAt(i, dummy.matrix); }
        b.im.count = n; b.im.visible = n > 0; if (n) b.im.instanceMatrix.needsUpdate = true;
        b.list.length = 0;
      }
    },
  };
})();
function cubeP(mat) { const c = pcPool.pop() || new PCube(); c.material = mat; c.rotation.set(0, 0, 0); c.scale.set(1, 1, 1); return c; }
function addPart(o, ud) {
  o.userData = ud; ud.max = ud.life;
  if (!o.isPS && !o.isPC) { if (o.material && o.material.transparent) o.layers.set(7); scene.add(o); }
  particles.push(o); return o;
}
function addMat(color) { return addMats[color] || (addMats[color] = new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); }
function spriteP(color, opacity, additive) {
  const s = psPool.pop() || new PSprite();
  s.material.color.setHex(color); s.material.opacity = opacity; s.material.rotation = 0; s.additive = !!additive; s.scale.set(1, 1, 1);
  return s;
}
// soft smoke puff: size = start scale, life seconds, grow = scale multiplier at end
function smokePuff(x, y, z, color = 0x888888, size = 0.5, life = 1.5, grow = 2.5, vel) {
  if (particles.length > PART_CAP) return;
  const s = spriteP(color, 0.75, false); s.position.set(x, y, z); s.scale.setScalar(size);
  addPart(s, { kind: 'smoke', own: true, v: vel || new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6), life, size, grow, op: 0.75 });
}
function burstColor(x, y, z, color, n = 14) {
  // player.js explode() signature: grey x30 then orange x20 -> replace with the full explosion effect
  if (color === 0x777777 && n >= 30) { explosionFx(x + 1.5, y + 1.5, z + 1.5, 3); return; }
  if (color === 0xffaa33 && n >= 20) return;
  const mat = partMats[color] || (partMats[color] = new THREE.MeshBasicMaterial({ color }));
  for (let i = 0; i < n && particles.length < PART_CAP; i++) {
    const m = cubeP(mat);
    m.position.set(x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    addPart(m, { kind: 'cube', v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4), life: 0.5 + Math.random() * 0.5, spin: (Math.random() - 0.5) * 10 });
  }
}
// block break / mining debris: textured fragments of the block's own tile, lit like the world, bouncing on terrain
function burst(x, y, z, id, n) {
  const d = B[id]; if (!d || !d.t) return;
  const tile = d.t[1], mat = debrisMat(tile);
  const [s, b] = entLight(x + 0.5, y + 0.5, z + 0.5); mat.uniforms.uL.value.set(s, b, 0);
  n = n || 18;
  for (let i = 0; i < n && particles.length < PART_CAP; i++) {
    const m = new THREE.Mesh(debrisGeos[Math.random() * debrisGeos.length | 0], mat);
    const px = Math.random(), py = Math.random(), pz = Math.random();
    m.position.set(x + 0.1 + px * 0.8, y + 0.1 + py * 0.8, z + 0.1 + pz * 0.8);
    const sz = 0.07 + Math.random() * 0.08; m.scale.setScalar(sz);
    m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    addPart(m, { kind: 'debris', v: new THREE.Vector3((px - 0.5) * 5, 1.5 + Math.random() * 3.5, (pz - 0.5) * 5), life: 0.9 + Math.random() * 0.8, sz, spin: (Math.random() - 0.5) * 14 });
  }
  if (n >= 8) for (let i = 0; i < 3; i++) smokePuff(x + 0.5 + (Math.random() - 0.5) * 0.6, y + 0.3 + Math.random() * 0.5, z + 0.5 + (Math.random() - 0.5) * 0.6, tileAvg(tile), 0.35, 0.7, 2, new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3, (Math.random() - 0.5) * 0.8));
}
function shockRing(x, y, z, color, r, life, op = 0.8) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
  m.position.set(x, y, z); m.scale.setScalar(0.1);
  addPart(m, { kind: 'ring', own: true, life, r, op });
}
// explosion: flash, dark smoke billows, bright sparks, ground shockwave ring
function explosionFx(x, y, z, power = 3) {
  const fl = spriteP(0xffe0a0, 1, true); fl.position.set(x, y, z); fl.scale.setScalar(power * 2.2);
  addPart(fl, { kind: 'flash', own: true, life: 0.18, size: power * 2.2 });
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * 6.283, e = Math.random() * 1.2, sp = 1 + Math.random() * 2.5;
    const v = new THREE.Vector3(Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 0.8, Math.sin(a) * Math.cos(e) * sp);
    const g = 0x40 + (Math.random() * 0x40 | 0);
    smokePuff(x + v.x * 0.3, y + v.y * 0.2, z + v.z * 0.3, (g << 16) | (g << 8) | g, 0.8 + Math.random() * power * 0.4, 1.6 + Math.random() * 1.4, 3.2, v);
  }
  for (let i = 0; i < 6; i++) smokePuff(x + (Math.random() - 0.5), y + (Math.random() - 0.5), z + (Math.random() - 0.5), 0xff9a40, 1 + Math.random(), 0.35, 2.2, new THREE.Vector3(0, 1, 0));
  for (let i = 0; i < 34 && particles.length < PART_CAP; i++) {
    const m = cubeP(addMat([0xffd070, 0xffa040, 0xfff0c0][i % 3]));
    m.position.set(x, y, z);
    const a = Math.random() * 6.283, u = Math.random() * 2 - 1, sp = 6 + Math.random() * 10, r = Math.sqrt(1 - u * u);
    addPart(m, { kind: 'spark', v: new THREE.Vector3(Math.cos(a) * r * sp, Math.abs(u) * sp * 0.8 + 2, Math.sin(a) * r * sp), life: 0.4 + Math.random() * 0.6, sz: 0.5 + Math.random() * 0.6 });
  }
  // ring sits on the ground under the blast if there is ground close by
  let gy = y - 0.4;
  for (let k = 0; k < power + 2; k++) if (isSolid(getBlock(Math.floor(x), Math.floor(y) - k, Math.floor(z)))) { gy = Math.floor(y) - k + 1.05; break; }
  shockRing(x, gy, z, 0xffe6c0, power * 2.6, 0.45, 0.9);
  shockRing(x, gy + 0.05, z, 0xaaaaaa, power * 1.8, 0.7, 0.35);
}
// water splash: droplets + expanding ripple ring on the surface. strength ~0.3..2
function spawnSplash(x, y, z, strength = 1) {
  const n = Math.round(6 + strength * 10);
  for (let i = 0; i < n && particles.length < PART_CAP; i++) {
    const s = spriteP(0xdcefff, 0.9, false); const a = Math.random() * 6.283, r = Math.random() * 0.35 * (0.5 + strength * 0.5);
    s.position.set(x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r); const sz = 0.08 + Math.random() * 0.1; s.scale.setScalar(sz);
    const sp = 1 + Math.random() * 1.5;
    addPart(s, { kind: 'drop', own: true, v: new THREE.Vector3(Math.cos(a) * sp, 2.5 + Math.random() * 2.5 * strength, Math.sin(a) * sp), life: 0.8, sz, y0: y });
  }
  shockRing(x, y + 0.02, z, 0xcfe8ff, 0.6 + strength * 0.7, 0.8, 0.5);
  if (strength > 0.8) smokePuff(x, y + 0.2, z, 0xeaf6ff, 0.5, 0.5, 2.2, new THREE.Vector3(0, 0.8, 0));
}
// torch embers: throttled scan of nearby light sources, then small rising sparks + wisps
let emberScanT = 0, emberTorches = [];
function torchEmbers(dt) {
  if (typeof BL === 'undefined' || !BL.torch || typeof player === 'undefined' || !player || !player.pos) return;
  if ((emberScanT -= dt) <= 0) {
    emberScanT = 0.5; emberTorches = [];
    const pp = player.pos, c = chunks.get(ck(Math.floor(pp.x) >> 4, Math.floor(pp.z) >> 4));
    if (c) for (const l of nearbyLights(c.cx, c.cz)) {
      const bx = Math.floor(l[0]), by = Math.floor(l[1]), bz = Math.floor(l[2]);
      if (Math.abs(bx + 0.5 - pp.x) > 12 || Math.abs(by - pp.y) > 12 || Math.abs(bz + 0.5 - pp.z) > 12) continue;
      if (getBlock(bx, by, bz) === BL.torch) emberTorches.push([bx + 0.5, by + 0.68, bz + 0.5]);
      if (emberTorches.length > 24) break;
    }
  }
  for (const t of emberTorches) {
    if (particles.length > PART_CAP - 100) break;
    if (Math.random() < dt * 2.2) {
      const s = spriteP(Math.random() < 0.5 ? 0xffb040 : 0xffe080, 1, true); s.position.set(t[0] + (Math.random() - 0.5) * 0.08, t[1], t[2] + (Math.random() - 0.5) * 0.08);
      const sz = 0.05 + Math.random() * 0.05; s.scale.setScalar(sz);
      addPart(s, { kind: 'ember', own: true, v: new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.2), life: 0.6 + Math.random() * 0.8, sz, ph: Math.random() * 6 });
    }
    if (Math.random() < dt * 0.6) smokePuff(t[0], t[1] + 0.15, t[2], 0x555555, 0.12, 1.4, 3, new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.45, (Math.random() - 0.5) * 0.1));
  }
}
function killPart(i) {
  const p = particles[i];
  if (p.isPS) { p.userData = null; psPool.push(p); }
  else if (p.isPC) { p.userData = null; p.material = null; pcPool.push(p); }
  else { scene.remove(p); if (p.userData.own) p.material.dispose(); }
  // swap-remove: callers walk the list backwards, so the element moved into slot i was already processed
  const last = particles.pop(); if (i < particles.length) particles[i] = last;
}
// world reset: remove every particle through the same path as expiry so per-particle materials are disposed
function clearParticles() { for (let i = particles.length - 1; i >= 0; i--) killPart(i); flushParticles(); }
function partCollide(p, u, dt, bounce) {
  const P = p.position, nx = P.x + u.v.x * dt, ny = P.y + u.v.y * dt, nz = P.z + u.v.z * dt;
  if (isSolid(getBlock(Math.floor(nx), Math.floor(P.y), Math.floor(P.z)))) u.v.x *= -bounce; else P.x = nx;
  if (isSolid(getBlock(Math.floor(P.x), Math.floor(P.y), Math.floor(nz)))) u.v.z *= -bounce; else P.z = nz;
  if (isSolid(getBlock(Math.floor(P.x), Math.floor(ny), Math.floor(P.z)))) {
    if (u.v.y < 0) { u.ground = true; u.v.x *= 0.6; u.v.z *= 0.6; u.spin = (u.spin || 0) * 0.5; }
    u.v.y = Math.abs(u.v.y) > 1.5 ? -u.v.y * bounce : 0;
  } else { P.y = ny; u.ground = false; }
}
function updateParticles(dt) {
  torchEmbers(dt);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i], u = p.userData;
    u.life -= dt;
    if (u.life <= 0) { killPart(i); continue; }
    const k = 1 - u.life / u.max; // 0 -> 1 over lifetime
    switch (u.kind) {
      case 'debris':
        u.v.y -= 22 * dt; partCollide(p, u, dt, 0.35);
        if (!u.ground) { p.rotation.x += u.spin * dt; p.rotation.y += u.spin * 0.7 * dt; }
        p.scale.setScalar(u.sz * Math.min(1, u.life * 4));
        break;
      case 'spark':
        u.v.y -= 14 * dt; u.v.multiplyScalar(1 - dt * 1.5); partCollide(p, u, dt, 0.4);
        p.scale.setScalar(Math.max(0.01, u.sz * (1 - k)));
        break;
      case 'smoke':
        u.v.multiplyScalar(1 - dt * 1.6); u.v.y += dt * 0.35;
        p.position.addScaledVector(u.v, dt);
        p.scale.setScalar(u.size * (1 + (u.grow - 1) * (1 - Math.pow(1 - k, 2))));
        p.material.opacity = u.op * Math.min(1, k * 8) * (1 - k) * (1 - k);
        p.material.rotation += dt * 0.3;
        break;
      case 'flash':
        p.scale.setScalar(u.size * (1 + k)); p.material.opacity = 1 - k;
        break;
      case 'ring':
        p.scale.setScalar(u.r * (1 - Math.pow(1 - k, 3)) + 0.1); p.material.opacity = u.op * (1 - k);
        break;
      case 'drop':
        u.v.y -= 18 * dt; p.position.addScaledVector(u.v, dt);
        if (u.v.y < 0 && p.position.y < u.y0) u.life = 0;
        break;
      case 'ember':
        u.v.y += dt * 0.2; p.position.addScaledVector(u.v, dt);
        p.position.x += Math.sin(u.ph + u.life * 9) * dt * 0.12;
        p.material.opacity = (1 - k) * (0.6 + 0.4 * Math.sin(u.ph + u.life * 30));
        p.scale.setScalar(u.sz * (1 - k * 0.6));
        break;
      default: // 'cube' coloured bits (crits, food, burning)
        u.v.y -= 20 * dt; partCollide(p, u, dt, 0.3);
        if (!u.ground) p.rotation.y += (u.spin || 0) * dt;
        p.scale.setScalar(Math.max(0.01, Math.min(1, u.life * 1.6)));
    }
  }
  flushParticles();
}
function flushParticles() {
  for (const p of particles) { if (p.isPS) SPRITE_BATCH.add(p); else if (p.isPC) CUBE_BATCH.add(p); }
  SPRITE_BATCH.flush(); CUBE_BATCH.flush();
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
  killBlob(avatar.blob); avatar.blob = null;
  scene.remove(avatar.g);
  avatar.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const mt of [].concat(o.material)) { if (o.isSprite && mt.map) mt.map.dispose(); mt.dispose(); } });
  avatar = null;
}
function buildAvatar() {
  disposeAvatar(); // rebuilding (e.g. name change) must not leak the old group, blob, materials or name-tag texture
  const h = humanoid({ head: 'player_hair', face: 'player_face', hair: 'player_top', body: 'player_shirt', legs: 'player_pants', arms: 'player_skin' });
  avatar = h; markShadowCaster(h.g); scene.add(h.g); h.g.visible = false;
  // name tag
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48; const g = cv.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, 256, 48); g.fillStyle = '#fff'; g.font = '28px monospace'; g.textAlign = 'center'; g.fillText(playerName, 128, 34);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
  tag.scale.set(1.3, 0.25, 1); tag.position.y = 2.25; h.g.add(tag);
}
function updateAvatar(dt, visible) {
  if (!avatar) return;
  if (!avatar.blob) { avatar.blob = makeBlob(0.42); avatar.t = 0; avatar.squash = 0; avatar.lastVy = 0; avatar.hurtS = 0; }
  // First person with shaders: keep the (hidden) body posed so it still casts your shadow.
  // (also when a mirror is in view: you must show up in it, in any render mode)
  avatar.shadowOnly = !visible && typeof S !== 'undefined' && ((S.renderer === 'shaders' && S.shadowRes > 0) || (S.mirrors !== false && S.renderer !== 'path' && typeof MIRROR !== 'undefined' && MIRROR.wantAvatar));
  avatar.g.visible = visible; if (!visible) { avatar.blob.visible = false; if (!avatar.shadowOnly) return; }
  const p = player.pos, L = avatar.L;
  avatar.t += dt;
  // landing squash (from the previous frame's downward speed), idle breathing
  if (player.onGround && avatar.lastVy < -7) avatar.squash = Math.min(0.18, -avatar.lastVy * 0.012);
  avatar.lastVy = player.vel.y; avatar.squash *= Math.max(0, 1 - dt * 7);
  const hsA = Math.hypot(player.vel.x, player.vel.z), br = Math.sin(avatar.t * 2.2) * 0.01 * (hsA < 0.3 ? 1 : 0.3);
  avatar.g.scale.set(1 + avatar.squash * 0.5, 1 - avatar.squash + br, 1 + avatar.squash * 0.5);
  if (hsA < 0.3) { L.armL.rotation.z = -0.04 - Math.sin(avatar.t * 2.2) * 0.03; L.armR.rotation.z = 0.04 + Math.sin(avatar.t * 2.2) * 0.03; } else L.armL.rotation.z = L.armR.rotation.z = 0;
  placeBlob(avatar.blob, p.x, p.y, p.z, true);
  if (avatar.shadowOnly) avatar.blob.visible = false; // first person: the real shadow is enough
  avatar.g.position.set(p.x, p.y + (player.sneak ? -0.15 : 0), p.z);
  avatar.g.rotation.y = player.yaw + Math.PI;
  L.head.rotation.x = -player.pitch * 0.8;
  const hs = Math.hypot(player.vel.x, player.vel.z);
  player.animWalk = (player.animWalk || 0) + hs * dt * 2.2;
  const sw = Math.sin(player.animWalk) * Math.min(1, hs / 4) * 0.9;
  L.legL.rotation.x = sw; L.legR.rotation.x = -sw; L.armR.rotation.x = sw;
  // held item (the model faces +z, so its anatomical right arm is L.armL at -x) in the right hand (extruded sprite / mini block), lit with the avatar
  const hst = held(), hid = hst ? hst.id : 0;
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
  const swp = typeof handSwingP !== 'undefined' && handSwingP < 1 ? Math.sin(handSwingP * Math.PI) : 0;
  L.armL.rotation.x = -sw * (hid ? 0.6 : 1) - (hid ? 0.3 : 0) - swp * 1.4;
  avatar.hurtS += ((player.hurtFlash > 0 ? 1 : 0) - avatar.hurtS) * Math.min(1, dt * 12);
  const [ls, lb] = entLight(p.x, p.y + 1, p.z);
  setEntLight(avatar.g, ls, lb, avatar.hurtS);
}
