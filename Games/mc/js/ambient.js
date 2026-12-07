'use strict';
// ================= AMBIENT LIFE & SOUND =================
// Fireflies, butterflies, falling leaves, motes, cave drips, bird flocks, bats,
// plus procedural WebAudio soundscape (birds, crickets, water, cave rumble, reverb).
const AMBIENT = (() => {
  const MAXP = 384;
  const on = () => S.ambient !== false;
  // ---------- point particles ----------
  const pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 4), pSize = new Float32Array(MAXP), pRot = new Float32Array(MAXP);
  const P = []; // {type, x,y,z, vx,vy,vz, age, life, seed, alive}
  for (let i = 0; i < MAXP; i++) P.push({ type: 0, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0, seed: Math.random() * 100, alive: false });
  const pGeo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage);
  const aCol = new THREE.BufferAttribute(pCol, 4).setUsage(THREE.DynamicDrawUsage);
  const aSize = new THREE.BufferAttribute(pSize, 1).setUsage(THREE.DynamicDrawUsage);
  const aRot = new THREE.BufferAttribute(pRot, 1).setUsage(THREE.DynamicDrawUsage);
  pGeo.setAttribute('position', aPos); pGeo.setAttribute('aCol', aCol); pGeo.setAttribute('aSize', aSize); pGeo.setAttribute('aRot', aRot);
  const pMat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 600 } },
    vertexShader: `attribute vec4 aCol; attribute float aSize; attribute float aRot; uniform float uScale;
      varying vec4 vCol; varying float vRot; varying float vShape;
      void main(){ vCol = aCol; vRot = aRot; vShape = aSize < 0.0 ? 1.0 : 0.0;
        vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(abs(aSize) * uScale / max(0.1, -mv.z), 0.0, 256.0); }`,
    fragmentShader: `varying vec4 vCol; varying float vRot; varying float vShape;
      void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float a;
        if (vShape > 0.5) { float c = cos(vRot), s = sin(vRot); vec2 q = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
          q.y *= 2.2; a = step(abs(q.x) + abs(q.y), 0.9); }
        else { float d = dot(p,p);
          if (vRot < -1.0) a = max(0.0, 1.0 - d) * exp(-d * 1.5);
          else a = exp(-d * 4.0) + 0.6 * step(d, 0.08); }
        if (a * vCol.a < 0.02) discard; gl_FragColor = vec4(vCol.rgb, a * vCol.a); }`,
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; points.renderOrder = 5; points.layers.set(7);

  // ---------- winged instances (butterflies, birds, bats) ----------
  // two quads hinged at x=0; aWing = +/-1 on outer verts, 0 on hinge
  const wGeo = new THREE.InstancedBufferGeometry();
  const wv = [0, 0, -0.5, -1, 0, -0.5, -1, 0, 0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, -0.5, 1, 0, 0.5, 0, 0, 0.5];
  const ww = [0, -1, -1, 0, 0, 1, 1, 0];
  wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wv, 3));
  wGeo.setAttribute('aWing', new THREE.Float32BufferAttribute(ww, 1));
  wGeo.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
  const MAXW = 48;
  const wData = new Float32Array(MAXW * 4); // rgb, flap phase
  const wFlap = new Float32Array(MAXW);     // flap amplitude/speed
  const aWData = new THREE.InstancedBufferAttribute(wData, 4).setUsage(THREE.DynamicDrawUsage);
  const aWFlap = new THREE.InstancedBufferAttribute(wFlap, 1).setUsage(THREE.DynamicDrawUsage);
  wGeo.setAttribute('aData', aWData); wGeo.setAttribute('aFlap', aWFlap);
  const wMat = new THREE.ShaderMaterial({
    vertexShader: `attribute float aWing; attribute vec4 aData; attribute float aFlap; varying vec3 vCol; varying float vW;
      void main(){ vec3 p = position; float ang = sin(aData.w) * aFlap; float ax = abs(p.x);
        p.x = sign(p.x) * ax * cos(ang); p.y = ax * sin(ang);
        vCol = aData.rgb; vW = abs(aWing);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p,1.0); }`,
    fragmentShader: `varying vec3 vCol; varying float vW; void main(){ gl_FragColor = vec4(vCol * (0.75 + 0.35 * vW), 1.0); }`,
    side: THREE.DoubleSide, toneMapped: false,
  });
  const wings = new THREE.InstancedMesh(wGeo, wMat, MAXW); wings.frustumCulled = false; wings.count = 0;
  const W = []; // {kind:0 butterfly,1 bird,2 bat, x,y,z,vx,vy,vz, phase, tx,ty,tz, col, t, flock}
  const mtx = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), vS = new THREE.Vector3(), vP = new THREE.Vector3();
  const BFLY_COLS = [[1, 0.55, 0.1], [0.95, 0.95, 1], [0.3, 0.55, 1], [1, 0.85, 0.2], [0.9, 0.3, 0.8]];

  let added = false;
  function attach() { if (!added && typeof scene !== 'undefined') { scene.add(points); scene.add(wings); added = true; } }

  // ---------- world sampling (throttled) ----------
  const ID = k => (BL[k] ?? -1);
  const cand = { flowers: [], grass: [], leaves: [], water: [] }; // flat [x,y,z,...] arrays, reused
  const env = { leaves: 0, flowers: 0, water: 0, waterDist: 99, underground: 0, enclosed: 0, altitude: 0, ceil: -1 };
  let scanT = 0;
  function topY(x, z) {
    const c = chunks.get(ck(x >> 4, z >> 4)); if (!c) return -1;
    return c.hm[(z & 15) * CS + (x & 15)];
  }
  function scan(px, py, pz) {
    cand.flowers.length = cand.grass.length = cand.leaves.length = cand.water.length = 0;
    const F1 = ID('flower_red'), F2 = ID('flower_yellow'), TG = ID('tall_grass'), GR = ID('grass'), L1 = ID('leaves'), L2 = ID('spruce_leaves'), WA = ID('water');
    let wd = 99;
    for (let i = 0; i < 56; i++) {
      const a = Math.random() * 6.283, r = 2 + Math.random() * 22;
      const x = Math.floor(px + Math.cos(a) * r), z = Math.floor(pz + Math.sin(a) * r);
      const h = topY(x, z); if (h < 0) continue;
      const b = getBlock(x, h, z), above = getBlock(x, h + 1, z);
      if (b === L1 || b === L2) { cand.leaves.push(x, h, z); }
      else if (b === WA) { cand.water.push(x, h, z); const d = Math.hypot(x + 0.5 - px, z + 0.5 - pz) + Math.max(0, py - h - 2); if (d < wd) wd = d; }
      else if (b === GR || b === TG) { cand.grass.push(x, h, z); if (above === F1 || above === F2) cand.flowers.push(x, h + 1, z); }
      else if (b === F1 || b === F2) cand.flowers.push(x, h, z);
      if (above === F1 || above === F2 || above === TG) cand.grass.push(x, h, z);
    }
    const k = 0.35;
    env.leaves += (cand.leaves.length / 20 - env.leaves) * k; env.leaves = Math.min(1, env.leaves);
    env.flowers += (Math.min(1, cand.flowers.length / 4) - env.flowers) * k;
    env.water += (Math.max(0, 1 - wd / 14) - env.water) * k;
    const ex = Math.floor(px), ey = Math.floor(py + 1.6), ez = Math.floor(pz);
    const sky = skyAt(ex, ey, ez);
    // enclosure: rays upward / sideways hitting solid blocks
    let enc = 0, ceil = -1;
    for (let dy = 1; dy < 24; dy++) { const b = getBlock(ex, ey + dy, ez); if (b && !(B[b] && (B[b].transp || B[b].liquid))) { ceil = ey + dy; enc++; break; } }
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const d of dirs) for (let s = 1; s < 10; s++) { const b = getBlock(ex + d[0] * s, ey, ez + d[1] * s); if (b && !(B[b] && B[b].transp)) { enc++; break; } }
    env.enclosed += (enc / 5 - env.enclosed) * 0.4;
    env.underground += ((sky ? 0 : 1) * (py < topY(ex, ez) - 3 || env.enclosed > 0.7 ? 1 : 0.4) - env.underground) * 0.4;
    env.ceil = ceil;
    env.altitude = Math.max(0, Math.min(1, (py - SEA - 20) / 60));
  }
  const pick = arr => { const n = arr.length / 3; if (!n) return -1; return (Math.random() * n | 0) * 3; };

  // ---------- particle spawning ----------
  let pNext = 0;
  function spawn(type, x, y, z, life) {
    for (let k = 0; k < MAXP; k++) {
      const i = (pNext + k) % MAXP, p = P[i];
      if (!p.alive) { pNext = (i + 1) % MAXP; p.alive = true; p.type = type; p.x = x; p.y = y; p.z = z; p.vx = p.vy = p.vz = 0; p.age = 0; p.life = life; p.seed = Math.random() * 100; return p; }
    }
    return null;
  }
  const count = [0, 0, 0, 0, 0, 0, 0, 0];
  // types: 0 firefly, 1 leaf, 2 mote/pollen, 3 drip, 4 splash, 5 jumping fish, 6 mist bank
  function splashAt(x, y, z, px, py, pz, n) {
    for (let k = 0; k < n; k++) { const q = spawn(4, x, y, z, 0.5); if (q) { q.vx = (Math.random() - 0.5) * 2; q.vz = (Math.random() - 0.5) * 2; q.vy = 2 + Math.random() * 1.5; } }
    splashSnd(Math.hypot(x - px, y - py, z - pz));
  }
  function spawnTick(dt, px, py, pz) {
    // fish jumping out of nearby water
    if (env.underground < 0.5 && cand.water.length && dayLight > 0.2 && Math.random() < dt * 0.07 * env.water) {
      const j = pick(cand.water), x = cand.water[j] + 0.5, y = cand.water[j + 1] + 0.9, z = cand.water[j + 2] + 0.5;
      if (!getBlock(cand.water[j], cand.water[j + 1] + 1, cand.water[j + 2])) {
        const f = spawn(5, x, y, z, 3);
        if (f) { const a = Math.random() * 6.283; f.vx = Math.cos(a) * 1.3; f.vz = Math.sin(a) * 1.3; f.vy = 4 + Math.random() * 1.5; f.surf = y; splashAt(x, y, z, px, py, pz, 4); }
      }
    }
    // low-lying morning mist banks (WEATHER.mist from weather.js)
    const mistTarget = Math.round(36 * (WEATHER.mist || 0) * (1 - env.underground));
    if (count[6] < mistTarget && Math.random() < dt * 8) {
      const a = Math.random() * 6.283, r = 6 + Math.random() * 20;
      const x = Math.floor(px + Math.cos(a) * r), z = Math.floor(pz + Math.sin(a) * r), h = topY(x, z);
      if (h >= 0 && h < py + 6) spawn(6, x + Math.random(), h + 1.3 + Math.random() * 1.5, z + Math.random(), 14 + Math.random() * 10);
    }
    // rain dripping from leaves after a shower
    if (WEATHER.wet > 0.25 && WEATHER.rain < 0.3 && cand.leaves.length && count[3] < 12 && Math.random() < dt * 3 * WEATHER.wet) {
      const j = pick(cand.leaves), lx = cand.leaves[j], lz = cand.leaves[j + 2];
      for (let y = cand.leaves[j + 1] - 1, s = 0; s < 8; s++, y--) {
        if (!getBlock(lx, y, lz)) { spawn(3, lx + 0.2 + Math.random() * 0.6, y + 0.95, lz + 0.2 + Math.random() * 0.6, 6); break; }
      }
    }
    const night = 1 - Math.max(0, Math.min(1, (dayLight - 0.25) / 0.35));
    const clear = 1 - Math.max(WEATHER.rain, WEATHER.snow);
    const fireTarget = Math.round(70 * night * clear * (cand.grass.length ? 1 : 0) * (1 - env.underground));
    if (count[0] < fireTarget && Math.random() < dt * 12) {
      const j = pick(cand.grass);
      if (j >= 0) { const p = spawn(0, cand.grass[j] + Math.random(), cand.grass[j + 1] + 1.3 + Math.random() * 2, cand.grass[j + 2] + Math.random(), 8 + Math.random() * 10); }
    }
    const leafTarget = Math.round(60 * env.leaves * (1 - env.underground)) + (cand.leaves.length ? 4 : 0);
    if (count[1] < leafTarget && Math.random() < dt * (6 + 30 * WEATHER.thunder)) {
      const j = pick(cand.leaves);
      if (j >= 0) { const p = spawn(1, cand.leaves[j] + Math.random(), cand.leaves[j + 1] - 0.1, cand.leaves[j + 2] + Math.random(), 10 + Math.random() * 6); }
    }
    const moteTarget = Math.round(90 * (1 - night) * clear * (1 - env.underground * 0.6));
    if (count[2] < moteTarget && Math.random() < dt * 20) {
      const a = Math.random() * 6.283, r = 1.5 + Math.random() * 12;
      spawn(2, px + Math.cos(a) * r, py + Math.random() * 5, pz + Math.sin(a) * r, 6 + Math.random() * 8);
    }
    if (env.underground > 0.5 && env.ceil > 0 && count[3] < 6 && Math.random() < dt * 0.8) {
      const x = Math.floor(px + (Math.random() - 0.5) * 16), z = Math.floor(pz + (Math.random() - 0.5) * 16);
      let y = Math.floor(py + 1);
      for (let s = 0; s < 16; s++, y++) { const b = getBlock(x, y + 1, z); if (b && !(B[b] && (B[b].transp || B[b].liquid))) { spawn(3, x + 0.2 + Math.random() * 0.6, y + 0.95, z + 0.2 + Math.random() * 0.6, 6); break; } }
    }
  }
  function isSolidAt(x, y, z) { const b = getBlock(Math.floor(x), Math.floor(y), Math.floor(z)); return b && !(B[b] && (B[b].transp && !B[b].leaves)) ? b : 0; }

  function updateParticles(dt, t, px, py, pz) {
    count.fill(0);
    const wx = 0, wz = 0;
    const sun = Math.max(0, Math.min(1, (dayLight - 0.3) / 0.5));
    for (let i = 0; i < MAXP; i++) {
      const p = P[i], o3 = i * 3, o4 = i * 4;
      if (p.alive) {
        p.age += dt;
        const dx = p.x - px, dz = p.z - pz;
        if (p.age > p.life || dx * dx + dz * dz > 900 || p.y < -10) p.alive = false;
      }
      if (!p.alive) { pPos[o3 + 1] = -9999; pCol[o4 + 3] = 0; pSize[i] = 0; continue; }
      count[p.type]++;
      const s = p.seed, a = p.age, fade = Math.min(1, a / 1.2, (p.life - a) / 1.5);
      switch (p.type) {
        case 0: { // firefly: wander, pulse
          p.vx += (Math.sin(t * 0.7 + s) * 0.6 - p.vx) * dt; p.vz += (Math.cos(t * 0.63 + s * 1.7) * 0.6 - p.vz) * dt;
          p.vy += (Math.sin(t * 0.9 + s * 3.1) * 0.3 - p.vy) * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          if (isSolidAt(p.x, p.y, p.z)) p.y += 1;
          const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 2.2 + s * 5), 3);
          const e = (0.3 + 3.2 * pulse) * fade;
          pCol[o4] = 0.75 * e; pCol[o4 + 1] = 1.0 * e; pCol[o4 + 2] = 0.25 * e; pCol[o4 + 3] = Math.min(1, 0.25 + pulse) * fade;
          pSize[i] = 0.09 + 0.07 * pulse; pRot[i] = 0; break;
        }
        case 1: { // leaf: flutter down
          if (isSolidAt(p.x, p.y - 0.05, p.z)) { p.vx *= 0.8; p.vz *= 0.8; p.vy = 0; if (p.life - p.age > 2) p.life = p.age + 2; }
          else {
            const sw = Math.sin(a * 2.3 + s);
            p.vx += (wx * 2.2 + sw * 0.9 - p.vx) * dt * 1.5; p.vz += (wz * 2.2 + Math.cos(a * 1.9 + s) * 0.9 - p.vz) * dt * 1.5;
            p.vy = -0.55 - 0.35 * Math.abs(sw);
          }
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          const l = 0.35 + 0.65 * Math.max(0.15, dayLight);
          const hue = (s * 7.3) % 1; // green -> autumn-ish variety
          pCol[o4] = (0.25 + 0.5 * hue) * l; pCol[o4 + 1] = (0.55 - 0.1 * hue) * l; pCol[o4 + 2] = 0.12 * l; pCol[o4 + 3] = fade;
          pSize[i] = -0.13; pRot[i] = a * (2 + (s % 3)) + s; break;
        }
        case 2: { // mote/pollen in sunlight
          p.vx += (wx * 0.4 + Math.sin(t * 0.4 + s) * 0.08 - p.vx) * dt; p.vz += (wz * 0.4 + Math.cos(t * 0.37 + s) * 0.08 - p.vz) * dt;
          p.vy = Math.sin(t * 0.5 + s * 2) * 0.05 + 0.02;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          const lit = sun * (1 - env.underground) * (0.6 + 0.4 * Math.sin(t * 1.3 + s * 9));
          const e = 0.3 + 1.6 * lit;
          pCol[o4] = 1.0 * e; pCol[o4 + 1] = 0.93 * e; pCol[o4 + 2] = 0.7 * e; pCol[o4 + 3] = 0.55 * fade;
          pSize[i] = 0.028; pRot[i] = 0; break;
        }
        case 3: { // cave drip: hang, then fall
          if (a > 1.5) {
            p.vy -= 20 * dt; p.y += p.vy * dt;
            if (isSolidAt(p.x, p.y, p.z) || getBlock(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)) === ID('water')) {
              p.alive = false; drip(p.x - px, p.y - py, p.z - pz);
              for (let k = 0; k < 3; k++) { const q = spawn(4, p.x, Math.floor(p.y) + 1.02, p.z, 0.4); if (q) { q.vx = (Math.random() - 0.5) * 1.5; q.vz = (Math.random() - 0.5) * 1.5; q.vy = 1.5 + Math.random(); } }
            }
          }
          pCol[o4] = 0.55; pCol[o4 + 1] = 0.7; pCol[o4 + 2] = 0.9; pCol[o4 + 3] = 0.8; pSize[i] = 0.04 + Math.min(0.02, a * 0.015); pRot[i] = 0; break;
        }
        case 4: { p.vy -= 12 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          pCol[o4] = 0.6; pCol[o4 + 1] = 0.75; pCol[o4 + 2] = 0.95; pCol[o4 + 3] = 0.7 * (1 - a / p.life); pSize[i] = 0.025; break; }
        case 5: { // jumping fish: ballistic arc back into the water
          p.vy -= 12 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          if (p.vy < 0 && p.y < p.surf) { p.alive = false; splashAt(p.x, p.surf, p.z, px, py, pz, 5); pCol[o4 + 3] = 0; pSize[i] = 0; pPos[o3 + 1] = -9999; continue; }
          const l = 0.3 + 0.7 * dayLight;
          pCol[o4] = 0.72 * l; pCol[o4 + 1] = 0.78 * l; pCol[o4 + 2] = 0.84 * l; pCol[o4 + 3] = 1;
          pSize[i] = -0.3; pRot[i] = Math.atan2(p.vy, 1.3) + 1.5708; break;
        }
        case 6: { // mist bank: big soft sprite drifting slowly
          p.x += wx * 0.3 * dt; p.z += wz * 0.3 * dt; p.y += Math.sin(t * 0.2 + s) * 0.03 * dt;
          const l = 0.12 + 0.8 * dayLight;
          pCol[o4] = 0.86 * l; pCol[o4 + 1] = 0.88 * l; pCol[o4 + 2] = 0.92 * l;
          pCol[o4 + 3] = 0.16 * fade * Math.min(1, (WEATHER.mist || 0) * 2);
          pSize[i] = 4.5 + (s % 3); pRot[i] = -2; break;
        }
      }
      pPos[o3] = p.x; pPos[o3 + 1] = p.y; pPos[o3 + 2] = p.z;
    }
    aPos.needsUpdate = aCol.needsUpdate = aSize.needsUpdate = aRot.needsUpdate = true;
    pMat.uniforms.uScale.value = (typeof renderer !== 'undefined' && renderer.domElement ? renderer.domElement.height : innerHeight) * 0.5 / Math.tan((camera.fov || 75) * Math.PI / 360);
  }

  // ---------- winged creatures ----------
  const flocks = [{ cx: 0, cz: 0, ang: 0, r: 30, h: 0 }, { cx: 0, cz: 0, ang: 3, r: 22, h: 0 }];
  const _wingWant = [0, 0, 0], _wingHave = [0, 0, 0];   // reused: updateWings runs every frame
  const _wingPool = [], BIRD_COL = [0.08, 0.08, 0.1], NIGHT_COL = [0.12, 0.09, 0.08];   // pooled creatures: spawn/despawn is routine
  const killWing = i => { _wingPool.push(W[i]); W.splice(i, 1); };
  function updateWings(dt, t, px, py, pz) {
    const day = Math.max(0, Math.min(1, (dayLight - 0.4) / 0.4)), night = 1 - Math.max(0, Math.min(1, (dayLight - 0.2) / 0.3));
    const clear = 1 - Math.max(WEATHER.rain, WEATHER.snow * 0.7);
    // targets
    const want = _wingWant, have = _wingHave; have[0] = have[1] = have[2] = 0;
    want[0] = Math.round(8 * day * clear * env.flowers * (1 - env.underground));
    want[1] = Math.round(14 * day * clear * (1 - env.underground));
    want[2] = Math.round(6 * night * Math.max(env.underground, 0.25 * (1 - env.underground) * (cand.leaves.length ? 1 : 0)));
    for (let i = W.length - 1; i >= 0; i--) {
      const w = W[i]; const dx = w.x - px, dz = w.z - pz;
      if (dx * dx + dz * dz > (w.kind === 1 ? 140 * 140 : 40 * 40)) { killWing(i); continue; }
      have[w.kind]++;
    }
    for (let k = 0; k < 3; k++) {
      if (have[k] > want[k] && Math.random() < dt * 0.3) { const i = W.findIndex(w => w.kind === k); if (i >= 0 && !W[i].leaving) W[i].leaving = 1; }
      if (have[k] < want[k] && W.length < MAXW && Math.random() < dt * (k === 1 ? 3 : 1)) {
        let x, y, z;
        if (k === 0) { const j = pick(cand.flowers); if (j < 0) continue; x = cand.flowers[j] + 0.5; y = cand.flowers[j + 1] + 1; z = cand.flowers[j + 2] + 0.5; }
        else if (k === 1) { const f = flocks[W.length % 2]; x = px + (Math.random() - 0.5) * 80; y = Math.max(py + 28, SEA + 50) + Math.random() * 8; z = pz + (Math.random() - 0.5) * 80; }
        else { x = px + (Math.random() - 0.5) * 16; y = py + 2 + Math.random() * 2; z = pz + (Math.random() - 0.5) * 16; if (isSolidAt(x, y, z)) continue; }
        const c = k === 0 ? BFLY_COLS[Math.random() * BFLY_COLS.length | 0] : k === 1 ? BIRD_COL : NIGHT_COL;
        let nw = _wingPool.pop();
        if (!nw) nw = {};
        nw.kind = k; nw.x = x; nw.y = y; nw.z = z; nw.vx = 0; nw.vy = 0; nw.vz = 0; nw.phase = Math.random() * 6;
        nw.tx = x; nw.ty = y; nw.tz = z; nw.col = c; nw.t = 0; nw.flock = W.length % 2; nw.leaving = 0;
        W.push(nw);
      }
    }
    for (const f of flocks) { f.ang += dt * 0.12 * (f.r > 25 ? 1 : -1.3); f.cx += (px - f.cx) * dt * 0.05; f.cz += (pz - f.cz) * dt * 0.05; f.h = Math.max(py + 26, SEA + 48); }
    let n = 0;
    const lum = 0.25 + 0.75 * dayLight;
    for (let i = W.length - 1; i >= 0; i--) {
      const w = W[i]; w.t += dt;
      let spd, flap, flapRate, size;
      if (w.kind === 0) { // butterfly: hop between flower targets, jittery
        if (w.t > 3 + Math.random() * 3 || w.leaving) { w.t = 0; const j = pick(cand.flowers);
          if (j >= 0 && !w.leaving) { w.tx = cand.flowers[j] + 0.5; w.ty = cand.flowers[j + 1] + 0.6 + Math.random(); w.tz = cand.flowers[j + 2] + 0.5; }
          else { w.tx = w.x + (Math.random() - 0.5) * 30; w.ty = w.y + 8; w.tz = w.z + (Math.random() - 0.5) * 30; } }
        const dx = w.tx - w.x, dy = w.ty - w.y + Math.sin(w.t * 5 + w.phase) * 0.5, dz = w.tz - w.z;
        w.vx += (dx * 0.8 + Math.sin(w.t * 7.1 + w.phase) * 1.5 - w.vx) * dt * 2; w.vy += (dy * 1.2 - w.vy) * dt * 3; w.vz += (dz * 0.8 + Math.cos(w.t * 6.3 + w.phase) * 1.5 - w.vz) * dt * 2;
        const m = Math.hypot(w.vx, w.vy, w.vz); if (m > 2.2) { w.vx *= 2.2 / m; w.vy *= 2.2 / m; w.vz *= 2.2 / m; }
        flap = 1.2; flapRate = 16; size = 0.22;
        if (w.leaving && w.t > 2.5) { killWing(i); continue; }
      } else if (w.kind === 1) { // birds: boids around an orbiting flock anchor
        const f = flocks[w.flock];
        const ax = f.cx + Math.cos(f.ang) * f.r, az = f.cz + Math.sin(f.ang) * f.r;
        let cx = 0, cy = 0, cz = 0, ax2 = 0, ay2 = 0, az2 = 0, sx = 0, sy = 0, sz = 0, nb = 0;
        for (const o of W) { if (o === w || o.kind !== 1) continue; const dx = o.x - w.x, dy = o.y - w.y, dz = o.z - w.z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < 100) { nb++; cx += o.x; cy += o.y; cz += o.z; ax2 += o.vx; ay2 += o.vy; az2 += o.vz; if (d2 < 4) { sx -= dx / (d2 + 0.1); sy -= dy / (d2 + 0.1); sz -= dz / (d2 + 0.1); } } }
        let fx = (ax - w.x) * 0.08, fy = (f.h + Math.sin(w.t * 0.3 + w.phase) * 3 - w.y) * 0.3, fz = (az - w.z) * 0.08;
        if (w.leaving) { fy += 6; fx += w.vx; fz += w.vz; if (w.y > f.h + 50) { killWing(i); continue; } }
        if (nb) { fx += (cx / nb - w.x) * 0.3 + (ax2 / nb - w.vx) * 0.5 + sx * 2; fy += (cy / nb - w.y) * 0.3 + (ay2 / nb - w.vy) * 0.5 + sy * 2; fz += (cz / nb - w.z) * 0.3 + (az2 / nb - w.vz) * 0.5 + sz * 2; }
        w.vx += fx * dt; w.vy += fy * dt; w.vz += fz * dt;
        const m = Math.hypot(w.vx, w.vy, w.vz), ms = Math.max(4, Math.min(9, m)); if (m > 0.01) { w.vx *= ms / m; w.vy *= ms / m * 0.6; w.vz *= ms / m; }
        const glide = Math.sin(w.t * 0.8 + w.phase) > 0.3; flap = glide ? 0.15 : 0.9; flapRate = 9; size = 0.7;
      } else { // bats: erratic
        if (w.t > 0.4 + Math.random()) { w.t = 0; w.tx = px + (Math.random() - 0.5) * 14; w.ty = py + 1.5 + Math.random() * 3; w.tz = pz + (Math.random() - 0.5) * 14; if (w.leaving) { killWing(i); continue; } }
        w.vx += ((w.tx - w.x) * 2 - w.vx) * dt * 3; w.vy += ((w.ty - w.y) * 2 - w.vy) * dt * 3; w.vz += ((w.tz - w.z) * 2 - w.vz) * dt * 3;
        if (isSolidAt(w.x + w.vx * 0.1, w.y + w.vy * 0.1, w.z + w.vz * 0.1)) { w.vx *= -0.5; w.vy *= -0.5; w.vz *= -0.5; }
        flap = 1.1; flapRate = 22; size = 0.4;
      }
      w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt; w.phase += dt * flapRate;
      if (n >= MAXW) continue;
      eul.set(-Math.atan2(w.vy, Math.hypot(w.vx, w.vz)) * 0.6, Math.atan2(w.vx, w.vz), 0); quat.setFromEuler(eul);
      vP.set(w.x, w.y, w.z); vS.set(size, size, size * (w.kind === 1 ? 0.7 : 0.9));
      mtx.compose(vP, quat, vS); wings.setMatrixAt(n, mtx);
      const l = w.kind === 0 ? lum : 1;
      wData[n * 4] = w.col[0] * l; wData[n * 4 + 1] = w.col[1] * l; wData[n * 4 + 2] = w.col[2] * l; wData[n * 4 + 3] = w.phase; wFlap[n] = flap;
      n++;
    }
    wings.count = n; wings.instanceMatrix.needsUpdate = true; aWData.needsUpdate = aWFlap.needsUpdate = true;
  }

  // ---------- audio ----------
  let A = null;
  function noiseBuf(sec, brown) {
    const len = AC.sampleRate * sec | 0, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    return buf;
  }
  function loop(buf, type, freq, q, spread) {
    const g = AC.createGain(); g.gain.value = 0;
    const fs = [], srcs = [];
    const sides = spread ? [-spread, spread] : [0];
    for (const pan of sides) {
      const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      src.connect(f);
      let out = f;
      if (pan && AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = pan; f.connect(p); out = p; }
      out.connect(g);
      src.start(0, Math.random() * buf.duration);       // off-phase starts decorrelate the two sides
      fs.push(f); srcs.push(src);
    }
    return { src: srcs[0], f: fs[0], f2: fs[1], g };
  }
  // ramp the (one or two) filters behind a stereo loop together
  const rampF = (node, v, tc) => { if (node.f) ramp(node.f.frequency, v, tc); if (node.f2) ramp(node.f2.frequency, v, tc); };
  function initAudioGraph() {
    if (A || typeof AC === 'undefined' || !AC) return;
    const master = AC.createGain(); master.gain.value = 0; master.connect(AC.destination);
    // generated impulse response: exponentially decaying stereo noise
    const irLen = AC.sampleRate * 2.8 | 0, ir = AC.createBuffer(2, irLen, AC.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2) * (i < 40 ? i / 40 : 1); }
    const conv = AC.createConvolver(); conv.buffer = ir;
    const wet = AC.createGain(); wet.gain.value = 0.15; const dry = AC.createGain(); dry.gain.value = 1;
    const bus = AC.createGain(); bus.connect(dry); bus.connect(conv); conv.connect(wet); dry.connect(master); wet.connect(master);
    const white = noiseBuf(4, false), brown = noiseBuf(5, true);
    const wind = loop(brown, 'bandpass', 400, 0.7, 0.7), gust = loop(white, 'bandpass', 900, 3, 0.85);   // wind layers stay wired but are held at zero gain
    const water = loop(brown, 'lowpass', 700, 0.5, 0.5), cave = loop(brown, 'lowpass', 110, 0.8, 0.35);
    const whistle = loop(white, 'bandpass', 1500, 18, 0.8); // mountain whistle, muted with the rest of the wind
    wind.g.connect(bus); gust.g.connect(bus); water.g.connect(bus); cave.g.connect(bus); whistle.g.connect(bus);
    // underwater muffling: everything (ambience + music) passes through one lowpass
    const uw = AC.createBiquadFilter(); uw.type = 'lowpass'; uw.frequency.value = 20000; uw.Q.value = 0.7;
    master.disconnect(); master.connect(uw);
    const ambOut = (typeof BCAUDIO !== 'undefined' && BCAUDIO.ambience) ? BCAUDIO.ambience() : null;
    uw.connect(ambOut || AC.destination);
    // music chain: voices -> musIn -> (dry + big reverb + stereo echo) -> mus -> uw
    const musIn = AC.createGain(), mus = AC.createGain(); mus.gain.value = 0;
    const musConv = AC.createConvolver(); musConv.buffer = ir;
    const musWet = AC.createGain(); musWet.gain.value = 0.62;
    musIn.connect(mus); musIn.connect(musConv); musConv.connect(musWet); musWet.connect(mus); mus.connect(uw);
    // ping-pong echo: wide, slow, low feedback so chord tails drift across the stereo field without muddying the mix
    const dl = AC.createDelay(1.0), dr = AC.createDelay(1.0), fbL = AC.createGain(), fbR = AC.createGain(), echo = AC.createGain();
    dl.delayTime.value = 0.29; dr.delayTime.value = 0.41; fbL.gain.value = 0.28; fbR.gain.value = 0.24; echo.gain.value = 0.22;
    musIn.connect(dl); dl.connect(fbL); fbL.connect(dr); dr.connect(fbR); fbR.connect(dl);
    dl.connect(echo); dr.connect(echo); echo.connect(mus);
    A = { master, bus, wet, dry, wind, gust, water, cave, whistle, uw, musIn, mus, whiteBuf: white, birdT: 1, crickT: 0.5, lapT: 0,
      frogT: 2, owlT: 10, gullT: 5, musNext: AC.currentTime + 20 + Math.random() * 40 };
    // sampled ambience beds (optional high-quality assets; the procedural loops above stay as the fallback)
    if (typeof BCAUDIO !== 'undefined' && BCAUDIO.loopSample && typeof SOUND_ASSETS !== 'undefined' && SOUND_ASSETS) {
      if (SOUND_ASSETS.water_loop) A.waterFile = BCAUDIO.loopSample('water_loop', master);
      if (SOUND_ASSETS.forest_loop) A.forestFile = BCAUDIO.loopSample('forest_loop', master);
    }
  }
  const mkPan = pan => { const out = AC.createStereoPanner ? AC.createStereoPanner() : AC.createGain(); if (out.pan) out.pan.value = pan; out.connect(A.bus); return out; };
  function frog(pan, vol) { // AM-pulsed buzzy croaks
    const out = mkPan(pan), t0 = AC.currentTime + 0.02, reps = 1 + (Math.random() * 3 | 0), f = 150 + Math.random() * 120;
    for (let k = 0; k < reps; k++) {
      const st = t0 + k * (0.35 + Math.random() * 0.15), d = 0.18 + Math.random() * 0.12;
      const o = AC.createOscillator(), am = AC.createOscillator(), amg = AC.createGain(), amN = AC.createGain(), g = AC.createGain(), lp = AC.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, st); o.frequency.linearRampToValueAtTime(f * 0.85, st + d);
      am.frequency.value = 28 + Math.random() * 14; amg.gain.value = 0.5; amN.gain.value = 0.5;
      lp.type = 'lowpass'; lp.frequency.value = 900;
      g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(vol, st + 0.02); g.gain.linearRampToValueAtTime(0, st + d);
      am.connect(amg); amg.connect(amN.gain);
      o.connect(lp); lp.connect(amN); amN.connect(g); g.connect(out);
      o.start(st); am.start(st); o.stop(st + d + 0.05); am.stop(st + d + 0.05);
    }
  }
  function owl(pan, vol) { // soft "hoo, hoo-hoo"
    const out = mkPan(pan), t0 = AC.currentTime + 0.02, f = 340 + Math.random() * 80, pat = Math.random() < 0.5 ? [0, 0.55, 0.8] : [0, 0.75];
    for (const off of pat) {
      const st = t0 + off, d = 0.3;
      const o = AC.createOscillator(), vib = AC.createOscillator(), vg = AC.createGain(), g = AC.createGain();
      o.frequency.setValueAtTime(f * 1.04, st); o.frequency.linearRampToValueAtTime(f * 0.95, st + d);
      vib.frequency.value = 6; vg.gain.value = f * 0.01; vib.connect(vg); vg.connect(o.frequency);
      g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(vol, st + 0.07); g.gain.linearRampToValueAtTime(0, st + d);
      o.connect(g); g.connect(out); o.start(st); vib.start(st); o.stop(st + d + 0.05); vib.stop(st + d + 0.05);
    }
  }
  function seagull(pan, vol) { // "kyow kyow"
    const out = mkPan(pan), t0 = AC.currentTime + 0.02, reps = 2 + (Math.random() * 3 | 0), fs = 0.85 + Math.random() * 0.3;
    for (let k = 0; k < reps; k++) {
      const st = t0 + k * (0.26 + Math.random() * 0.08), d = 0.22;
      const o = AC.createOscillator(), bp = AC.createBiquadFilter(), g = AC.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(1100 * fs, st); o.frequency.linearRampToValueAtTime(2000 * fs, st + 0.06); o.frequency.linearRampToValueAtTime(1300 * fs, st + d);
      bp.type = 'bandpass'; bp.frequency.value = 1700 * fs; bp.Q.value = 1.5;
      g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(vol, st + 0.03); g.gain.linearRampToValueAtTime(0, st + d);
      o.connect(bp); bp.connect(g); g.connect(out); o.start(st); o.stop(st + d + 0.05);
    }
  }
  function splashSnd(dist) {
    if (!A || !on() || dist > 40) return;
    const v = Math.max(0, 0.55 * (1 - dist / 40));
    if (typeof BCAUDIO !== 'undefined' && BCAUDIO.playSample && typeof SOUND_ASSETS !== 'undefined' && SOUND_ASSETS && SOUND_ASSETS.water_splash) {
      const c = camera.position;
      if (BCAUDIO.playSample('water_splash', v, c.x, c.y - 0.6, c.z, 0.94 + Math.random() * 0.12)) return;
    }
    const t0 = AC.currentTime + 0.01, src = AC.createBufferSource(), bp = AC.createBiquadFilter(), g = AC.createGain();
    src.buffer = A.whiteBuf; bp.type = 'bandpass'; bp.frequency.value = 900 + Math.random() * 900; bp.Q.value = 0.8;
    g.gain.setValueAtTime(0.12 / (1 + dist * 0.2), t0); g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.3);
    src.connect(bp); bp.connect(g); g.connect(A.bus); src.start(t0, Math.random() * 3, 0.35);
  }

  // ---------- procedural music: calm piano + pads, long silences ----------
  const MOODS = {
    day: { chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [5, 9, 12, 16], [7, 11, 14, 17], [2, 5, 9, 12], [4, 7, 11, 14]], scale: [0, 2, 4, 7, 9], roots: [48, 50, 53, 55], dur: [4.5, 6], notes: [2, 5], vel: 0.9, oct: 12, bell: 0 },
    night: { chords: [[0, 4, 7, 11, 14], [2, 6, 9, 13], [-1, 2, 6, 9], [4, 7, 11, 14], [-3, 0, 4, 7]], scale: [0, 2, 4, 6, 7, 11], roots: [45, 47, 48, 50], dur: [6, 8], notes: [1, 3], vel: 0.6, oct: 12, bell: 0 },
    cave: { chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [-2, 2, 5, 9], [5, 8, 12, 15]], scale: [0, 3, 5, 7, 10], roots: [40, 43, 45], dur: [6, 9], notes: [1, 2], vel: 0.55, oct: 12, bell: 0 },
    snow: { chords: [[0, 7, 14, 16], [5, 12, 16, 21], [-3, 4, 7, 12], [7, 14, 19, 23]], scale: [0, 2, 4, 7, 9], roots: [50, 52, 55], dur: [5, 7], notes: [2, 4], vel: 0.6, oct: 24, bell: 1 },
  };
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  function piano(f, t, vel, dec, bell) { // additive partials with slight inharmonicity, exponential decay
    const parts = bell ? [[1, 1], [2.76, 0.35], [5.4, 0.12]] : [[1, 1], [2, 0.4], [3, 0.16], [4, 0.07]];
    const pan = AC.createStereoPanner ? AC.createStereoPanner() : AC.createGain(); if (pan.pan) pan.pan.value = Math.max(-0.6, Math.min(0.6, (Math.log2(f / 260)) * 0.3));
    pan.connect(A.musIn);
    for (const pr of parts) {
      const k = pr[0], o = AC.createOscillator(), og = AC.createGain();
      o.frequency.value = f * k * (bell ? 1 : 1 + 0.0004 * k * k);
      const a = 0.05 * vel * pr[1], d = dec / (bell ? Math.sqrt(k) : k);
      og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(a, t + 0.006); og.gain.setTargetAtTime(0, t + 0.006, d * 0.3);
      o.connect(og); og.connect(pan); o.start(t); o.stop(t + d * 1.6 + 0.1);
    }
  }
  function pad(midis, t, dur, vel) {
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(A.musIn);
    const g = AC.createGain(), pk = 0.012 * vel;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + dur * 0.35); g.gain.setValueAtTime(pk, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur + 1.5);
    g.connect(lp);
    let k = 0;
    for (const m of midis) for (const det of [-7, 7]) {
      const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = mf(m); o.detune.value = det;
      let out = o;
      if (AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = ((k++ % 2) ? 1 : -1) * Math.min(0.7, 0.2 + midis.length * 0.08); o.connect(p); out = p; }
      out.connect(g); o.start(t); o.stop(t + dur + 1.6);
    }
  }
  function playPiece(t0) {
    const night = 1 - Math.max(0, Math.min(1, (dayLight - 0.2) / 0.3));
    const m = env.underground > 0.5 ? MOODS.cave : WEATHER.cold ? MOODS.snow : night > 0.5 ? MOODS.night : MOODS.day;
    const root = m.roots[Math.random() * m.roots.length | 0], n = 4 + (Math.random() * 3 | 0), L = m.scale.length;
    let t = t0, ci = 0, mi = 2 + (Math.random() * 3 | 0);
    for (let k = 0; k < n; k++) {
      const ch = m.chords[ci], dur = m.dur[0] + Math.random() * (m.dur[1] - m.dur[0]);
      pad(ch.map(s => root + s), t, dur, m.vel);
      piano(mf(root + ch[0] - 12), t, 0.55 * m.vel, 5, m.bell);
      if (Math.random() < 0.5) ch.slice(1).forEach((s, j) => piano(mf(root + s), t + 0.13 * (j + 1), 0.25 * m.vel, 4, m.bell));
      const nn = m.notes[0] + (Math.random() * (m.notes[1] - m.notes[0] + 1) | 0);
      for (let j = 0; j < nn; j++) {
        mi = Math.max(0, Math.min(L * 2 - 1, mi + [-2, -1, -1, 0, 1, 1, 2][Math.random() * 7 | 0]));
        const midi = root + m.oct + m.scale[mi % L] + 12 * Math.floor(mi / L);
        piano(mf(midi), t + (j + 0.3 + Math.random() * 0.4) * dur / nn, (0.35 + Math.random() * 0.25) * m.vel, 3.5, m.bell);
      }
      t += dur;
      ci = k === n - 2 ? 0 : (Math.random() * m.chords.length | 0);
    }
    return t - t0 + 4;
  }
  function updateMusic(mv) {
    const now = AC.currentTime;
    if (!mv) { if (A.musNext < now + 10) A.musNext = now + 10; return; }
    if (now < A.musNext) return;
    const len = playPiece(now + 0.3);
    A.musNext = now + len + 90 + Math.random() * 210; // long silences between pieces
  }
  const ramp = (param, v, tc) => param.setTargetAtTime(v, AC.currentTime, tc || 0.4);
  function chirp(pan) { // FM birdsong phrase
    const t0 = AC.currentTime + 0.02, notes = 2 + (Math.random() * 5 | 0), base = 2200 + Math.random() * 2200, style = Math.random();
    const out = AC.createStereoPanner ? AC.createStereoPanner() : AC.createGain(); if (out.pan) out.pan.value = pan; out.connect(A.bus);
    for (let k = 0; k < notes; k++) {
      const st = t0 + k * (0.09 + style * 0.1), d = 0.05 + Math.random() * 0.1;
      const o = AC.createOscillator(), m = AC.createOscillator(), mg = AC.createGain(), g = AC.createGain();
      const f0 = base * (1 + (Math.random() - 0.5) * 0.3);
      o.frequency.setValueAtTime(f0 * (style > 0.5 ? 0.8 : 1.25), st); o.frequency.exponentialRampToValueAtTime(f0 * (style > 0.5 ? 1.3 : 0.75), st + d);
      m.frequency.value = 40 + Math.random() * 80; mg.gain.value = f0 * 0.08; m.connect(mg); mg.connect(o.frequency);
      g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(0.05, st + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, st + d);
      o.connect(g); g.connect(out); o.start(st); m.start(st); o.stop(st + d + 0.02); m.stop(st + d + 0.02);
    }
  }
  function crickets(pan, vol) { // pulse trains: field cricket, katydid, tree-cricket trill
    const sp = Math.random(), t0 = AC.currentTime + 0.02;
    let f, pulses, gap, on_;
    if (sp < 0.65) { f = 4200 + Math.random() * 700; pulses = 3 + (Math.random() * 3 | 0); gap = 0.045; on_ = 0.03; }
    else if (sp < 0.88) { f = 2800 + Math.random() * 500; pulses = 2 + (Math.random() * 2 | 0); gap = 0.13; on_ = 0.08; vol *= 0.8; }
    else { f = 2500 + Math.random() * 300; pulses = 18 + (Math.random() * 10 | 0); gap = 0.024; on_ = 0.016; vol *= 0.5; }
    const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; o.type = 'triangle';
    const out = AC.createStereoPanner ? AC.createStereoPanner() : AC.createGain(); if (out.pan) out.pan.value = pan;
    g.gain.value = 0; for (let k = 0; k < pulses; k++) { const s = t0 + k * gap; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vol, s + on_ * 0.27); g.gain.linearRampToValueAtTime(0, s + on_); }
    o.connect(g); g.connect(out); out.connect(A.bus); o.start(t0); o.stop(t0 + pulses * gap + 0.05);
  }
  function drip(dx, dy, dz) {
    if (!A || !on()) return;
    const d = Math.hypot(dx, dy, dz); if (d > 20) return;
    const t0 = AC.currentTime + 0.01, o = AC.createOscillator(), g = AC.createGain(), f = 900 + Math.random() * 900;
    o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(f * 2.2, t0 + 0.06);
    g.gain.setValueAtTime(0.06 / (1 + d * 0.25), t0); g.gain.exponentialRampToValueAtTime(0.0003, t0 + 0.12);
    o.connect(g); g.connect(A.bus); o.start(t0); o.stop(t0 + 0.15);
  }
  function updateAudio(dt, px, py) {
    initAudioGraph(); if (!A) return;
    const vol = (on() && typeof S !== 'undefined' ? S.volume : 0) * 0.9;
    ramp(A.master.gain, vol, 0.5);
    const mv = (typeof S !== 'undefined' && S.music !== false) ? (S.musicVolume ?? 0.5) * S.volume : 0;
    ramp(A.mus.gain, mv * 0.6, 0.8);
    let uwNow = false;
    try { const c = camera.position; uwNow = getBlock(Math.floor(c.x), Math.floor(c.y), Math.floor(c.z)) === ID('water'); } catch (e) {}
    ramp(A.uw.frequency, uwNow ? 380 : 20000, 0.12);
    updateMusic(mv);
    const ug = env.underground;
    const t = performance.now() / 1000;
    const gustiness = 0.5 + 0.5 * Math.sin(t * 0.23) * Math.sin(t * 0.61 + 1);
    ramp(A.wind.g.gain, 0, 0.8);
    ramp(A.gust.g.gain, 0, 0.8);
    A.lapT += dt; const lap = 0.6 + 0.4 * Math.sin(A.lapT * 1.7) * Math.sin(A.lapT * 0.9);
    const waterFileOn = A.waterFile && A.waterFile.ready;
    ramp(A.water.g.gain, env.water * (waterFileOn ? 0.05 : 0.22) * lap * (1 - ug * 0.7), 0.3); rampF(A.water, 400 + 500 * lap, 0.3);
    ramp(A.cave.g.gain, ug * 0.35, 1.5);
    ramp(A.whistle.g.gain, 0, 1.2);
    ramp(A.wet.gain, 0.12 + 0.75 * ug * env.enclosed, 1); ramp(A.dry.gain, 1 - 0.35 * ug, 1);
    if (!vol) return;
    const day = Math.max(0, Math.min(1, (dayLight - 0.45) / 0.4)), night = 1 - Math.max(0, Math.min(1, (dayLight - 0.2) / 0.3));
    const calm = 1 - Math.max(WEATHER.rain, WEATHER.snow);
    if (A.waterFile) A.waterFile.setVolume(env.water * 0.42 * (0.75 + 0.25 * gustiness) * (1 - ug * 0.7));
    if (A.forestFile) A.forestFile.setVolume(day * calm * (1 - ug) * Math.min(1, env.leaves * 1.6) * 0.45);
    A.birdT -= dt;
    if (A.birdT < 0) { A.birdT = 1.5 + Math.random() * 6 / (0.3 + env.leaves);
      if (Math.random() < day * calm * (1 - ug) * (0.25 + env.leaves)) chirp((Math.random() - 0.5) * 1.6); }
    A.crickT -= dt;
    if (A.crickT < 0) { A.crickT = 0.35 + Math.random() * 0.8;
      if (Math.random() < night * calm * (1 - ug) * (cand.grass.length ? 0.9 : 0.3)) crickets((Math.random() - 0.5) * 1.8, 0.012 + Math.random() * 0.012); }
    const wb = WEATHER.biome || '', rp = () => (Math.random() - 0.5) * 1.6;
    A.frogT -= dt;
    if (A.frogT < 0) { A.frogT = 0.8 + Math.random() * 4;
      const swamp = wb === 'swamp' ? 1 : 0.3;
      if (Math.random() < Math.max(night, WEATHER.rain * 0.5) * (1 - ug) * env.water * swamp * 1.5) frog(rp(), 0.035 + Math.random() * 0.03); }
    A.owlT -= dt;
    if (A.owlT < 0) { A.owlT = 8 + Math.random() * 20;
      if (Math.random() < night * calm * (1 - ug) * Math.min(1, env.leaves * 2)) owl(rp(), 0.045); }
    A.gullT -= dt;
    if (A.gullT < 0) { A.gullT = 4 + Math.random() * 10;
      const coast = (wb === 'beach' || wb.indexOf('ocean') >= 0 ? 1 : 0.3) * env.water * (py < SEA + 12 ? 1 : 0.2);
      if (Math.random() < day * calm * (1 - ug) * coast) seagull(rp(), 0.025); }
  }

  // fade out when the game stops calling update (pause/menu)
  let lastUpd = 0;
  setInterval(() => { if (A && performance.now() - lastUpd > 250) { ramp(A.master.gain, 0, 0.3); ramp(A.mus.gain, 0, 0.6); } }, 250);


  let tAcc = 0;
  function update(dt) {
    lastUpd = performance.now();
    attach();
    const enabled = on();
    points.visible = wings.visible = enabled;
    const px = player.pos.x, py = player.pos.y, pz = player.pos.z;
    tAcc += dt;
    scanT -= dt; if (scanT <= 0) { scanT = 0.5; scan(px, py, pz); }
    if (enabled) { spawnTick(dt, px, py, pz); updateParticles(dt, tAcc, px, py, pz); updateWings(dt, tAcc, px, py, pz); }
    else { for (const p of P) p.alive = false; W.length = 0; wings.count = 0; }
    if (typeof AC !== 'undefined' && AC) updateAudio(dt, px, py);
  }
  return { update, env, points, wings, splashSnd: d => splashSnd(d) };
})();
