'use strict';
// ================= CHUNK MESHING CORE (shared by the page and js/meshworker.js) =================
// Pure data in, typed arrays out: no THREE, no DOM, no chunk map. The page gathers a padded block volume + heightmap
// around a chunk (mesher.js buildMesh), meshCore() turns it into vertex/index arrays, and the page wraps those in
// BufferGeometry. Options > Graphics > Optimizations "Off-thread meshing" runs meshCore inside a Web Worker instead.

// corners: [x,y,z,u,v]
const FACES = [
  { d: [-1, 0, 0], s: 0.8, c: [[0,1,0,0,1],[0,0,0,0,0],[0,1,1,1,1],[0,0,1,1,0]] },
  { d: [1, 0, 0], s: 0.8, c: [[1,1,1,0,1],[1,0,1,0,0],[1,1,0,1,1],[1,0,0,1,0]] },
  { d: [0, -1, 0], s: 0.5, c: [[1,0,1,1,0],[0,0,1,0,0],[1,0,0,1,1],[0,0,0,0,1]] },
  { d: [0, 1, 0], s: 1.0, c: [[0,1,1,1,1],[1,1,1,0,1],[0,1,0,1,0],[1,1,0,0,0]] },
  { d: [0, 0, -1], s: 0.65, c: [[1,0,0,0,0],[0,0,0,1,0],[1,1,0,0,1],[0,1,0,1,1]] },
  { d: [0, 0, 1], s: 0.65, c: [[0,0,1,0,0],[1,0,1,1,0],[0,1,1,0,1],[1,1,1,1,1]] },
];
for (const f of FACES) { const ax = [0, 1, 2].filter(i => f.d[i] === 0); f.a = ax[0]; f.b = ax[1]; }
const AOL = [0.45, 0.64, 0.82, 1];
// campfire model (block units): two logs along x on the bottom, two along z across them, an ember bed between.
// [x0,y0,z0,x1,y1,z1, log axis (0 x, 2 z) or -1 for the bed]
const CF_BOXES = [[0, 0, 1 / 16, 1, 4 / 16, 5 / 16, 0], [0, 0, 11 / 16, 1, 4 / 16, 15 / 16, 0],
  [1 / 16, 3 / 16, 0, 5 / 16, 7 / 16, 1, 2], [11 / 16, 3 / 16, 0, 15 / 16, 7 / 16, 1, 2], [4 / 16, 0, 4 / 16, 12 / 16, 1 / 16, 12 / 16, -1]];
const CF_T = { bark: TILE.campfire_bark, end: TILE.campfire_end, endLit: TILE.campfire_end_lit, ember: TILE.campfire_ember, ash: TILE.campfire_ash };
const TORCH_MIN = [7 / 16, 0, 7 / 16], TORCH_MAX = [9 / 16, 10 / 16, 9 / 16];
const FRONT_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];   // 0 -x, 1 +x, 2 -z, 3 +z
function faceTile(b, f) {
  if (f.d[1] > 0) return b.t[0];
  if (f.d[1] < 0) return b.t[2];
  if (b.front !== undefined && b.frontDir !== undefined) {
    const dir = FRONT_DIRS[b.frontDir];
    return f.d[0] === dir[0] && f.d[2] === dir[1] ? b.front : b.t[1];
  }
  if (b.front !== undefined && f.d[2] !== 0) return b.front;
  return b.t[1];
}
// block light level 0..1 at a vertex: Minecraft-like linear falloff (one level per block, so a torch reaches ~14 blocks),
// brightest light wins plus a share of the others (two torches light a room more than one). Shader mode turns the level
// into brightness with a smooth curve + bounce fill (mesher.js chunkFS), fast mode uses it directly.
function blockLight(px, py, pz, L) {
  let m = 0, s = 0;
  for (let i = 0; i < L.length; i++) {
    const l = L[i], dx = px - l[0], dy = py - l[1], dz = pz - l[2], d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= l[3] * l[3]) continue;
    const v = (l[3] - Math.sqrt(d2)) / 15; s += v; if (v > m) m = v;
  }
  return Math.min(1, m + 0.3 * (s - m));
}
const MAT_OF = B.map(b => !b ? 0 : b.key === 'mirror' ? 8 : b.key === 'lava' ? 6 : b.leaves ? 1 : b.shape === 'cross' ? 2 :
  /_ore$|stone_bricks/.test(b.key) ? 4 : /^(ice|glass|obsidian|amethyst_block|packed_ice|calcite)$/.test(b.key) ? 5 : 0);
