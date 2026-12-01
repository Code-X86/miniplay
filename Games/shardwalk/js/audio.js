/* SHARDWALK - procedural WebAudio. No samples, no files.
   One short chiptune loop per theme, plus synthesized effects. */
(function () {
  'use strict';

  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null;
  var master = null, musicBus = null, sfxBus = null, delay = null, delayGain = null;
  var noiseBuffer = null;
  var musicOn = true, sfxOn = true, muted = false;
  var timer = null;
  var nextTime = 0, stepIndex = 0;
  var currentTrack = 'title';

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  var TRACKS = {
    title: {
      bpm: 84, root: 57, scale: [0, 2, 3, 5, 7, 9, 10], drums: 0.3,
      lead: [0, 4, 2, 7, -1, 4, 2, 0, 2, 4, 9, 7, -1, 4, 2, 0],
      bass: [0, -1, -1, -1, -3, -1, -1, -1, 2, -1, -1, -1, -3, -1, -1, -1],
      arp: [7, -1, 4, -1, 2, -1, 4, -1, 7, -1, 9, -1, 4, -1, 2, -1],
      leadType: 'triangle', leadVol: 0.055
    },
    ruins: {
      bpm: 100, root: 57, scale: [0, 2, 3, 5, 7, 9, 10], drums: 0.6,
      lead: [0, 2, 3, 5, 3, 2, 0, -1, 4, 5, 7, 5, 3, 2, 0, -1],
      bass: [0, -1, 0, -1, -3, -1, -3, -1, -1, -1, -1, -1, -5, -1, -3, -1],
      arp: [0, 2, 4, 2, 3, 5, 3, 2, 0, 2, 4, 7, 5, 4, 2, 0],
      leadType: 'square', leadVol: 0.035
    },
    walls: {
      bpm: 108, root: 52, scale: [0, 2, 3, 5, 7, 8, 10], drums: 0.7,
      lead: [0, -1, 3, 2, 0, -1, 5, 3, 7, -1, 5, 3, 2, 0, -1, -1],
      bass: [0, 0, -1, 0, 0, -1, -2, -1, 3, 3, -1, 3, -2, -1, -2, -1],
      arp: [0, -1, 3, -1, 5, -1, 3, -1, 7, -1, 5, -1, 3, -1, 2, -1],
      leadType: 'square', leadVol: 0.034
    },
    sky: {
      bpm: 116, root: 60, scale: [0, 2, 4, 5, 7, 9, 11], drums: 0.55,
      lead: [0, 2, 4, 7, 4, 2, 0, 2, 5, 7, 9, 7, 5, 4, 2, 0],
      bass: [0, -1, -1, -1, 5, -1, -1, -1, 3, -1, -1, -1, 7, -1, -1, -1],
      arp: [7, -1, 4, -1, 9, -1, 7, -1, 5, -1, 4, -1, 7, -1, 9, -1],
      leadType: 'triangle', leadVol: 0.05
    },
    locks: {
      bpm: 96, root: 55, scale: [0, 2, 3, 6, 7, 8, 11], drums: 0.5,
      lead: [0, -1, 3, 2, -1, 6, 3, -1, 5, -1, 3, 2, 0, -1, 2, 3],
      bass: [0, -1, -1, -1, -3, -1, -1, -1, 2, -1, -1, -1, -3, -1, -4, -1],
      arp: [0, 3, 6, 3, 2, 5, 2, -1, 0, 3, 7, 6, 5, 3, 2, 0],
      leadType: 'square', leadVol: 0.034
    },
    cave: {
      bpm: 82, root: 48, scale: [0, 3, 5, 6, 7, 10, 11], drums: 0.25,
      lead: [0, -1, -1, 3, -1, -1, 5, -1, 6, -1, 3, -1, -1, 0, -1, -1],
      bass: [0, -1, -1, -1, -1, -1, -2, -1, 0, -1, -1, -1, 3, -1, -1, -1],
      arp: [-1, 5, -1, 3, -1, 7, -1, 3, -1, 5, -1, 6, -1, 3, -1, -1],
      leadType: 'triangle', leadVol: 0.06
    },
    depths: {
      bpm: 78, root: 53, scale: [0, 2, 3, 5, 6, 8, 10], drums: 0.3,
      lead: [0, -1, 2, -1, 4, -1, 3, 2, 0, -1, -1, 4, -1, 2, -1, -1],
      bass: [0, -1, -1, -1, 0, -1, -1, -1, 2, -1, -1, -1, 3, -1, -1, -1],
      arp: [0, 4, 2, -1, 6, 4, 2, -1, 3, 5, 3, -1, 4, 2, 0, -1],
      leadType: 'triangle', leadVol: 0.05
    },
    keystone: {
      bpm: 104, root: 57, scale: [0, 2, 3, 5, 7, 9, 10], drums: 0.65,
      lead: [0, 3, 5, 7, 5, 3, 2, 0, 3, 5, 7, 9, 7, 5, 3, 2],
      bass: [0, -1, 0, -1, -3, -1, -3, -1, 5, -1, 5, -1, 2, -1, 2, -1],
      arp: [7, 5, 3, 5, 7, 9, 7, 5, 3, 5, 7, 3, 5, 3, 2, 0],
      leadType: 'square', leadVol: 0.036
    },
    finale: {
      bpm: 124, root: 57, scale: [0, 2, 4, 7, 9, 11], drums: 0.8,
      lead: [0, 4, 7, 9, 7, 4, 7, 11, 9, 7, 4, 7, 9, 11, 12, 9],
      bass: [0, -1, 0, -1, 5, -1, 5, -1, 3, -1, 3, -1, 7, -1, 7, -1],
      arp: [7, 9, 11, 12, 11, 9, 7, 4, 7, 9, 11, 14, 12, 11, 9, 7],
      leadType: 'square', leadVol: 0.034
    }
  };

  function safeResume() {
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
  }

  function init() {
    if (ctx) { safeResume(); return; }
    if (!AC) return;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.8;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 20;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.25;
      master.connect(comp);
      comp.connect(ctx.destination);

      musicBus = ctx.createGain();
      musicBus.gain.value = musicOn ? 0.55 : 0;
      sfxBus = ctx.createGain();
      sfxBus.gain.value = sfxOn ? 0.7 : 0;

      delay = ctx.createDelay(0.6);
      delay.delayTime.value = 0.21;
      var fb = ctx.createGain();
      fb.gain.value = 0.18;
      delayGain = ctx.createGain();
      delayGain.gain.value = 0.22;
      musicBus.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(delayGain);
      delayGain.connect(master);

      musicBus.connect(master);
      sfxBus.connect(master);

      // 1 second of white noise, reused for impacts and hats.
      var len = Math.floor(ctx.sampleRate * 1);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      safeResume();
      startScheduler();
    } catch (err) {
      ctx = null;
    }
  }

  function updateGains() {
    if (!ctx) return;
    var now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.linearRampToValueAtTime(muted ? 0 : 0.8, now + 0.04);
    musicBus.gain.linearRampToValueAtTime(musicOn ? 0.55 : 0, now + 0.08);
    sfxBus.gain.linearRampToValueAtTime(sfxOn ? 0.7 : 0, now + 0.05);
  }

  function tone(o) {
    if (!ctx) return;
    var t = o.at == null ? ctx.currentTime : o.at;
    var osc = ctx.createOscillator();
    var env = ctx.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(Math.max(20, o.freq), t);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t + o.dur);
    var vol = o.vol == null ? 0.05 : o.vol;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + (o.attack || 0.005));
    env.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    var target = o.bus || sfxBus;
    if (o.filter) {
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.filter;
      osc.connect(env);
      env.connect(f);
      f.connect(target);
    } else {
      osc.connect(env);
      env.connect(target);
    }
    if (o.delaySend) {
      env.connect(delay);
    }
    osc.start(t);
    osc.stop(t + o.dur + 0.03);
  }

  function noise(o) {
    if (!ctx || !noiseBuffer) return;
    var t = o.at == null ? ctx.currentTime : o.at;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    var dur = o.dur || 0.12;
    var env = ctx.createGain();
    var vol = o.vol == null ? 0.05 : o.vol;
    env.gain.setValueAtTime(vol, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var target = o.bus || sfxBus;
    var f = ctx.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 1200, t);
    if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t + dur);
    f.Q.value = o.q == null ? 0.7 : o.q;
    src.connect(f);
    f.connect(env);
    env.connect(target);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  function noteSfx(freq, at, dur, type, vol) {
    tone({ at: at, freq: freq, dur: dur, type: type || 'square', vol: vol == null ? 0.045 : vol });
  }

  var SFX = {
    menu: function () { noteSfx(880, null, 0.035, 'square', 0.025); },
    select: function () {
      var t = ctx ? ctx.currentTime : 0;
      noteSfx(660, t, 0.06, 'square', 0.035);
      noteSfx(990, t + 0.055, 0.09, 'square', 0.035);
    },
    back: function () { noteSfx(440, null, 0.06, 'triangle', 0.04); },
    denied: function () { noteSfx(160, null, 0.12, 'square', 0.04); noteSfx(120, (ctx ? ctx.currentTime : 0) + 0.08, 0.12, 'square', 0.035); },
    jump: function () {
      tone({ freq: 280, freqEnd: 520, dur: 0.12, type: 'square', vol: 0.04, filter: 1600 });
      noise({ freq: 900, freqEnd: 400, dur: 0.05, vol: 0.012 });
    },
    airJump: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      // Short whoosh with a two-note chime: distinct from the ground jump and
      // from the dash's descending saw.
      noise({ at: t, freq: 2600, freqEnd: 520, dur: 0.14, vol: 0.042, q: 1.35 });
      tone({ at: t, freq: 430, freqEnd: 940, dur: 0.12, type: 'triangle', vol: 0.028, filter: 2200 });
      noteSfx(1318, t + 0.05, 0.12, 'sine', 0.022);
      noteSfx(1760, t + 0.1, 0.16, 'sine', 0.016);
    },
    land: function () {
      tone({ freq: 150, freqEnd: 70, dur: 0.11, type: 'sine', vol: 0.09 });
      noise({ freq: 420, freqEnd: 160, dur: 0.08, type: 'lowpass', vol: 0.04 });
    },
    dash: function () {
      noise({ freq: 2200, freqEnd: 500, dur: 0.16, vol: 0.055, q: 1.1 });
      tone({ freq: 700, freqEnd: 240, dur: 0.1, type: 'sawtooth', vol: 0.025, filter: 1400 });
    },
    shard: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      [1046, 1318, 1568, 2093].forEach(function (f, i) {
        noteSfx(f, t + i * 0.055, 0.16, 'triangle', 0.045);
      });
      tone({ at: t + 0.03, freq: 1568, freqEnd: 3136, dur: 0.3, type: 'sine', vol: 0.025 });
    },
    switch: function () {
      tone({ freq: 520, freqEnd: 760, dur: 0.07, type: 'square', vol: 0.045 });
      tone({ freq: 1040, dur: 0.08, type: 'triangle', vol: 0.025 });
    },
    gate: function () {
      noise({ freq: 300, freqEnd: 1200, dur: 0.2, vol: 0.035, q: 0.6 });
      tone({ freq: 110, freqEnd: 220, dur: 0.22, type: 'sawtooth', vol: 0.03, filter: 700 });
    },
    key: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      noteSfx(880, t, 0.15, 'triangle', 0.045);
      noteSfx(1320, t + 0.08, 0.25, 'sine', 0.04);
      noteSfx(1760, t + 0.16, 0.3, 'sine', 0.028);
    },
    door: function () {
      noise({ freq: 160, freqEnd: 70, dur: 0.5, type: 'lowpass', vol: 0.08 });
      tone({ freq: 90, freqEnd: 45, dur: 0.45, type: 'sawtooth', vol: 0.04, filter: 300 });
    },
    crumble: function () {
      noise({ freq: 500, freqEnd: 140, dur: 0.25, type: 'lowpass', vol: 0.06 });
      tone({ freq: 120, freqEnd: 60, dur: 0.2, type: 'triangle', vol: 0.035 });
    },
    spring: function () {
      tone({ freq: 180, freqEnd: 780, dur: 0.3, type: 'sine', vol: 0.06, filter: 2400 });
      tone({ freq: 360, freqEnd: 1180, dur: 0.22, type: 'triangle', vol: 0.03 });
      noise({ freq: 700, freqEnd: 1800, dur: 0.12, vol: 0.025, q: 0.8 });
    },
    ventEnter: function () {
      noise({ freq: 320, freqEnd: 1150, dur: 0.24, vol: 0.035, q: 0.7 });
      tone({ freq: 150, freqEnd: 320, dur: 0.2, type: 'sine', vol: 0.028, filter: 900 });
    },
    ventLoop: function () {
      noise({ freq: 480, freqEnd: 760, dur: 0.2, vol: 0.010, q: 0.9 });
      tone({ freq: 92, freqEnd: 118, dur: 0.18, type: 'sine', vol: 0.008, filter: 420 });
    },
    crack: function () {
      noise({ freq: 1500, freqEnd: 260, dur: 0.22, vol: 0.06, q: 0.9 });
      noise({ freq: 420, freqEnd: 120, dur: 0.3, type: 'lowpass', vol: 0.05 });
      tone({ freq: 120, freqEnd: 55, dur: 0.18, type: 'triangle', vol: 0.04 });
    },
    timedPlate: function () {
      var t = ctx ? ctx.currentTime : 0;
      noteSfx(932, t, 0.1, 'triangle', 0.04);
      noteSfx(1397, t + 0.06, 0.18, 'sine', 0.032);
      tone({ at: t + 0.03, freq: 233, freqEnd: 466, dur: 0.16, type: 'sine', vol: 0.022 });
    },
    gateWarn: function () {
      noteSfx(660, null, 0.08, 'square', 0.022);
      noteSfx(520, (ctx ? ctx.currentTime : 0) + 0.08, 0.1, 'square', 0.02);
    },
    gateClose: function () {
      tone({ freq: 220, freqEnd: 90, dur: 0.18, type: 'sawtooth', vol: 0.03, filter: 700 });
      noise({ freq: 900, freqEnd: 200, dur: 0.14, vol: 0.02 });
    },
    gateTick: function () {
      noise({ freq: 3200, dur: 0.025, type: 'highpass', vol: 0.009 });
    },
    gateHum: function () {
      tone({ freq: 74, dur: 0.24, type: 'sine', vol: 0.012, filter: 240 });
      tone({ freq: 111, dur: 0.2, type: 'triangle', vol: 0.006, filter: 420 });
    },
    crumbleReset: function () { noise({ freq: 700, freqEnd: 1400, dur: 0.08, vol: 0.015 }); },
    death: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      tone({ at: t, freq: 420, freqEnd: 60, dur: 0.42, type: 'sawtooth', vol: 0.07, filter: 1600 });
      noise({ at: t, freq: 1400, freqEnd: 200, dur: 0.3, vol: 0.06 });
      noteSfx(220, t + 0.04, 0.3, 'square', 0.03);
    },
    win: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
        noteSfx(f, t + i * 0.09, 0.32, i > 3 ? 'triangle' : 'square', 0.04);
      });
      tone({ at: t + 0.45, freq: 1046, dur: 0.8, type: 'triangle', vol: 0.04 });
    },
    portal: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      [392, 523, 659, 784, 1046, 1318].forEach(function (f, i) {
        noteSfx(f, t + i * 0.04, 0.3, 'sine', 0.026);
      });
    },
    secret: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      // A short warming sparkle: rising chime plus a soft airy shimmer.
      [784, 988, 1318, 1568, 2093, 2637].forEach(function (f, i) {
        noteSfx(f, t + i * 0.055, 0.26, i < 2 ? 'triangle' : 'sine', 0.028 - i * 0.002);
      });
      tone({ at: t + 0.02, freq: 392, freqEnd: 784, dur: 0.42, type: 'sine', vol: 0.018 });
      noise({ at: t + 0.08, freq: 5200, freqEnd: 2200, dur: 0.36, vol: 0.012, q: 2.2 });
    },
    secretDeny: function () {
      // Deliberately quiet: only a broken partial sequence uses this, never
      // ordinary typing.
      tone({ freq: 190, freqEnd: 150, dur: 0.055, type: 'triangle', vol: 0.012, filter: 700 });
    },
    checkpoint: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      [523, 784, 1046].forEach(function (f, i) { noteSfx(f, t + i * 0.07, 0.18, 'triangle', 0.035); });
    },
    pause: function () {
      noteSfx(330, null, 0.08, 'triangle', 0.035);
      noteSfx(220, (ctx ? ctx.currentTime : 0) + 0.07, 0.12, 'triangle', 0.03);
    },
    web: function () {
      noise({ freq: 2600, freqEnd: 620, dur: 0.14, vol: 0.045, q: 1.4 });
      tone({ freq: 940, freqEnd: 320, dur: 0.12, type: 'triangle', vol: 0.03, filter: 1800 });
      tone({ freq: 1480, freqEnd: 660, dur: 0.08, type: 'sine', vol: 0.018 });
    },
    webSnap: function () {
      noise({ freq: 1900, freqEnd: 900, dur: 0.04, vol: 0.025, q: 1.2 });
      noteSfx(520, null, 0.035, 'triangle', 0.02);
    },
    mantle: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      noise({ at: t, freq: 760, freqEnd: 240, dur: 0.12, type: 'lowpass', vol: 0.028 });
      tone({ at: t, freq: 180, freqEnd: 270, dur: 0.10, type: 'triangle', vol: 0.024, filter: 900 });
      noteSfx(392, t + 0.035, 0.09, 'triangle', 0.018);
      noteSfx(587, t + 0.095, 0.13, 'sine', 0.014);
    },
    abilityMiss: function () {
      noteSfx(210, null, 0.045, 'triangle', 0.022);
      noise({ freq: 620, dur: 0.025, type: 'lowpass', vol: 0.008 });
    },
    blink: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      tone({ at: t, freq: 1480, freqEnd: 220, dur: 0.14, type: 'sine', vol: 0.035, filter: 2400 });
      tone({ at: t + 0.02, freq: 320, freqEnd: 1560, dur: 0.16, type: 'triangle', vol: 0.025 });
      noise({ at: t, freq: 4200, freqEnd: 700, dur: 0.12, vol: 0.022, q: 1.8 });
      noteSfx(1046, t + 0.09, 0.12, 'sine', 0.018);
    },
    pulse: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      tone({ at: t, freq: 110, freqEnd: 42, dur: 0.34, type: 'sine', vol: 0.075, filter: 500 });
      tone({ at: t, freq: 260, freqEnd: 780, dur: 0.28, type: 'triangle', vol: 0.028, filter: 1600 });
      noise({ at: t, freq: 480, freqEnd: 2100, dur: 0.28, vol: 0.026, q: 0.7 });
      noteSfx(932, t + 0.12, 0.2, 'sine', 0.018);
    },
    step: function () { noise({ freq: 280, dur: 0.02, type: 'lowpass', vol: 0.008 }); }
  };

  function play(name) {
    if (!ctx || !sfxOn || muted) return;
    var fn = SFX[name];
    if (!fn) return;
    try { fn(); } catch (e) {}
  }

  function scheduleMusicStep(track, step, at) {
    var scale = track.scale;
    var root = track.root;
    var sixteenth = 60 / track.bpm / 2;
    var lead = track.lead[step % 16];
    var bass = track.bass[step % 16];
    var arp = track.arp[step % 16];

    if (lead >= 0) {
      var midi = root + scale[lead % scale.length] + 12 * Math.floor(lead / scale.length);
      var f = mtof(midi + 12);
      tone({
        at: at, freq: f, dur: sixteenth * 1.6, type: track.leadType || 'square',
        vol: track.leadVol || 0.035, filter: 2600, bus: musicBus, delaySend: true
      });
      // A quiet fifth gives the lead a little body.
      tone({ at: at, freq: f * 1.5, dur: sixteenth * 1.2, type: 'triangle', vol: 0.008, bus: musicBus });
    }
    if (bass >= 0) {
      var bmidi = root - 12 + scale[bass % scale.length] + 12 * Math.floor(bass / scale.length);
      tone({
        at: at, freq: mtof(bmidi), dur: sixteenth * 3.4, type: 'triangle',
        vol: 0.055, filter: 500, bus: musicBus
      });
    }
    if (arp >= 0 && (step % 2 === 0)) {
      var amid = root + 12 + scale[arp % scale.length];
      tone({ at: at, freq: mtof(amid), dur: sixteenth * 0.8, type: 'square', vol: 0.009, bus: musicBus, filter: 2200 });
    }
    if (track.drums > 0) {
      if (step % 8 === 0) {
        tone({ at: at, freq: 110, freqEnd: 42, dur: 0.16, type: 'sine', vol: 0.09 * track.drums, bus: musicBus });
      }
      if (step % 8 === 4) {
        noise({ at: at, freq: 1800, dur: 0.06, vol: 0.018 * track.drums, bus: musicBus });
      }
      if (step % 2 === 1) {
        noise({ at: at, freq: 7000, dur: 0.025, type: 'highpass', vol: 0.009 * track.drums, bus: musicBus });
      }
    }
  }

  function tick() {
    if (!ctx || !musicOn || muted) return;
    var track = TRACKS[currentTrack] || TRACKS.title;
    var sixteenth = 60 / track.bpm / 2;
    var horizon = ctx.currentTime + 0.28;
    if (nextTime < ctx.currentTime - 0.5) nextTime = ctx.currentTime + 0.03;
    while (nextTime < horizon) {
      scheduleMusicStep(track, stepIndex, nextTime);
      nextTime += sixteenth;
      stepIndex = (stepIndex + 1) % 32;
    }
  }

  function startScheduler() {
    if (timer) return;
    if (!ctx) return;
    nextTime = Math.max(nextTime, ctx.currentTime + 0.05);
    timer = setInterval(tick, 70);
    tick();
  }

  function stopScheduler() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  var AudioSys = {
    init: init,
    unlock: function () { init(); if (ctx) safeResume(); },
    play: play,
    setTrack: function (id) {
      var next = TRACKS[id] ? id : 'title';
      if (next === currentTrack && ctx) return;
      currentTrack = next;
      if (ctx) {
        stepIndex = 0;
        nextTime = ctx.currentTime + 0.08;
      }
    },
    setSettings: function (s) {
      if (!s) return;
      musicOn = !!s.music;
      sfxOn = !!s.sfx;
      updateGains();
      if (ctx) {
        if (musicOn) startScheduler();
        else stopScheduler();
      }
    },
    setMuted: function (m) {
      muted = !!m;
      updateGains();
    },
    isMuted: function () { return muted; },
    getTrack: function () { return currentTrack; }
  };

  window.AudioSys = AudioSys;
})();
