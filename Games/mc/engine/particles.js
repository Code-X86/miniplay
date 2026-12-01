'use strict';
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
  const d = HOST.B[id]; if (!d || !d.t) return;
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
  const isSolid = HOST.isSolid, getBlock = HOST.getBlock;   // host data, read once per call (hot loops below)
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
  const BL = HOST.BL, player = HOST.player, chunks = HOST.chunks, ck = HOST.ck, getBlock = HOST.getBlock;   // host data, read once per call (hot loops below)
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
  if (HOST.isSolid(HOST.getBlock(Math.floor(nx), Math.floor(P.y), Math.floor(P.z)))) u.v.x *= -bounce; else P.x = nx;
  if (HOST.isSolid(HOST.getBlock(Math.floor(P.x), Math.floor(P.y), Math.floor(nz)))) u.v.z *= -bounce; else P.z = nz;
  if (HOST.isSolid(HOST.getBlock(Math.floor(P.x), Math.floor(ny), Math.floor(P.z)))) {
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