// Per-light style: [r, g, b, flicker 0..1, slow]. Colours are the light a block casts (not the texture colour) and the
// flicker amount is only non-zero for fire-like sources. Used by the chunk shader's point lights and by the emissive
// flag carried in aLight.z (2 + flicker) so glowstone stays steady while a torch breathes.
const LIGHT_STYLE = B.map(b => {
  if (!b || !b.light) return [1.0, 0.8, 0.6, 0, 0];
  if (b.glow) return [b.glow[0], b.glow[1], b.glow[2], 0, 0];   // coloured lamps cast their own colour
  switch (b.key) {
    case 'torch': case 'fire': case 'campfire': case 'jack_o_lantern': return [1.0, 0.52, 0.18, 0.55, 0];
    case 'furnace_lit': return [1.0, 0.55, 0.22, 0.34, 0];
    case 'lava': case 'magma_block': return [1.0, 0.32, 0.06, 0.30, 1];
    case 'lantern': case 'lantern_hanging': return [1.0, 0.70, 0.38, 0, 0];
    case 'glowstone': return [1.0, 0.85, 0.55, 0, 0];
    case 'sea_lantern': return [0.60, 0.95, 1.0, 0, 0];
    case 'shroomlight': return [1.0, 0.62, 0.28, 0, 0];
    case 'redstone_lamp': return [1.0, 0.50, 0.32, 0, 0];
    case 'glow_berries': return [0.50, 1.0, 0.55, 0, 0];
    case 'glow_mushroom': return [0.42, 1.0, 0.66, 0, 0];
    case 'amethyst_cluster': return [0.70, 0.45, 1.0, 0, 0];
    case 'end_rod': return [1.0, 0.96, 0.85, 0, 0];
    case 'crying_obsidian': return [0.50, 0.28, 1.0, 0, 0];
    case 'nether_portal': case 'nether_portal_z': return [0.60, 0.28, 1.0, 0, 0];
    case 'end_portal': return [0.80, 1.0, 0.90, 0, 0];
    case 'end_portal_frame': return [0.80, 0.90, 0.60, 0, 0];
    case 'chorus_flower': return [0.75, 0.50, 1.0, 0, 0];
    default: return [1.0, 0.80, 0.60, 0, 0];
  }
});
const FLICK_OF = Float32Array.from(LIGHT_STYLE.map(s => s[3]));
// aVar.z: 1 = biome-tinted (grass tops, leaves, cross plants), 2 = parallax relief material. Classified by flags so new blocks just work.
const TINT_OF = B.map(b => !b ? 0 : (b.leaves || b.shape === 'cross') && !b.notint ? 1 : 0);
const RELIEF_OF = B.map(b => !b || b.shape !== 'cube' || b.liquid || b.leaves || b.light > 0 ? 0 :
  /^(ice|glass|obsidian|amethyst_block|packed_ice|calcite)$/.test(b.key) ? 0 : /stone|cobble|brick|plank|log|_ore$|gravel|wood|bookshelf|furnace|crafting/.test(b.key) ? 1 : 0);
const GRASS_TOP = B.map(b => !!b && /grass/.test(b.key) && b.shape === 'cube');
const wCH = new Float32Array(4);
const OCC_OF = new Uint8Array(B.length), SOLID_OF = new Uint8Array(B.length);
B.forEach((b, i) => { if (b) { OCC_OF[i] = b.occ ? 1 : 0; SOLID_OF[i] = b.solid ? 1 : 0; } });
const NSEC = CH >> 4;
// face -> which world axis/direction the tile's u and v run along (mirror frame edge mask, greedy texture repeat)
const FACE_UV = FACES.map(f => {
  const pick = k => { for (const ax of [f.a, f.b]) { if (f.c.every(cc => cc[ax] === cc[k])) return [ax, 1]; if (f.c.every(cc => cc[ax] === 1 - cc[k])) return [ax, -1]; } return [f.a, 1]; };
  return [...pick(3), ...pick(4)];
});
// growable vertex/index buffers per layer (0 opaque, 1 water). r: greedy texture-repeat coords (-1 = ordinary face)
const meshBuf = [0, 1].map(() => ({ p: new Float32Array(3 << 15), u: new Float32Array(2 << 15), l: new Float32Array(3 << 15), m: new Float32Array(1 << 15), v: new Float32Array(3 << 15), r: new Float32Array(2 << 15), i: new Uint32Array(3 << 15), nv: 0, ni: 0 }));
// reusable scratch (meshCore is not re-entrant; the worker has its own copy): avoids per-mesh light-bucket array churn
const MC_CELL_L = [], MC_VL = new Float32Array(12), MC_WCV = new Float32Array(16);
let MC_REP = false;   // greedy repeat coords in use: only then does every vertex need the default r = -1
function mbGrow(a, n) { const b = new a.constructor(Math.max(a.length * 2, n)); b.set(a); return b; }
function mbReserve(mb, nv, ni) {
  if (mb.nv + nv > mb.m.length) { const n = (mb.nv + nv) * 2; mb.p = mbGrow(mb.p, n * 3); mb.u = mbGrow(mb.u, n * 2); mb.l = mbGrow(mb.l, n * 3); mb.m = mbGrow(mb.m, n); mb.v = mbGrow(mb.v, n * 3); mb.r = mbGrow(mb.r, n * 2); }
  if (mb.ni + ni > mb.i.length) mb.i = mbGrow(mb.i, (mb.ni + ni) * 2);
}
function mbVert(mb, x, y, z, u, v, l0, l1, l2, m, v0, v1, v2) {
  const n = mb.nv++, n3 = n * 3, n2 = n * 2;
  mb.p[n3] = x; mb.p[n3 + 1] = y; mb.p[n3 + 2] = z;
  mb.u[n2] = u; mb.u[n2 + 1] = v;
  if (MC_REP) { mb.r[n2] = -1; mb.r[n2 + 1] = -1; }   // greedy meshes override this with repeat coords in gqFlush
  mb.l[n3] = l0; mb.l[n3 + 1] = l1; mb.l[n3 + 2] = l2;
  mb.m[n] = m;
  mb.v[n3] = v0; mb.v[n3 + 1] = v1; mb.v[n3 + 2] = v2;
}
function mbQuadIdx(mb, base, flip) {
  const i = mb.i, k = mb.ni; mb.ni += 6;
  if (flip) { i[k] = base; i[k + 1] = base + 1; i[k + 2] = base + 3; i[k + 3] = base; i[k + 4] = base + 3; i[k + 5] = base + 2; }
  else { i[k] = base; i[k + 1] = base + 1; i[k + 2] = base + 2; i[k + 3] = base + 2; i[k + 4] = base + 1; i[k + 5] = base + 3; }
}
// exact-size copies of a layer's buffers (transferable from the worker)
function mbExport(mb, rep) {
  const nv = mb.nv;
  return { nv, ni: mb.ni, p: mb.p.slice(0, nv * 3), u: mb.u.slice(0, nv * 2), l: mb.l.slice(0, nv * 3), m: mb.m.slice(0, nv), v: mb.v.slice(0, nv * 3),
    r: rep ? mb.r.slice(0, nv * 2) : null, i: nv > 65535 ? mb.i.slice(0, mb.ni) : new Uint16Array(mb.i.subarray(0, mb.ni)) };
}

