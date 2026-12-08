'use strict';
// ================= STEREO / 3D AUDIO ENGINE =================
// One shared WebAudio graph for every sound in the game:
//   SFX / ambience / music / UI -> master -> muffling lowpass -> compressor -> limiter -> speakers
// World sounds are placed with an HRTF PannerNode relative to the camera (the listener), so footsteps, blocks,
// mobs and thunder have direction and distance. A convolution send adds an environment reverb that follows caves
// and interiors. Procedural one-shots are cached stereo noise bursts with a real attack/decay envelope instead of
// the old mono blip wired straight to the speakers.
const BCAUDIO = (() => {
  let G = null, voices = 0, plays = 0, lastCave = 0, lastUnder = 0;
  const cache = new Map();          // procedural burst buffers, keyed by cutoff/duration
  const fileBufs = new Map(), filePending = new Map();   // decoded high-quality sample assets
  const MAX_VOICES = 48;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const cfg = () => (typeof S !== 'undefined' ? S : {});

  function makeIR(AC, sec, decay) {
    const len = Math.max(1, Math.floor(AC.sampleRate * sec)), b = AC.createBuffer(2, len, AC.sampleRate);
    const fade = AC.sampleRate * 0.015;
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let l = 0;
      for (let i = 0; i < len; i++) {
        const n = Math.random() * 2 - 1;
        l += (n - l) * 0.42;                                   // soften the top end a little
        d[i] = l * Math.pow(1 - i / len, decay) * (i < fade ? i / fade : 1);
      }
    }
    return b;
  }

  // stereo noise burst: correlated low end for weight, decorrelated highs for width, baked exponential tail
  function burst(freq, dur) {
    const key = (freq | 0) + ':' + Math.round(dur * 1000);
    let b = cache.get(key); if (b) return b;
    const sr = AC.sampleRate, len = Math.max(1, Math.floor(sr * dur));
    b = AC.createBuffer(2, len, sr);
    const k = 1 - Math.exp(-6.2832 * clamp(freq, 60, sr * 0.45) / sr);
    const clickN = Math.floor(sr * 0.0035);
    const L = b.getChannelData(0), R = b.getChannelData(1);
    let l0 = 0, l1 = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len, env = Math.pow(1 - t, 2.1) * Math.min(1, i / (sr * 0.0015));
      l0 += ((Math.random() * 2 - 1) - l0) * k;                // the body of the hit
      l1 += ((Math.random() * 2 - 1) - l1) * k * 1.9;          // brighter, independent right channel
      const click = i < clickN ? (Math.random() * 2 - 1) * 0.55 * (1 - i / clickN) : 0;
      L[i] = (l0 + click) * env;
      R[i] = (l1 * 0.9 + click * 0.7) * env;
    }
    // normalise the early body so quiet low-frequency hits (dirt, wool) are not far softer than bright stone/gravel
    let e2 = 0; const n0 = Math.max(1, len >> 3);
    for (let i = 0; i < n0; i++) e2 += L[i] * L[i] + R[i] * R[i];
    const g0 = Math.max(0.6, Math.min(5, 0.5 / Math.sqrt(e2 / (2 * n0) + 1e-9)));
    for (let i = 0; i < len; i++) { L[i] *= g0; R[i] *= g0; }
    if (cache.size > 64) { const oldest = cache.keys().next().value; cache.delete(oldest); }
    cache.set(key, b);
    return b;
  }

  function ensure() {
    if (G || typeof AC === 'undefined' || !AC) return !!G;
    try {
      const master = AC.createGain(); master.gain.value = 1;
      const muff = AC.createBiquadFilter(); muff.type = 'lowpass'; muff.frequency.value = 20000; muff.Q.value = 0.7;
      const comp = AC.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 22; comp.ratio.value = 3.2; comp.attack.value = 0.004; comp.release.value = 0.24;
      const lim = AC.createDynamicsCompressor();
      lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 18; lim.attack.value = 0.001; lim.release.value = 0.06;
      master.connect(muff); muff.connect(comp); comp.connect(lim); lim.connect(AC.destination);

      // buses: sfx + music send to the reverb; ambience and UI stay dry (weather should not echo)
      const inp = AC.createGain(); inp.connect(master);
      const amb = AC.createGain(); amb.connect(master);
      const mus = AC.createGain(); mus.connect(master);
      const ui = AC.createGain(); ui.connect(master);

      const conv = AC.createConvolver(); conv.buffer = makeIR(AC, 2.4, 3.4);
      const send = AC.createGain(); send.gain.value = 0.22;
      const wet = AC.createGain(); wet.gain.value = 0.5;
      inp.connect(send); send.connect(conv); conv.connect(wet); wet.connect(master);
      mus.connect(send);

      let listener = null;
      try { listener = AC.listener; } catch (e) {}
      G = { master, muff, comp, lim, inp, amb, mus, ui, send, wet, listener, hrtf: true, width: 1 };
      try { AC.resume && AC.state === 'suspended' && AC.resume(); } catch (e) {}
    } catch (e) { console.warn('[audio] graph failed', e); G = null; }
    return !!G;
  }

  function panNode(x, y, z) {
    const s = cfg();
    if (!G || s.audioHrtf === false) {
      const p = AC.createStereoPanner ? AC.createStereoPanner() : AC.createGain();
      if (p.pan && typeof camera !== 'undefined') {
        // camera-relative stereo for the non-HRTF fallback
        const cp = camera.position, dx = x - cp.x, dz = z - cp.z, l = Math.hypot(dx, dz) || 1;
        const yaw = (typeof player !== 'undefined' ? player.yaw : 0), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        p.pan.value = clamp((dx * rx + dz * rz) / l, -1, 1) * 0.85 * (s.audioStereo ?? 1);
      }
      return p;
    }
    const p = AC.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 3.5;
    p.rolloffFactor = 0.9;
    p.maxDistance = 64;
    p.coneInnerAngle = 360;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }
    else p.setPosition(x, y, z);
    return p;
  }

  // how much solid material lies between the listener and a sound: 0 clear .. 1 fully walled off
  function occlusion(x, y, z) {
    if (cfg().audioOcclusion === false || typeof camera === 'undefined' || typeof getBlock !== 'function' || typeof world === 'undefined' || !world) return 0;
    const c = camera.position, dx = x - c.x, dy = y - c.y, dz = z - c.z, d = Math.hypot(dx, dy, dz);
    if (d < 1.5 || d > 48) return 0;
    let walls = 0, last = '';
    for (let t = 0.8; t < d - 0.8; t += 0.5) {
      const bx = Math.floor(c.x + dx * t / d), by = Math.floor(c.y + dy * t / d), bz = Math.floor(c.z + dz * t / d), key = bx + ',' + by + ',' + bz;
      if (key === last) continue;
      last = key;
      const id = getBlock(bx, by, bz);
      if (id && isSolid(id)) walls += B[id].leaves ? 0.3 : 1;
      if (walls >= 3) return 1;
    }
    return walls / 3;
  }

  // per-category mix (Options > Sound mix)
  function mix(x, y, z) {
    const s = cfg();
    if (x === undefined) return s.volUi ?? 1;
    if (typeof mobs !== 'undefined') for (const m of mobs) if (Math.abs(m.pos.x - x) < 1.2 && Math.abs(m.pos.z - z) < 1.2 && y - m.pos.y > -1 && y - m.pos.y < 3.5) return s.volMobs ?? 1;
    return s.volBlocks ?? 1;
  }

  function connectPan(node, x, y, z) {
    if (x === undefined) {
      const s = cfg();
      const p = AC.createStereoPanner ? AC.createStereoPanner() : AC.createGain();
      if (p.pan) p.pan.value = (Math.random() * 2 - 1) * 0.22 * (s.audioStereo ?? 1);
      node.connect(p); return p;
    }
    // world sound: walls and distance take the top end off
    const walled = occlusion(x, y, z), far = typeof camera !== 'undefined' ? Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z) : 0;
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.value = Math.max(320, Math.min(19000 - far * 260, 320 + 18680 * Math.pow(1 - walled, 3)));
    const g = AC.createGain(); g.gain.value = 1 - 0.6 * walled;
    node.connect(lp); lp.connect(g);
    return g.connect(panNode(x, y, z));
  }

  function track(src) {
    voices++;
    src.onended = () => { voices = Math.max(0, voices - 1); };
  }

  // general one-shot (replaces the old mono `snd`). x/y/z makes it a world sound with HRTF + distance.
  function sfx(freq, dur, vol, x, y, z) {
    const s = cfg();
    if (!s.volume || !ensure()) return;
    if (voices >= MAX_VOICES) return;
    const v = vol * (s.volume ?? 1) * 0.95 * mix(x, y, z);
    if (v < 0.002) return;
    try {
      const src = AC.createBufferSource(); src.buffer = burst(freq, Math.max(0.02, dur));
      src.playbackRate.value = 0.92 + Math.random() * 0.17;
      const g = AC.createGain(); g.gain.value = v;
      const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = clamp(freq * 2.4, 300, 16000);
      const pk = AC.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = clamp(freq, 80, 12000); pk.Q.value = 1.1; pk.gain.value = 3;
      let out = src.connect(pk); out = out.connect(lp); out = out.connect(g);
      const p = connectPan(out, x, y, z); p.connect(G.inp);
      track(src); src.start(); plays++;
    } catch (e) {}
  }

  // play a pre-made (footstep) buffer, positional when x/y/z are given
  function sample(buffer, x, y, z, vol, rate, category) {
    if (category === undefined) vol *= cfg().volSteps ?? 1;   // footsteps are the only untagged caller
    if (!buffer || !ensure() || !cfg().volume || voices >= MAX_VOICES) return;
    try {
      const src = AC.createBufferSource(); src.buffer = buffer; src.playbackRate.value = rate || 1;
      const g = AC.createGain(); g.gain.value = vol;
      const p = connectPan(src.connect(g), x, y, z); p.connect(G.inp);
      track(src); src.start(); plays++;
    } catch (e) {}
  }

  // ---------- high-quality sample assets (assets/audio, embedded as base64 by js/soundassets.js) ----------
  function b64buf(s) {
    const bin = atob(String(s).replace(/^data:[^,]*,/, ''));
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8.buffer;
  }
  function loadSample(name) {
    if (!ensure()) return Promise.reject(new Error('audio unavailable'));
    if (fileBufs.has(name)) return Promise.resolve(fileBufs.get(name));
    if (filePending.has(name)) return filePending.get(name);
    const p = new Promise((res, rej) => {
      const ok = buf => { fileBufs.set(name, buf); filePending.delete(name); res(buf); };
      const fail = e => { filePending.delete(name); rej(e); };
      const data = (typeof SOUND_ASSETS !== 'undefined' && SOUND_ASSETS) ? SOUND_ASSETS[name] : null;
      if (data) { try { AC.decodeAudioData(b64buf(data), ok, fail); } catch (e) { fail(e); } return; }
      // a plain build can ship the files next to index.html instead of embedding them
      try {
        fetch('assets/audio/' + name + '.ogg').then(r => { if (!r.ok) throw new Error('missing ' + name); return r.arrayBuffer(); })
          .then(b => AC.decodeAudioData(b, ok, fail)).catch(fail);
      } catch (e) { fail(e); }
    });
    filePending.set(name, p);
    return p;
  }
  function sampleReady(name) { return fileBufs.has(name); }
  function warm(name) { loadSample(name).catch(() => {}); }

  // one-shot file sample. Returns false until the asset is decoded (the caller can use a procedural fallback).
  function playSample(name, vol, x, y, z, rate) {
    if (!ensure() || !cfg().volume) return false;
    if (!fileBufs.has(name)) { warm(name); return false; }
    try {
      const src = AC.createBufferSource(); src.buffer = fileBufs.get(name); if (rate) src.playbackRate.value = rate;
      const g = AC.createGain(); g.gain.value = vol * (cfg().volume ?? 1);
      const p = connectPan(src.connect(g), x, y, z); p.connect(G.inp);
      track(src); src.start(); plays++;
      return true;
    } catch (e) { return false; }
  }

  // looping file sample (ambience beds). Handle: { gain, ready, setVolume(v), stop() }.
  function loopSample(name, target) {
    if (!ensure()) return null;
    const g = AC.createGain(); g.gain.value = 0; g.connect(target || G.amb);
    const h = { gain: g, ready: false, stopped: false, _src: null,
      setVolume(v) { try { g.gain.setTargetAtTime(Math.max(0, v), AC.currentTime, 0.45); } catch (e) {} },
      stop() { h.stopped = true; try { if (h._src) h._src.stop(); } catch (e) {} try { g.disconnect(); } catch (e) {} } };
    loadSample(name).then(buf => {
      if (h.stopped) return;
      const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
      src.connect(g); src.start(); h._src = src; h.ready = true;
    }).catch(() => {});
    return h;
  }

  function updateListener(cam) {
    if (!ensure() || !G.listener || !cam) return;
    cam.updateMatrixWorld();
    const L = G.listener, m = cam.matrixWorld.elements;
    const px = cam.position.x, py = cam.position.y, pz = cam.position.z;
    const fx = -m[8], fy = -m[9], fz = -m[10];                  // camera forward
    const ux = m[4], uy = m[5], uz = m[6];                      // camera up
    const t = AC.currentTime, k = 0.03;
    try {
      if (L.positionX) {
        L.positionX.setTargetAtTime(px, t, k); L.positionY.setTargetAtTime(py, t, k); L.positionZ.setTargetAtTime(pz, t, k);
        L.forwardX.setTargetAtTime(fx, t, k); L.forwardY.setTargetAtTime(fy, t, k); L.forwardZ.setTargetAtTime(fz, t, k);
        L.upX.setTargetAtTime(ux, t, k); L.upY.setTargetAtTime(uy, t, k); L.upZ.setTargetAtTime(uz, t, k);
      } else {
        L.setPosition(px, py, pz); L.setOrientation(fx, fy, fz, ux, uy, uz);
      }
    } catch (e) {}
  }

  // ambience follows the space: caves and enclosed rooms get a longer, wetter tail; underwater is muffled
  function frame(dt) {
    if (!ensure()) return;
    const s = cfg(), env = (typeof AMBIENT !== 'undefined' && AMBIENT.env) || null;
    const cave = env ? clamp((env.underground || 0) * 0.7 + (env.enclosed || 0) * 0.7, 0, 1) : 0;
    const under = env && env.underwater ? 1 : 0;
    lastCave += (cave - lastCave) * Math.min(1, dt * 1.5);
    lastUnder += (under - lastUnder) * Math.min(1, dt * 5);
    const t = AC.currentTime;
    G.wet.gain.setTargetAtTime((0.32 + lastCave * 0.55) * (s.audioReverb ?? 0.6), t, 0.5);
    G.send.gain.setTargetAtTime(0.1 + lastCave * 0.5, t, 0.5);
    G.muff.frequency.setTargetAtTime(lastUnder > 0.02 ? 420 : 20000, t, 0.15);
    G.amb.gain.setTargetAtTime(s.volAmbient ?? 1, t, 0.1);
    G.ui.gain.setTargetAtTime(s.volUi ?? 1, t, 0.1);
  }

  function setWidth(w) { if (G) G.width = w; }

  return { ensure, occlusion, sfx, sample, updateListener, frame, setWidth, loadSample, sampleReady, warm, playSample, loopSample,
    input: () => (ensure() ? G.inp : null),
    ambience: () => (ensure() ? G.amb : null),
    music: () => (ensure() ? G.mus : null),
    ui: () => (ensure() ? G.ui : null),
    get state() { return G ? { voices, plays, buffers: cache.size, ctx: AC.state, rate: AC.sampleRate, reverb: G.wet.gain.value } : null; } };
})();
