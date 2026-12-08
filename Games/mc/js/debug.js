'use strict';
// ================= DEBUG OVERLAYS =================
// A player named "debug" (Options > Player > Name) also gets /esp, /outline and the toolkit in dbg_*.js.
//   /esp mobs | items | <mob> | <block>   toggle see-through boxes     /esp off
//   /outline chunk | biome                toggle borders               /outline off
const DEBUG = (() => {
  const COMMAND_NAMES = ['esp', 'outline'];
  const isDebug = () => String(playerName).trim().toLowerCase() === 'debug';
  const allowed = name => !COMMAND_NAMES.includes(name) || isDebug();

  const MAX_BLOCKS = 1500, RANGE = 5;   // block boxes shown at once; chunks searched in each direction
  const targets = new Map();            // label -> {kind: 'mobs'|'mob'|'items'|'block', type, ids, color, lines, count}
  const outlines = { chunk: null, biome: null };
  const PALETTE = [0x4dffea, 0xffd23f, 0xff5d8f, 0x7dff5a, 0xb48bff, 0xff9d3d, 0x5aa8ff, 0xffffff];
  let colorNext = 0;

  // Overlays are drawn on their own 2D layer above the picture: thick, full-strength lines that fog, bloom and
  // anti-aliasing cannot wash out. A layer holds segments (x0,y0,z0,x1,y1,z1 relative to its origin) and their colours.
  const sheet = document.createElement('canvas'); sheet.id = 'debuglines'; document.body.appendChild(sheet);
  const pen = sheet.getContext('2d');
  const layers = new Set();
  const css = n => '#' + n.toString(16).padStart(6, '0');
  function makeLines(color) {
    const layer = { color: color === null ? null : css(color), points: [], colors: null, position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, visible: true };
    layers.add(layer);
    return layer;
  }
  function setLines(layer, points, colors) {
    layer.points = points;
    layer.colors = colors ? colors.filter((_, i) => i % 6 < 3) : null;   // one colour per segment (its first end)
  }
  function drop(layer) { layers.delete(layer); }

  const NEAR = 0.12;
  let drawn = false;
  function paint() {
    if (!layers.size || !playing || document.body.classList.contains('nohud')) { if (drawn) { pen.clearRect(0, 0, sheet.width, sheet.height); drawn = false; } return; }
    const W = innerWidth, H = innerHeight;
    if (sheet.width !== W || sheet.height !== H) { sheet.width = W; sheet.height = H; }
    pen.clearRect(0, 0, W, H); drawn = true;
    camera.updateMatrixWorld();
    const v = camera.matrixWorldInverse.elements, p = camera.projectionMatrix.elements, fx = p[0] * W / 2, fy = p[5] * H / 2;
    for (const layer of layers) {
      if (!layer.visible || !layer.points.length) continue;
      const pts = layer.points, ox = layer.position.x, oz = layer.position.z;
      const paths = new Map();
      for (let i = 0, seg = 0; i < pts.length; i += 6, seg++) {
        // into camera space (the camera looks down -z)
        let x = pts[i] + ox, y = pts[i + 1], z = pts[i + 2] + oz;
        let ax = v[0] * x + v[4] * y + v[8] * z + v[12], ay = v[1] * x + v[5] * y + v[9] * z + v[13], az = v[2] * x + v[6] * y + v[10] * z + v[14];
        x = pts[i + 3] + ox; y = pts[i + 4]; z = pts[i + 5] + oz;
        let bx = v[0] * x + v[4] * y + v[8] * z + v[12], by = v[1] * x + v[5] * y + v[9] * z + v[13], bz = v[2] * x + v[6] * y + v[10] * z + v[14];
        if (az > -NEAR && bz > -NEAR) continue;                          // wholly behind the camera
        if (az > -NEAR) { const t = (-NEAR - az) / (bz - az); ax += (bx - ax) * t; ay += (by - ay) * t; az = -NEAR; }
        if (bz > -NEAR) { const t = (-NEAR - bz) / (az - bz); bx += (ax - bx) * t; by += (ay - by) * t; bz = -NEAR; }
        const color = layer.colors ? 'rgb(' + Math.round(layer.colors[seg * 3] * 255) + ',' + Math.round(layer.colors[seg * 3 + 1] * 255) + ',' + Math.round(layer.colors[seg * 3 + 2] * 255) + ')' : layer.color;
        let path = paths.get(color);
        if (!path) paths.set(color, path = new Path2D());
        path.moveTo(W / 2 + ax / -az * fx, H / 2 - ay / -az * fy);
        path.lineTo(W / 2 + bx / -bz * fx, H / 2 - by / -bz * fy);
      }
      for (const [color, path] of paths) {
        pen.lineWidth = 3.5; pen.strokeStyle = 'rgba(0,0,0,.45)'; pen.stroke(path);
        pen.lineWidth = 1.8; pen.strokeStyle = color; pen.stroke(path);
      }
    }
  }
  const baseFrame = UIX.postFrame;
  UIX.postFrame = function () { baseFrame.apply(this, arguments); paint(); };

  const EDGES = [[0, 0, 0, 1, 0, 0], [1, 0, 0, 1, 0, 1], [1, 0, 1, 0, 0, 1], [0, 0, 1, 0, 0, 0], [0, 1, 0, 1, 1, 0], [1, 1, 0, 1, 1, 1], [1, 1, 1, 0, 1, 1], [0, 1, 1, 0, 1, 0],
    [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [1, 0, 1, 1, 1, 1], [0, 0, 1, 0, 1, 1]];
  function box(out, x0, y0, z0, x1, y1, z1) {
    for (const e of EDGES) out.push(e[0] ? x1 : x0, e[1] ? y1 : y0, e[2] ? z1 : z0, e[3] ? x1 : x0, e[4] ? y1 : y0, e[5] ? z1 : z0);
  }

  // ---------- targets ----------
  const normal = s => String(s).toLowerCase().trim().replace(/[\s-]+/g, '_');
  function parse(word) {
    if (word === 'mobs' || word === 'all') return { label: 'mobs', kind: 'mobs' };
    if (word === 'items') return { label: 'items', kind: 'items' };
    const mob = Object.keys(MOBS).find(k => k === word || normal(MOBS[k].n) === word || k + 's' === word);
    if (mob) return { label: mob, kind: 'mob', type: mob };
    // a block: match its key or display name, which also catches every orientation of that block
    const named = B.filter(b => b && (b.key === word || normal(b.n) === word));
    if (!named.length) return null;
    const names = new Set(named.map(b => b.n));
    const ids = B.filter(b => b && names.has(b.n)).map(b => b.id);
    return { label: normal(named[0].n), kind: 'block', ids };
  }

  function toggle(word) {
    const t = parse(word);
    if (!t) return null;
    job = null;   // the set of wanted blocks is changing
    if (targets.has(t.label)) { drop(targets.get(t.label).lines); targets.delete(t.label); scanT = 0; return { label: t.label, on: false }; }
    t.color = PALETTE[colorNext++ % PALETTE.length];
    t.lines = makeLines(t.color);
    t.count = 0;
    targets.set(t.label, t);
    scanT = 0;
    return { label: t.label, on: true };
  }

  // Find the wanted blocks in the loaded chunks around the player. A common block turns up about a million times, so
  // the search runs a few milliseconds per frame and holds on to only the candidates near enough to be drawn.
  const SCAN_MS = 3;
  let job = null;
  const nearest = (a, b) => a[0] - b[0];
  function trim(hit) {
    hit.list.sort(nearest);
    if (hit.list.length > MAX_BLOCKS) { hit.list.length = MAX_BLOCKS; hit.limit = hit.list[MAX_BLOCKS - 1][0]; }
  }

  function startScan() {
    const wanted = [...targets.values()].filter(t => t.kind === 'block');
    if (!wanted.length) return null;
    const owner = new Int16Array(B.length).fill(-1);
    wanted.forEach((t, i) => { for (const id of t.ids) owner[id] = i; });
    const px = player.pos.x, py = player.pos.y, pz = player.pos.z, pcx = Math.floor(px / CS), pcz = Math.floor(pz / CS);
    const queue = [];
    for (let dz = -RANGE; dz <= RANGE; dz++) for (let dx = -RANGE; dx <= RANGE; dx++) queue.push([dx * dx + dz * dz, pcx + dx, pcz + dz]);
    queue.sort(nearest);   // closest chunks first, so the cut-off distance tightens early
    return { wanted, owner, queue, next: 0, px, py, pz, dim: currentDim, hits: wanted.map(() => ({ list: [], count: 0, limit: Infinity })) };
  }

  function stepScan() {
    const { owner, queue, hits, px, py, pz } = job, until = performance.now() + SCAN_MS;
    while (job.next < queue.length && performance.now() < until) {
      const [, cx, cz] = queue[job.next++];
      const c = chunks.get(ck(cx, cz));
      if (!c) continue;
      const d = c.d, bx = c.cx * CS, bz = c.cz * CS, end = Math.min(d.length, (c.maxY + 1) * CS * CS);
      for (let i = 0; i < end; i++) {
        const t = owner[d[i]];
        if (!(t >= 0)) continue;   // not wanted, or an id with no entry in the block table
        const hit = hits[t];
        hit.count++;
        const x = bx + (i % CS), z = bz + (Math.floor(i / CS) % CS), y = Math.floor(i / (CS * CS));
        const far = (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2;
        if (far >= hit.limit) continue;
        hit.list.push([far, x, y, z]);
        if (hit.list.length >= MAX_BLOCKS * 2) trim(hit);
      }
    }
    if (job.next < queue.length) return;
    const ox = Math.floor(px), oz = Math.floor(pz);
    job.wanted.forEach((t, i) => {
      const hit = hits[i], points = [];
      trim(hit);
      for (const [, x, y, z] of hit.list) box(points, x - ox, y, z - oz, x - ox + 1, y + 1, z - oz + 1);
      t.count = hit.count;
      t.lines.position.set(ox, 0, oz);
      setLines(t.lines, points);
    });
    job = null;
    scanT = 1.2;   // rest between searches is counted from the end of one, however long it took
    readout();
  }

  function drawMoving() {
    for (const t of targets.values()) {
      if (t.kind === 'block') continue;
      const points = [], ox = Math.floor(player.pos.x), oz = Math.floor(player.pos.z);
      let n = 0;
      if (t.kind === 'items') {
        for (const e of droppedItems) { box(points, e.pos.x - ox - 0.18, e.pos.y, e.pos.z - oz - 0.18, e.pos.x - ox + 0.18, e.pos.y + 0.36, e.pos.z - oz + 0.18); n++; }
      } else {
        for (const m of mobs) {
          if (t.kind === 'mob' && m.type !== t.type) continue;
          const w = m.def.hw, x = m.pos.x - ox, z = m.pos.z - oz;
          box(points, x - w, m.pos.y, z - w, x + w, m.pos.y + m.def.h, z + w);
          n++;
        }
      }
      t.count = n;
      t.lines.position.set(ox, 0, oz);
      setLines(t.lines, points);
    }
  }

  // ---------- chunk and biome borders ----------
  function drawChunks() {
    const lines = outlines.chunk, pcx = Math.floor(player.pos.x / CS), pcz = Math.floor(player.pos.z / CS), R = 3;
    const ox = pcx * CS, oz = pcz * CS, points = [], colors = [];
    const seg = (a, b, c, d, e, f, color) => { points.push(a, b, c, d, e, f); colors.push(...color, ...color); };
    const mine = [1, 0.85, 0.1], other = [0.25, 0.55, 0.85];
    for (let i = -R; i <= R + 1; i++) for (let k = -R; k <= R + 1; k++) {
      const here = (i === 0 || i === 1) && (k === 0 || k === 1);
      seg(i * CS, 0, k * CS, i * CS, CH, k * CS, here ? mine : other);
    }
    for (let y = 0; y <= CH; y += 4) {      // finer rungs around the chunk you stand in
      const c = y % 16 === 0 ? mine : [0.6, 0.5, 0.12];
      seg(0, y, 0, CS, y, 0, c); seg(CS, y, 0, CS, y, CS, c); seg(CS, y, CS, 0, y, CS, c); seg(0, y, CS, 0, y, 0, c);
    }
    lines.position.set(ox, 0, oz);
    setLines(lines, points, colors);
  }

  const BIOME_COLORS = {
    plains: [0.55, 0.9, 0.3], meadow: [0.75, 1, 0.45], forest: [0.1, 0.7, 0.2], birch_forest: [0.8, 0.9, 0.6], taiga: [0.2, 0.75, 0.65], snow: [0.95, 0.97, 1], desert: [1, 0.82, 0.3],
    beach: [1, 0.92, 0.6], ocean: [0.2, 0.4, 1], river: [0.3, 0.65, 1], frozen_ocean: [0.65, 0.85, 1], mountain: [0.7, 0.7, 0.75], swamp: [0.55, 0.45, 0.8], cherry: [1, 0.55, 0.75],
  };
  function drawBiomes() {
    const STEP = 4, R = 20, ox = Math.floor(player.pos.x / STEP) * STEP, oz = Math.floor(player.pos.z / STEP) * STEP;
    const grid = [];
    for (let i = -R; i <= R; i++) { grid[i + R] = []; for (let k = -R; k <= R; k++) grid[i + R][k + R] = surface(ox + i * STEP + 2, oz + k * STEP + 2); }
    const points = [], colors = [];
    const edge = (x0, z0, x1, z1, a, b) => {
      const y = Math.max(a.h, b.h, SEA) + 1.3, ca = BIOME_COLORS[a.b] || [1, 0.3, 0.9], cb = BIOME_COLORS[b.b] || [1, 0.3, 0.9];
      // two rails, each in the colour of the biome on its side, joined by posts
      points.push(x0, y, z0, x1, y, z1); colors.push(...ca, ...ca);
      points.push(x0, y + 2, z0, x1, y + 2, z1); colors.push(...cb, ...cb);
      points.push(x0, y - 1, z0, x0, y + 3, z0); colors.push(...ca, ...cb);
    };
    for (let i = 0; i < 2 * R; i++) for (let k = 0; k < 2 * R; k++) {
      const here = grid[i][k], east = grid[i + 1][k], south = grid[i][k + 1];
      const x = (i - R) * STEP, z = (k - R) * STEP;
      if (here.b !== east.b) edge(x + STEP, z, x + STEP, z + STEP, here, east);
      if (here.b !== south.b) edge(x, z + STEP, x + STEP, z + STEP, here, south);
    }
    outlines.biome.position.set(ox, 0, oz);
    setLines(outlines.biome, points, colors);
    return points.length / 6;
  }

  function setOutline(kind, on) {
    if (on && !outlines[kind]) { outlines[kind] = makeLines(null); scanT = 0; borderKey = ''; }
    else if (!on && outlines[kind]) { drop(outlines[kind]); outlines[kind] = null; }
  }

  function clearAll() {
    for (const t of targets.values()) drop(t.lines);
    targets.clear();
    job = null;
    setOutline('chunk', false); setOutline('biome', false);
    hud.style.display = 'none';
  }

  // ---------- readout ----------
  const hud = document.createElement('div'); hud.id = 'debughud'; document.body.appendChild(hud);
  function readout() {
    const rows = [];
    for (const t of targets.values()) rows.push('ESP ' + t.label + ': ' + t.count + (t.kind === 'block' && t.count > MAX_BLOCKS ? ' (nearest ' + MAX_BLOCKS + ' shown)' : ''));
    if (outlines.chunk) { const cx = Math.floor(player.pos.x / CS), cz = Math.floor(player.pos.z / CS); rows.push('Chunk ' + cx + ', ' + cz + '  (inside ' + (Math.floor(player.pos.x) - cx * CS) + ', ' + (Math.floor(player.pos.z) - cz * CS) + ')'); }
    if (outlines.biome) rows.push('Biome: ' + (currentDim ? 'overworld only' : surface(Math.floor(player.pos.x), Math.floor(player.pos.z)).b.replace(/_/g, ' ')));
    hud.textContent = rows.join('\n');
    hud.style.display = rows.length && !document.body.classList.contains('nohud') ? 'block' : 'none';
  }

  let scanT = 0, borderKey = '';
  function update(dt) {
    if (!targets.size && !outlines.chunk && !outlines.biome) { hud.style.display = 'none'; return; }
    if (!isDebug()) { clearAll(); return; }          // renamed: the tools go away
    drawMoving();
    scanT -= dt || 0.016;   // dt is 0 while the world is frozen, but you can still move, so keep rescanning
    const key = Math.floor(player.pos.x / 8) + ',' + Math.floor(player.pos.z / 8) + ',' + currentDim;
    if (job && job.dim !== currentDim) { job = null; scanT = 0; }
    if (scanT <= 0 && !job) { scanT = 1.2; job = startScan(); readout(); }
    if (job) stepScan();
    if (key !== borderKey) {
      borderKey = key;
      if (outlines.chunk) drawChunks();
      if (outlines.biome) { outlines.biome.visible = !currentDim; if (!currentDim) drawBiomes(); }
    }
  }

  // ---------- commands ----------
  COMMANDS.esp = args => {
    if (!isDebug()) return chat('§cUnknown command. Type /help for help.');
    if (!args.length) return chat(targets.size ? '§eESP on: §a' + [...targets.keys()].join(', ') + '  §7(/esp off clears)' : '§e/esp mobs | items | <mob> | <block>  §7(repeat to switch off)');
    const word = normal(args.join(' '));
    if (word === 'off' || word === 'clear') { for (const t of targets.values()) drop(t.lines); targets.clear(); job = null; readout(); return chat('§7ESP cleared'); }
    const result = toggle(word);
    if (!result) return chat('§cNo mob or block called "' + args.join(' ') + '"');
    chat(result.on ? '§aESP on: ' + result.label : '§7ESP off: ' + result.label);
  };
  COMMANDS.outline = args => {
    if (!isDebug()) return chat('§cUnknown command. Type /help for help.');
    const what = String(args[0] || '').toLowerCase().replace(/s$/, '');
    if (what === 'off') { setOutline('chunk', false); setOutline('biome', false); return chat('§7Outlines off'); }
    if (what !== 'chunk' && what !== 'biome') return chat('§e/outline chunk | biome | off');
    setOutline(what, !outlines[what]);
    chat(outlines[what] ? '§a' + what[0].toUpperCase() + what.slice(1) + ' outlines on' : '§7' + what[0].toUpperCase() + what.slice(1) + ' outlines off');
  };

  const baseParticles = updateParticles;
  updateParticles = function (dt) { baseParticles(dt); update(dt); };
  const baseClear = clearWorldObjects;
  clearWorldObjects = function () { clearAll(); baseClear(); };

  const words = name => name === 'esp' ? ['mobs', 'items', 'off', ...Object.keys(MOBS), ...new Set(B.filter(Boolean).map(b => normal(b.n)))] : ['chunk', 'biome', 'off'];
  return { allowed, isDebug, words, targets, outlines, names: COMMAND_NAMES };
})();