// ---- greedy merging scratch: per 16-high section, per face direction, a 16x16x16 grid of candidate faces ----
const GQ_IDX = new Int32Array(6 * 4096), GQ_USED = new Uint8Array(6 * 4096);
let GQ = { tl: new Int32Array(8192), mat: new Uint8Array(8192), f: new Float32Array(8192 * 7), n: 0 };   // f: l0 l1 l2 cv0 cv1 cv2 fv0
function gqAdd(tl, mat, l0, l1, l2, cv0, cv1, cv2, fv0) {
  if (GQ.n >= GQ.tl.length) { const n = GQ.tl.length * 2; GQ = { tl: mbGrow(GQ.tl, n), mat: mbGrow(GQ.mat, n), f: mbGrow(GQ.f, n * 7), n: GQ.n }; }
  const k = GQ.n++, o = k * 7; GQ.tl[k] = tl; GQ.mat[k] = mat;
  const F = GQ.f; F[o] = l0; F[o + 1] = l1; F[o + 2] = l2; F[o + 3] = cv0; F[o + 4] = cv1; F[o + 5] = cv2; F[o + 6] = fv0;
  return k;
}
// a = existing run, b = candidate: identical tile, material and lighting; biome variation within tolerance
function gqSame(a, b, tol) {
  if (GQ.tl[a] !== GQ.tl[b] || GQ.mat[a] !== GQ.mat[b]) return false;
  const F = GQ.f, oa = a * 7, ob = b * 7;
  return F[oa] === F[ob] && F[oa + 1] === F[ob + 1] && F[oa + 2] === F[ob + 2] && F[oa + 5] === F[ob + 5] && F[oa + 6] === F[ob + 6]
    && Math.abs(F[oa + 3] - F[ob + 3]) <= tol && Math.abs(F[oa + 4] - F[ob + 4]) <= tol;
}
// grid coords for a face: (slice, a, b) per direction; inverse in gqEmit
function gqSlot(fi, x, ly, z) {
  const s = fi < 2 ? x : fi < 4 ? ly : z, a = fi < 2 ? z : x, b = fi < 2 ? ly : fi < 4 ? z : ly;
  return fi * 4096 + (s * 16 + b) * 16 + a;
}
function gqFlush(mb, sec, bx, bz, tol) {
  const y0 = sec * 16, pos = [0, 0, 0], len = [1, 1, 1];
  for (let fi = 0; fi < 6; fi++) {
    const f = FACES[fi], [ua, , va] = FACE_UV[fi];
    const axA = fi < 2 ? 2 : 0, axB = fi < 2 ? 1 : fi < 4 ? 2 : 1;
    for (let s = 0; s < 16; s++) for (let b = 0; b < 16; b++) for (let a = 0; a < 16; a++) {
      const base0 = fi * 4096 + (s * 16 + b) * 16, k = GQ_IDX[base0 + a];
      if (k < 0 || GQ_USED[base0 + a]) continue;
      let w = 1;
      while (a + w < 16) { const j = base0 + a + w, kk = GQ_IDX[j]; if (kk < 0 || GQ_USED[j] || !gqSame(k, kk, tol)) break; w++; }
      let h = 1;
      grow: while (b + h < 16) {
        const rb = fi * 4096 + (s * 16 + b + h) * 16;
        for (let i = 0; i < w; i++) { const j = rb + a + i, kk = GQ_IDX[j]; if (kk < 0 || GQ_USED[j] || !gqSame(k, kk, tol)) break grow; }
        h++;
      }
      for (let jh = 0; jh < h; jh++) GQ_USED.fill(1, fi * 4096 + (s * 16 + b + jh) * 16 + a, fi * 4096 + (s * 16 + b + jh) * 16 + a + w);
      // origin block (local) and extents along the two in-plane axes
      const lx = fi < 2 ? s : a, lyy = fi < 2 ? b : fi < 4 ? s : b, lz = fi < 2 ? a : fi < 4 ? b : s;
      pos[0] = bx + lx; pos[1] = y0 + lyy; pos[2] = bz + lz;
      len[0] = len[1] = len[2] = 1; len[axA] = w; len[axB] = h;
      const tl = GQ.tl[k], F = GQ.f, o = k * 7, [tu, tv] = tileUVc(tl);
      mbReserve(mb, 4, 6);
      const vb = mb.nv;
      for (let c = 0; c < 4; c++) {
        const cc = f.c[c];
        mbVert(mb, pos[0] + cc[0] * len[0], pos[1] + cc[1] * len[1], pos[2] + cc[2] * len[2], tu + (cc[3] * 0.996 + 0.002) / ATLAS_N, tv + (cc[4] * 0.996 + 0.002) / ATLAS_N,
          F[o], F[o + 1], F[o + 2], GQ.mat[k], F[o + 6], F[o + 4], F[o + 5]);
        mb.r[(vb + c) * 2] = cc[3] * len[ua]; mb.r[(vb + c) * 2 + 1] = cc[4] * len[va];
      }
      mbQuadIdx(mb, vb, false);
    }
  }
  GQ_IDX.fill(-1); GQ_USED.fill(0); GQ.n = 0;
}

