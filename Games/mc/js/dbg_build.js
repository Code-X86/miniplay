'use strict';
// ================= DEBUG TOOLKIT: building =================
(() => {
  const { add, toggle, hooks, say, note, warn, num } = DBG;
  const P = () => player.pos;
  const LIMIT = 200000;
  const id = (...names) => { for (const n of names) if (BL[n] !== undefined) return BL[n]; return BL.stone; };
  const blockId = word => {
    const w = String(word || '').toLowerCase();
    if (w === 'air') return 0;
    if (BL[w] !== undefined) return BL[w];
    const d = w && findItem(w);
    return d && isBlockId(d.id) ? d.id : null;
  };
  const blockWords = () => ['air', ...new Set(B.filter(Boolean).map(b => b.key))];

  // ---------- recording changes for undo ----------
  const undo = [], redo = [];
  let rec = null;
  const baseSet = setBlock;
  setBlock = function (x, y, z, v, quiet) {
    if (!rec) return baseSet(x, y, z, v, quiet);
    const old = getBlock(x, y, z), c = baseSet(x, y, z, v, quiet);
    if (c) rec.push([x, y, z, old, v]);
    return c;
  };
  const touched = new Set();
  function put(x, y, z, v) {
    const c = setBlock(x, y, z, v, true);
    if (!c) return;
    touched.add(c);
    const lx = x & 15, lz = z & 15;   // an edge block also changes the neighbouring chunk's faces
    for (const [need, ox, oz] of [[lx === 0, -1, 0], [lx === 15, 1, 0], [lz === 0, 0, -1], [lz === 15, 0, 1]]) { const n = need && chunks.get(ck(c.cx + ox, c.cz + oz)); if (n) touched.add(n); }
  }
  function flush() { for (const c of touched) { computeLights(c); c.dirty = true; } touched.clear(); }
  function record(label, fn) {
    if (rec) return fn();
    rec = [];
    try { fn(); } finally {
      const changes = rec; rec = null; flush();
      if (changes.length) { undo.push({ label, changes, dim: currentDim }); if (undo.length > 25) undo.shift(); redo.length = 0; }
    }
  }
  // the built-in editing commands can be undone too
  for (const name of ['fill', 'setblock', 'clone']) {
    const base = COMMANDS[name];
    if (base) COMMANDS[name] = a => { if (!DBG.on()) return base(a); record('/' + name, () => base(a)); };
  }
  function replay(from, to, back) {
    const step = from[from.length - 1];
    if (!step) return warn('Nothing to ' + (back ? 'undo' : 'redo'));
    if (step.dim !== currentDim) return warn('That change was made in another dimension');
    from.pop(); to.push(step);
    const list = back ? step.changes.slice().reverse() : step.changes;
    for (const [x, y, z, old, v] of list) put(x, y, z, back ? old : v);
    flush();
    say((back ? 'Undid ' : 'Redid ') + step.label + ' (' + step.changes.length + ' blocks)');
  }
  add('undo', { group: 'Building', desc: 'Undo the last building change (chest contents are not restored)', run: () => replay(undo, redo, true) });
  add('redo', { group: 'Building', desc: 'Redo it', run: () => replay(redo, undo, false) });

  // ---------- selection ----------
  let wand = false, a = null, b = null;
  const target = () => { const h = raycast(80); return h ? [h.x, h.y, h.z] : [Math.floor(P().x), Math.floor(P().y), Math.floor(P().z)]; };
  const setPoint = (which, at) => { if (which === 1) a = at; else b = at; note('Corner ' + which + ': ' + at.join(' ') + (a && b ? '  (' + volume() + ' blocks)' : '')); };
  const bounds = () => a && b && [a.map((v, i) => Math.min(v, b[i])), a.map((v, i) => Math.max(v, b[i]))];
  const volume = () => { const [lo, hi] = bounds(); return (hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1); };
  function selection() {
    if (!a || !b) { warn('Select two corners first (/wand, or /pos1 and /pos2)'); return null; }
    if (volume() > LIMIT) { warn('Selection is too big (' + volume() + ' blocks, limit ' + LIMIT + ')'); return null; }
    return bounds();
  }
  const each = ([lo, hi], fn) => { for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) fn(x, y, z); };
  toggle('wand', 'Building', 'Wand: left and right click set two corners', () => wand, v => { wand = v; });
  addEventListener('mousedown', e => {
    if (!wand || !locked || !DBG.on() || (e.button !== 0 && e.button !== 2)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    setPoint(e.button === 0 ? 1 : 2, target());
  }, true);
  add('pos1', { group: 'Building', desc: 'Set the first corner at the block you look at', run: () => setPoint(1, target()) });
  add('pos2', { group: 'Building', desc: 'Set the second corner', run: () => setPoint(2, target()) });
  const outline = (pen, project) => {
    const [lo, hi] = a && b ? bounds() : [a || b, a || b];
    const c = (i, j, k) => project(i ? hi[0] + 1 : lo[0], j ? hi[1] + 1 : lo[1], k ? hi[2] + 1 : lo[2]);
    pen.strokeStyle = '#ff9d3d'; pen.lineWidth = 2; pen.beginPath();
    for (const [p, q] of [[[0, 0, 0], [1, 0, 0]], [[1, 0, 0], [1, 0, 1]], [[1, 0, 1], [0, 0, 1]], [[0, 0, 1], [0, 0, 0]], [[0, 1, 0], [1, 1, 0]], [[1, 1, 0], [1, 1, 1]], [[1, 1, 1], [0, 1, 1]], [[0, 1, 1], [0, 1, 0]], [[0, 0, 0], [0, 1, 0]], [[1, 0, 0], [1, 1, 0]], [[1, 0, 1], [1, 1, 1]], [[0, 0, 1], [0, 1, 1]]]) {
      const s = c(...p), t = c(...q); if (s && t) { pen.moveTo(s[0], s[1]); pen.lineTo(t[0], t[1]); }
    }
    pen.stroke();
  };
  outline.active = () => !!(a || b);
  hooks.draw.push(outline);

  // ---------- copy, paste, rotate ----------
  let clip = null;   // blocks relative to where you stood
  add('copy', { group: 'Building', desc: 'Copy the selection', run: () => {
    const s = selection(); if (!s) return;
    const o = [Math.floor(P().x), Math.floor(P().y), Math.floor(P().z)];
    clip = []; each(s, (x, y, z) => clip.push([x - o[0], y - o[1], z - o[2], getBlock(x, y, z)]));
    say('Copied ' + clip.length + ' blocks');
  } });
  add('rotate', { group: 'Building', desc: 'Turn the copy a quarter turn (stairs keep their facing)', run: () => { if (!clip) return warn('Nothing copied'); clip = clip.map(([x, y, z, v]) => [-z, y, x, v]); say('Rotated'); } });
  add('paste', { group: 'Building', desc: 'Paste the copy where you stand', run: () => {
    if (!clip) return warn('Nothing copied');
    const o = [Math.floor(P().x), Math.floor(P().y), Math.floor(P().z)];
    record('paste', () => { for (const [x, y, z, v] of clip) put(o[0] + x, o[1] + y, o[2] + z, v); });
    say('Pasted');
  } });

  // ---------- shapes ----------
  add('sphere', { group: 'Building', desc: 'Sphere where you look', usage: '<block> [radius] [hollow]', ask: true, example: 'glass 6 hollow', words: blockWords, run: x => {
    const v = blockId(x[0]); if (v === null) return warn('No block called ' + x[0]);
    const r = Math.round(num(x[1], 5, 1, 30)), hollow = x[2] === 'hollow', [cx, cy, cz] = target();
    record('sphere', () => { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) { const d = Math.hypot(i, j, k); if (d <= r + 0.3 && (!hollow || d > r - 0.8)) put(cx + i, cy + j, cz + k, v); } });
    say('Sphere built');
  } });
  add('walls', { group: 'Building', desc: 'Walls around the selection', usage: '<block>', ask: true, example: 'bricks', words: blockWords, run: x => {
    const v = blockId(x[0]); if (v === null) return warn('No block called ' + x[0]);
    const s = selection(); if (!s) return;
    const [lo, hi] = s;
    record('walls', () => each(s, (i, j, k) => { if (i === lo[0] || i === hi[0] || k === lo[2] || k === hi[2]) put(i, j, k, v); }));
    say('Walls built');
  } });
  add('replace', { group: 'Building', desc: 'Swap one block for another in the selection', usage: '<from> <to>', ask: true, example: 'stone glass', words: blockWords, run: x => {
    const from = blockId(x[0]), to = blockId(x[1]);
    if (from === null || to === null) return warn('Usage: /replace <from> <to>');
    const s = selection(); if (!s) return;
    let n = 0;
    record('replace', () => each(s, (i, j, k) => { if (getBlock(i, j, k) === from) { put(i, j, k, to); n++; } }));
    say('Replaced ' + n);
  } });

  // ---------- ready-made structures ----------
  const fill = (x0, y0, z0, x1, y1, z1, v) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) put(x, y, z, v); };
  const shell = (x0, y0, z0, x1, y1, z1, v) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) put(x, y, z, x === x0 || x === x1 || z === z0 || z === z1 ? v : 0); };
  const BUILD = {
    house(x, y, z) {
      const plank = id('planks', 'oak_planks'), log = id('log', 'oak_log'), glass = id('glass');
      fill(x - 3, y - 1, z - 3, x + 3, y - 1, z + 3, id('cobblestone'));
      shell(x - 3, y, z - 3, x + 3, y + 3, z + 3, plank);
      for (const [i, k] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) fill(x + i, y, z + k, x + i, y + 3, z + k, log);
      for (const [i, k] of [[-3, 0], [3, 0], [0, -3]]) put(x + i, y + 1, z + k, glass);
      fill(x, y, z + 3, x, y + 1, z + 3, 0);
      for (let step = 0; step < 4; step++) fill(x - 4 + step, y + 4 + step, z - 4 + step, x + 4 - step, y + 4 + step, z + 4 - step, log);
      put(x - 2, y, z - 2, id('torch'));
    },
    tower(x, y, z) {
      const brick = id('stone_bricks', 'cobblestone');
      fill(x - 2, y - 1, z - 2, x + 2, y - 1, z + 2, brick);
      shell(x - 2, y, z - 2, x + 2, y + 13, z + 2, brick);
      fill(x, y, z + 2, x, y + 1, z + 2, 0);
      for (let j = 3; j < 13; j += 4) for (const [i, k] of [[-2, 0], [2, 0], [0, -2]]) put(x + i, y + j, z + k, id('glass'));
      fill(x - 3, y + 14, z - 3, x + 3, y + 14, z + 3, brick);
      for (let i = -3; i <= 3; i += 2) for (const [dx, dz] of [[i, -3], [i, 3], [-3, i], [3, i]]) put(x + dx, y + 15, z + dz, brick);
    },
    pyramid(x, y, z) { for (let r = 7; r >= 0; r--) fill(x - r, y + 7 - r, z - r, x + r, y + 7 - r, z + r, id('sandstone', 'sand')); },
    well(x, y, z) {
      const stone = id('cobblestone');
      shell(x - 2, y, z - 2, x + 2, y, z + 2, stone);
      fill(x - 1, y - 3, z - 1, x + 1, y - 1, z + 1, id('water'));
      for (const [i, k] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) fill(x + i, y + 1, z + k, x + i, y + 3, z + k, id('log', 'oak_log'));
      fill(x - 2, y + 4, z - 2, x + 2, y + 4, z + 2, id('planks', 'oak_planks'));
    },
    village(x, y, z) {
      BUILD.well(x, y, z);
      for (const [i, k] of [[-14, -12], [14, -12], [-14, 12], [14, 12]]) BUILD.house(x + i, ground(x + i, z + k, y), z + k);
    },
  };
  function ground(x, z, y) {
    for (let k = 12; k >= -20; k--) if (isSolid(getBlock(x, y + k - 1, z)) && !isSolid(getBlock(x, y + k, z))) return y + k;
    return y;
  }
  add('place', { group: 'Building', desc: 'Drop a ready-made structure', usage: 'house|tower|pyramid|well|village', ask: true, example: 'house', words: () => Object.keys(BUILD), run: x => {
    if (!Object.prototype.hasOwnProperty.call(BUILD, x[0] || '')) return warn('Choose: ' + Object.keys(BUILD).join(', '));
    const h = raycast(40), d = lookDir(), flat = Math.hypot(d.x, d.z) || 1;
    const far = x[0] === 'village' ? 20 : 9;
    const bx = h && h.t > far ? h.x : Math.floor(P().x + d.x / flat * far), bz = h && h.t > far ? h.z : Math.floor(P().z + d.z / flat * far);
    record(x[0], () => BUILD[x[0]](bx, ground(bx, bz, Math.floor(P().y)), bz));
    say('Built a ' + x[0]);
  } });

  hooks.reset.push(() => { wand = false; a = b = null; clip = null; undo.length = redo.length = 0; });
})();