// inp: { vol (Uint16, 18x18 padded, y from -2), hm (Int16 22x22 padded heightmap), maxY, bx, bz, warm, vari, swamp, lights, ao, fancy, greedy, lod, mirId }
// memoised tile -> atlas uv (avoids a fresh [u, v] array per emitted face); reset if the atlas grid changes
const TUV = []; let TUV_N = 0;
function tileUVc(t) { return TUV[t] || (TUV[t] = tileUV(t)); }
function meshCore(inp) {
  if (TUV_N !== ATLAS_N) { TUV.length = 0; TUV_N = ATLAS_N; }
  const { vol, hm, maxY, bx, bz, warm, vari, swamp: swampW, lights, mirId } = inp;
  const lod = !!inp.lod, greedy = !!inp.greedy || lod, gTol = lod ? 0.3 : 0.02;
  MC_REP = greedy;
  const VW = 18, HW = 22;
  const V = (x, y, z) => ((y + 2) * VW + z + 1) * VW + x + 1;
  const sky1 = (x, y, z) => y >= CH || y > hm[(z + 3) * HW + x + 3];
  const softSkyL = (x, y, z) => {
    if (sky1(x, y, z)) return 1;
    if (sky1(x + 1, y, z) || sky1(x - 1, y, z) || sky1(x, y, z + 1) || sky1(x, y, z - 1)) return 0.6;
    if (sky1(x + 2, y + 1, z) || sky1(x - 2, y + 1, z) || sky1(x, y + 1, z + 2) || sky1(x, y + 1, z - 2)) return 0.3;
    return 0;
  };
  const mb0 = meshBuf[0], mb1 = meshBuf[1]; mb0.nv = mb0.ni = mb1.nv = mb1.ni = 0;
  const useAO = inp.ao && !lod, fancy = inp.fancy, ao = [3, 3, 3, 3], q = [0, 0, 0], vl = MC_VL;
  // water colour per vertex (data.js WATER_PAL): average of the water cells sharing the corner, so colour boundaries blend
  // across a block like the sloped surface heights. aVar = 2 + rgb (x > 1.5 flags water, clean water included: no biome tint);
  // murk rides in aLight.x as faceShade + 4 * murk (water has no AO; the shader recovers faceShade from the normal).
  const wcv = MC_WCV;
  const wCorner = (k, cx, cy, cz) => {
    let r = 0, g = 0, bb = 0, m = 0, n = 0;
    for (let j = 0; j < 8; j++) {
      const c = WATER_COL[vol[V(cx - 1 + (j & 1), cy - 1 + (j >> 2), cz - 1 + (j >> 1 & 1))]]; if (c < 0) continue;
      const P = WATER_PAL[c], qq = P[2]; r += qq[0]; g += qq[1]; bb += qq[2]; m += P[3]; n++;
    }
    n = n || 1; const o = k * 4; wcv[o] = 2 + r / n; wcv[o + 1] = 2 + g / n; wcv[o + 2] = 2 + bb / n; wcv[o + 3] = m / n;
  };
  // bucket lights into 4x4x4-block cells: a light joins a cell only if its radius reaches the cell's sample box
  const GY = (maxY >> 2) + 1, nCells = 16 * GY, cellL = MC_CELL_L;
  for (let i = 0; i < nCells; i++) { const a = cellL[i] || (cellL[i] = []); a.length = 0; }
  for (const l of lights) {
    const r = l[3];
    for (let gy = Math.max(0, Math.floor((l[1] - r - 1.5) / 4)); gy <= Math.min(GY - 1, Math.floor((l[1] + r + 0.5) / 4)); gy++)
      for (let gz = 0; gz < 4; gz++) for (let gx = 0; gx < 4; gx++) {
        const x0 = bx + gx * 4 - 0.5, y0 = gy * 4 - 0.5, z0 = bz + gz * 4 - 0.5;
        const ex = Math.max(x0 - l[0], 0, l[0] - x0 - 5), ey = Math.max(y0 - l[1], 0, l[1] - y0 - 5), ez = Math.max(z0 - l[2], 0, l[2] - z0 - 5);
        if (ex * ex + ey * ey + ez * ez < r * r) cellL[(gy * 4 + gz) * 4 + gx].push(l);
      }
  }
  if (greedy) { GQ_IDX.fill(-1); GQ_USED.fill(0); GQ.n = 0; }
  let gAny = false, gPending = false;
  const secA = new Uint32Array(NSEC + 1), secW = new Uint32Array(NSEC + 1), mirrors = [];
  for (let y = 0; y <= maxY; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    if (!(x | z) && !(y & 15)) {
      if (gPending) { gqFlush(mb0, (y >> 4) - 1, bx, bz, gTol); gPending = false; }
      secA[y >> 4] = mb0.ni; secW[y >> 4] = mb1.ni;
    }
    const id = vol[V(x, y, z)]; if (!id) continue;
    const b = B[id], wx = bx + x, wz = bz + z;
    let cv0 = vari[z * CS + x], cv1 = warm[z * CS + x], cv2 = TINT_OF[id] || RELIEF_OF[id] * 2;
    const sw = swampW[z * CS + x], swDark = 1 - 0.32 * sw;
    if (sw > 0) { cv0 += (1.0 - cv0) * sw; cv1 += (1.35 - cv1) * sw; if (b.liquid === 1) cv2 = 1; }
    const lts = cellL[((y >> 2) * 4 + (z >> 2)) * 4 + (x >> 2)], nL = lts.length;
    if (b.campfire) {                                                         // campfire: four real log boxes + ember / ash bed
      const sky = softSkyL(x, y, z), bl = blockLight(wx + 0.5, y + 0.5, wz + 0.5, lts), lit = b.campfire === 1;
      mbReserve(mb0, CF_BOXES.length * 24, CF_BOXES.length * 36);
      for (const bb of CF_BOXES) {
        const isBed = bb[6] < 0;
        for (let fi = 0; fi < 6; fi++) {
          const f = FACES[fi], axn = fi >> 1, fu = FACE_UV[fi];
          if (isBed && fi !== 3) continue;
          const tl = isBed ? (lit ? CF_T.ember : CF_T.ash) : axn === bb[6] ? (lit ? CF_T.endLit : CF_T.end) : (lit && fi === 2 ? CF_T.ember : CF_T.bark);
          const [tu, tv] = tileUVc(tl), glow = isBed ? lit : (lit && fi === 2), base = mb0.nv;
          for (let k = 0; k < 4; k++) {
            const cc = f.c[k], P = [0, 0, 0];
            for (let a = 0; a < 3; a++) P[a] = cc[a] ? bb[a + 3] : bb[a];
            const uu = fu[1] > 0 ? P[fu[0]] : 1 - P[fu[0]], vv = fu[3] > 0 ? P[fu[2]] : 1 - P[fu[2]];
            mbVert(mb0, wx + P[0], y + P[1], wz + P[2], tu + (uu * 0.996 + 0.002) / ATLAS_N, tv + (vv * 0.996 + 0.002) / ATLAS_N,
              glow ? 1 : f.s, glow ? 1 : sky, glow ? 2 + FLICK_OF[id] : Math.max(bl, lit ? 0.85 : 0), 0, cv0, cv1, 0);
          }
          mbQuadIdx(mb0, base, false);
        }
      }
      if (!lit || lod) continue;
    }
    if (b.shape === 'cross') {
      if (lod) continue;                                                     // far LOD: no grass / flowers
      const sky = softSkyL(x, y, z), bl = blockLight(wx + 0.5, y + 0.5, wz + 0.5, lts);
      const [tu, tv] = tileUVc(b.t[1]);
      mbReserve(mb0, 16, 24);
      for (let s = 0; s < 2; s++) {
        const a01 = s, a11 = 1 - s;
        const x0 = wx + 0 + 0.15 * 1, z0 = wz + a01 + 0.15 * (a01 ? -1 : 1), x1 = wx + 1 + 0.15 * -1, z1 = wz + a11 + 0.15 * (a11 ? -1 : 1);
        for (let side = 0; side < 2; side++) {
          const base = mb0.nv;
          for (let k = 0; k < 4; k++) {
            const which = (k & 1) ^ side, top = k >> 1;
            mbVert(mb0, which ? x1 : x0, y + (b.campfire ? 0.06 + top * 0.9 : top), which ? z1 : z0, tu + (which * 0.996 + 0.002) / ATLAS_N, tv + (top * 0.996 + 0.002) / ATLAS_N, b.flame ? 1 : 0.9 * swDark, b.flame ? 1 : sky, b.flame ? 2 : bl, b.flame ? 9 : top ? 3 : 2, cv0, cv1, cv2);
          }
          mbQuadIdx(mb0, base, false);
        }
      }
      continue;
    }
    if (b.shape === 'torch') {
      if (lod) continue;
      const [tu, tv] = tileUVc(b.t[0]);
      mbReserve(mb0, 24, 36);
      for (const f of FACES) {
        const base = mb0.nv;
        for (const cc of f.c) {
          const px = TORCH_MIN[0] + cc[0] * (TORCH_MAX[0] - TORCH_MIN[0]), py = TORCH_MIN[1] + cc[1] * (TORCH_MAX[1] - TORCH_MIN[1]), pz = TORCH_MIN[2] + cc[2] * (TORCH_MAX[2] - TORCH_MIN[2]);
          let u, v;
          if (f.d[1] !== 0) { u = 7 / 16 + cc[3] * 2 / 16; v = (f.d[1] > 0 ? 8 / 16 : 0) + cc[4] * 2 / 16; }
          else { u = 7 / 16 + cc[3] * 2 / 16; v = cc[4] * 10 / 16; }
          mbVert(mb0, wx + px, y + py, wz + pz, tu + u / ATLAS_N, tv + v / ATLAS_N, 1, 1, 2, 0, 0, 0, 0);
        }
        mbQuadIdx(mb0, base, false);
      }
      continue;
    }
    if (b.portal) {
      const [tu, tv] = tileUVc(b.t[0]), bb = b.boxes[0], ax = b.portal === 1 ? 2 : 0;
      mbReserve(mb1, 8, 12);
      for (let side = 0; side < 2; side++) {
        const fi = ax * 2 + side, f = FACES[fi], off = side ? bb[ax + 3] : bb[ax], base = mb1.nv;
        for (let k = 0; k < 4; k++) {
          const cc = f.c[k], p = [cc[0], cc[1], cc[2]]; p[ax] = off;
          mbVert(mb1, wx + p[0], y + p[1], wz + p[2], tu + (cc[3] * 0.996 + 0.002) / ATLAS_N, tv + (cc[4] * 0.996 + 0.002) / ATLAS_N, 1, 1, 2, 7, 0, 0, 0);
        }
        mbQuadIdx(mb1, base, false);
      }
      continue;
    }
    if (b.shape === 'box') {
      const boxes = shapeBoxes(id, (dx, dy, dz) => vol[V(x + dx, y + dy, z + dz)], false);
      const glow = b.light > 0, mat = MAT_OF[id], edgeT = b.edge !== undefined ? TILE[b.edge] : -1;
      mbReserve(mb0, boxes.length * 24, boxes.length * 36);
      for (let bi = 0; bi < boxes.length; bi++) {
        const bb = boxes[bi], vo = bb.length > 6 ? bb[6] : 0;
        for (let fi = 0; fi < 6; fi++) {
          const f = FACES[fi], fd = f.d, axn = fi >> 1, hi = fi & 1;
          const onEdge = hi ? bb[axn + 3] >= 1 : bb[axn] <= 0;
          let cellX = x, cellY = y, cellZ = z;
          if (onEdge) {
            cellX += fd[0]; cellY += fd[1]; cellZ += fd[2];
            const n = vol[V(cellX, cellY, cellZ)];
            if (n && (OCC_OF[n] || COVER[n * 6 + (fi ^ 1)])) continue;
          } else if (fd[1] > 0) cellY++;
          let tl = faceTile(b, f);
          if (edgeT >= 0) {
            const ext = a => bb[a + 3] - bb[a];
            if (fd[1] !== 0 || ext(axn) > ext(axn === 0 ? 2 : 0)) tl = edgeT;
          }
          if (useAO) {
            const fa = f.a, fb = f.b;
            for (let k = 0; k < 4; k++) {
              const cc = f.c[k], pa = cc[fa] ? bb[fa + 3] : bb[fa], pb = cc[fb] ? bb[fb + 3] : bb[fb];
              const ea = pa >= 1 ? 1 : pa <= 0 ? -1 : 0, eb = pb >= 1 ? 1 : pb <= 0 ? -1 : 0;
              q[0] = cellX; q[1] = cellY; q[2] = cellZ;
              let s1 = 0, s2 = 0, s3 = 0;
              if (ea) { q[fa] += ea; s1 = OCC_OF[vol[V(q[0], q[1], q[2])]]; q[fa] -= ea; }
              if (eb) { q[fb] += eb; s2 = OCC_OF[vol[V(q[0], q[1], q[2])]]; if (ea) { q[fa] += ea; s3 = OCC_OF[vol[V(q[0], q[1], q[2])]]; } }
              ao[k] = (s1 && s2) ? 0 : 3 - (s1 + s2 + s3);
            }
          } else ao[0] = ao[1] = ao[2] = ao[3] = 3;
          const sky = softSkyL(cellX, cellY, cellZ);
          const [tu, tv] = tileUVc(tl);
          const base = mb0.nv;
          for (let k = 0; k < 4; k++) {
            const cc = f.c[k], lx = cc[0] ? bb[3] : bb[0], ly = cc[1] ? bb[4] : bb[1], lz = cc[2] ? bb[5] : bb[2];
            const vx = wx + lx, vy = y + ly, vz = wz + lz;
            let fu, fv;
            switch (fi) {
              case 0: fu = lz; fv = ly - vo; break; case 1: fu = 1 - lz; fv = ly - vo; break;
              case 2: fu = lx; fv = 1 - lz; break; case 3: fu = 1 - lx; fv = lz; break;
              case 4: fu = 1 - lx; fv = ly - vo; break; default: fu = lx; fv = ly - vo;
            }
            let l0 = 1, l1 = 1, l2 = 2 + FLICK_OF[id];
            if (!glow) { l0 = f.s * AOL[ao[k]]; l1 = sky; l2 = nL ? blockLight(vx + fd[0] * 0.5, vy + fd[1] * 0.5, vz + fd[2] * 0.5, lts) : 0; }
            mbVert(mb0, vx, vy, vz, tu + (fu * 0.996 + 0.002) / ATLAS_N, tv + (fv * 0.996 + 0.002) / ATLAS_N, l0, l1, l2, mat, cv0, cv1, 0);
          }
          mbQuadIdx(mb0, base, ao[0] + ao[3] > ao[1] + ao[2]);
        }
      }
      continue;
    }
    const L = b.liquid === 1 ? 1 : 0, mb = L ? mb1 : mb0, occ = b.occ, leavesFancy = b.leaves && fancy, liquid = b.liquid;
    const lowTop = liquid && (L ? WATER_LVL[vol[V(x, y + 1, z)]] < 0 : vol[V(x, y + 1, z)] !== id);
    if (lowTop && L) {
      for (let k = 0; k < 4; k++) {
        const ox = x + (k >> 1) - 1, oz = z + (k & 1) - 1; let s = 0, n = 0, full = false;
        for (let j = 0; j < 4; j++) {
          const cx = ox + (j >> 1), cz = oz + (j & 1), wl = WATER_LVL[vol[V(cx, y, cz)]];
          if (wl < 0) continue;
          if (WATER_LVL[vol[V(cx, y + 1, cz)]] >= 0) { full = true; break; }
          s += wl === 0 || wl === 8 ? 0.875 : 0.875 * (8 - wl) / 8; n++;
        }
        wCH[k] = full ? 1 : n ? s / n : 0.875;
      }
    }
    const glow = b.light > 0, mat = L ? 0 : MAT_OF[id], grassTop = GRASS_TOP[id];
    // greedy candidates: fully opaque plain cubes (no water, leaves, lava, mirrors, partial-height liquids)
    const gOk = greedy && occ && !L && !liquid && !b.leaves && id !== mirId && mat !== 1 && mat !== 6;
    for (let fi = 0; fi < 6; fi++) {
      const f = FACES[fi], fd = f.d;
      const cellX = x + fd[0], cellY = y + fd[1], cellZ = z + fd[2];
      const n = vol[V(cellX, cellY, cellZ)];
      if (n) {
        if (OCC_OF[n] || COVER[n * 6 + (fi ^ 1)]) continue;
        if (n === id && !leavesFancy) continue;
        if (L && WATER_LVL[n] >= 0) continue;
        if (liquid && SOLID_OF[n] && !(lowTop && fd[1] === 1)) continue;
      }
      const tl = faceTile(b, f);
      if (grassTop) cv2 = fd[1] > 0 ? 1 : 0;
      let fv0 = cv0;
      if (id === mirId) {
        const [ua, us, va, vs] = FACE_UV[fi], nb = (ax, s) => { q[0] = x; q[1] = y; q[2] = z; q[ax] += s; return vol[V(q[0], q[1], q[2])] === mirId; };
        fv0 = (nb(ua, -us) ? 0 : 1) | (nb(ua, us) ? 0 : 2) | (nb(va, -vs) ? 0 : 4) | (nb(va, vs) ? 0 : 8);
        const ax = fi >> 1, s = fd[ax], pos = (ax === 0 ? wx : ax === 1 ? y : wz) + (s > 0 ? 1 : 0);
        mirrors.push({ key: fi * 1e6 + pos, fi, d: -s * pos, x0: wx + (ax === 0 ? pos - wx : 0), y0: y + (ax === 1 ? pos - y : 0), z0: wz + (ax === 2 ? pos - wz : 0),
          x1: ax === 0 ? pos : wx + 1, y1: ax === 1 ? pos : y + 1, z1: ax === 2 ? pos : wz + 1 });
      }
      if (useAO && occ) {
        const fa = f.a, fb = f.b;
        for (let k = 0; k < 4; k++) {
          const cc = f.c[k], sa = cc[fa] ? 1 : -1, sb = cc[fb] ? 1 : -1;
          q[0] = cellX; q[1] = cellY; q[2] = cellZ;
          q[fa] += sa; const s1 = OCC_OF[vol[V(q[0], q[1], q[2])]];
          q[fb] += sb; const s3 = OCC_OF[vol[V(q[0], q[1], q[2])]];
          q[fa] -= sa; const s2 = OCC_OF[vol[V(q[0], q[1], q[2])]];
          ao[k] = (s1 && s2) ? 0 : 3 - (s1 + s2 + s3);
        }
      } else ao[0] = ao[1] = ao[2] = ao[3] = 3;
      const sky = softSkyL(cellX, cellY, cellZ);
      for (let k = 0; k < 4; k++) {
        const cc = f.c[k], vx = wx + cc[0], vy = y + (lowTop && cc[1] ? (L ? wCH[cc[0] * 2 + cc[2]] : 0.875) : cc[1]), vz = wz + cc[2];
        let l0 = 1, l1 = 1, l2 = 2 + FLICK_OF[id];
        if (!glow) { l0 = f.s * AOL[ao[k]] * (cv2 === 1 ? swDark : 1); l1 = sky; l2 = nL ? blockLight(vx + fd[0] * 0.5, vy + fd[1] * 0.5, vz + fd[2] * 0.5, lts) : 0; }
        vl[k * 3] = l0; vl[k * 3 + 1] = l1; vl[k * 3 + 2] = l2;
      }
      // merge only faces whose four corners carry identical light (AO, sky and block light all flat across the face)
      if (gOk && vl[0] === vl[3] && vl[0] === vl[6] && vl[0] === vl[9] && vl[2] === vl[5] && vl[2] === vl[8] && vl[2] === vl[11]) {
        GQ_IDX[gqSlot(fi, x, y & 15, z)] = gqAdd(tl, mat, vl[0], vl[1], vl[2], cv0, cv1, cv2, fv0);
        gPending = gAny = true; continue;
      }
      const [tu, tv] = tileUVc(tl);
      mbReserve(mb, 4, 6);
      const base = mb.nv;
      if (L) for (let k = 0; k < 4; k++) { const cc = f.c[k]; wCorner(k, x + cc[0], y + cc[1], z + cc[2]); }
      for (let k = 0; k < 4; k++) {
        const cc = f.c[k], vx = wx + cc[0], vy = y + (lowTop && cc[1] ? (L ? wCH[cc[0] * 2 + cc[2]] : 0.875) : cc[1]), vz = wz + cc[2];
        if (L) { const o = k * 4; mbVert(mb, vx, vy, vz, tu + (cc[3] * 0.996 + 0.002) / ATLAS_N, tv + (cc[4] * 0.996 + 0.002) / ATLAS_N, (fd[1] ? 1 : f.s) + 4 * wcv[o + 3], vl[k * 3 + 1], vl[k * 3 + 2], mat, wcv[o], wcv[o + 1], wcv[o + 2]); continue; }
        mbVert(mb, vx, vy, vz, tu + (cc[3] * 0.996 + 0.002) / ATLAS_N, tv + (cc[4] * 0.996 + 0.002) / ATLAS_N, vl[k * 3], vl[k * 3 + 1], vl[k * 3 + 2], mat === 2 && cc[4] > 0.5 ? 3 : mat, fv0, cv1, cv2);
      }
      mbQuadIdx(mb, base, ao[0] + ao[3] > ao[1] + ao[2]);
      if (L === 1 && fd[1] === 1) {
        for (let k = 0; k < 4; k++) {
          const cc = f.c[k], vx = x + cc[0], vz = z + cc[2];
          const shore = SOLID_OF[vol[V(vx - 1, y, vz - 1)]] || SOLID_OF[vol[V(vx - 1, y, vz)]] || SOLID_OF[vol[V(vx, y, vz - 1)]] || SOLID_OF[vol[V(vx, y, vz)]];
          mb.m[base + k] = 10 + shore;
        }
      }
    }
  }
  if (gPending) gqFlush(mb0, maxY >> 4, bx, bz, gTol);
  for (let s = 0; s <= NSEC; s++) if (s * 16 > maxY) { secA[s] = mb0.ni; secW[s] = mb1.ni; }
  return { o: mb0.ni ? mbExport(mb0, gAny) : null, w: mb1.ni ? mbExport(mb1, false) : null, secA, secW, mirrors };
}
