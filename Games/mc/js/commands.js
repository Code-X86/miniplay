// BlockCraft chat commands (extends COMMANDS from inventory.js; loaded after dimension.js / decor.js). Every command is
// open to every player; js/debug.js adds a few for a player named "debug". Also: /help listing + Tab completion.
(() => {
  if (typeof COMMANDS !== 'object') return;
  const own = k => Object.prototype.hasOwnProperty.call(COMMANDS, k);
  const P = () => player.pos;
  const fmt = v => (Math.round(v * 10) / 10).toString();
  // coordinates: numbers, ~relative, ^local (^left ^up ^forward)
  function coords(a, i, base = [P().x, P().y, P().z], blockAlign = false) {
    const s = a.slice(i, i + 3); if (s.length < 3) return null;
    if (s.every(v => /^\^/.test(v))) {
      const [l, u, f] = s.map(v => parseFloat(v.slice(1)) || 0), y = player.yaw, sy = Math.sin(y), cy = Math.cos(y);
      return [base[0] - sy * f - cy * l, base[1] + u, base[2] - cy * f + sy * l];
    }
    const out = s.map((v, k) => v.startsWith('~') ? base[k] + (parseFloat(v.slice(1)) || 0) : parseFloat(v));
    if (out.some(v => !Number.isFinite(v))) return null;
    return blockAlign ? out.map(Math.floor) : out;
  }
  function blockArg(name) {
    if (!name) return null;
    const k = name.toLowerCase().replace(/^minecraft:/, '');
    if (k === 'air' || k === '0') return 0;
    if (BL[k] !== undefined) return BL[k];
    const d = findItem(k); return d && isBlockId(d.id) ? d.id : null;
  }
  function teleport(x, y, z, msg) {
    player.back = [P().x, P().y, P().z, currentDim | 0];
    if (typeof ensureArea === 'function') try { ensureArea(x, z, 3); } catch (e) {}
    P().set(x, y, z); player.vel.set(0, 0, 0); player.fallStart = null;
    if (msg) chat(msg);
  }
  const BIOMES = ['plains', 'meadow', 'forest', 'birch_forest', 'cherry', 'taiga', 'snow', 'mountain', 'desert', 'swamp', 'beach', 'river', 'ocean', 'frozen_ocean'];
  // must mirror placeStructures() / placeGeodes() in world.js
  const STRUCTS = ['cabin', 'well', 'ruins', 'lighthouse', 'pyramid', 'geode'];
  function structureIn(ncx, ncz) {
    if (hash2(ncx, ncz, SEED + 1700) <= 0.05) {
      const ox = ncx * CS + 5 + ((hash2(ncx, ncz, SEED + 1701) * 6) | 0), oz = ncz * CS + 5 + ((hash2(ncx, ncz, SEED + 1702) * 6) | 0);
      const s = surface(ox, oz), b = s.b, h = s.h, v = hash2(ncx, ncz, SEED + 1703);
      if (!(h <= SEA || h > CH - 30 || ravineAt(ox, oz) > 0)) {
        let type = null, r = 3;
        if (b === 'desert') { type = 'pyramid'; r = 6; }
        else if (b === 'beach') type = 'lighthouse';
        else if (b === 'plains' || b === 'meadow' || b === 'forest' || b === 'birch_forest' || b === 'cherry') type = v < 0.6 ? 'cabin' : 'well';
        else if (b === 'taiga' || b === 'mountain' || b === 'snow' || b === 'swamp') type = 'ruins';
        if (type) {
          let lo = h, hi = h;
          for (const [ax, az] of [[-r, -r], [r, -r], [-r, r], [r, r]]) { const hh = heightAt(ox + ax, oz + az); lo = Math.min(lo, hh); hi = Math.max(hi, hh); }
          if (!(hi - lo > 4 || lo < SEA - 1)) return { type, x: ox, y: h, z: oz };
        }
      }
    }
    return null;
  }
  function geodeIn(ncx, ncz) {
    if (hash2(ncx, ncz, SEED + 1500) > 0.04) return null;
    const ox = ncx * CS + 4 + ((hash2(ncx, ncz, SEED + 1501) * 8) | 0), oz = ncz * CS + 4 + ((hash2(ncx, ncz, SEED + 1502) * 8) | 0);
    const oy = 12 + ((hash2(ncx, ncz, SEED + 1503) * 26) | 0), R = 4.2 + hash2(ncx, ncz, SEED + 1504) * 1.6;
    return surface(ox, oz).h < oy + R + 5 ? null : { type: 'geode', x: ox, y: oy, z: oz };
  }
  // nearest by expanding square rings of chunks
  function locateStructure(type, maxR = 160) {
    const cx = Math.floor(P().x / CS), cz = Math.floor(P().z / CS);
    let best = null, bestD = Infinity;
    for (let r = 0; r <= maxR; r++) {
      if (best && (r - 1) * CS > Math.sqrt(bestD)) break;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const s = type === 'geode' ? geodeIn(cx + dx, cz + dz) : structureIn(cx + dx, cz + dz);
        if (!s || (type !== 'any' && s.type !== type)) continue;
        const d = (s.x - P().x) ** 2 + (s.z - P().z) ** 2; if (d < bestD) { bestD = d; best = s; }
      }
    }
    return best;
  }
  function locateBiome(b, maxR = 4000) {
    const px = Math.floor(P().x), pz = Math.floor(P().z);
    if (surface(px, pz).b === b) return [px, pz];
    for (let r = 16; r <= maxR; r += 16) {
      const n = Math.max(8, Math.round(2 * Math.PI * r / 16));
      let best = null;
      for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, x = Math.round(px + Math.cos(a) * r), z = Math.round(pz + Math.sin(a) * r); if (surface(x, z).b === b) { best = [x, z]; break; } }
      if (best) return best;
    }
    return null;
  }
  const dist = (x, z) => Math.round(Math.hypot(x - P().x, z - P().z));
  const overworldOnly = () => { if (currentDim) { chat('§cOnly works in the Overworld.'); return true; } return false; };

  // ---------------- commands ----------------
  const C = {};
  C.locate = a => {
    if (overworldOnly()) return;
    let k = (a[0] || '').toLowerCase().replace(/^minecraft:/, '');
    if (k === 'structure') k = (a[1] || '').toLowerCase();
    if (k === 'biome') return C.locatebiome(a.slice(1));
    if (!k) return chat('§cUsage: /locate <' + STRUCTS.join('|') + '>  or  /locate biome <name>');
    if (/^village/.test(k) && typeof VILLAGES !== 'undefined') return VILLAGES.locate();
    if (/^village/.test(k)) return chat('§eVillages do not generate in this world (villagers wander in on their own). Try /locate cabin, /locate well or /locate biome plains.');
    if (k === 'house') k = 'cabin'; if (k === 'temple' || k === 'desert_pyramid') k = 'pyramid'; if (k === 'ruin') k = 'ruins';
    if (!STRUCTS.includes(k)) { if (BIOMES.includes(k)) return C.locatebiome([k]); return chat('§cUnknown structure. Structures here: ' + STRUCTS.join(', ') + '  (biomes: /locate biome <name>)'); }
    const s = locateStructure(k);
    if (!s) return chat('§cNo ' + k + ' found nearby.');
    chat(`§7The nearest §a${k}§7 is at §a${s.x} ${k === 'geode' ? s.y : '~'} ${s.z}§7 (${dist(s.x, s.z)} blocks away)`);
  };
  C.locatebiome = a => {
    if (overworldOnly()) return;
    let k = (a[0] || '').toLowerCase().replace(/^minecraft:/, '');
    k = { cherry_grove: 'cherry', snowy_plains: 'snow', snowy: 'snow', mountains: 'mountain', birch: 'birch_forest', deep_ocean: 'ocean', frozen: 'frozen_ocean' }[k] || k;
    if (!BIOMES.includes(k)) return chat('§cUsage: /locatebiome <' + BIOMES.join('|') + '>');
    const r = locateBiome(k);
    if (!r) return chat('§cNo ' + k + ' biome within 4000 blocks.');
    chat(`§7The nearest §a${k.replace(/_/g, ' ')}§7 is at §a${r[0]} ~ ${r[1]}§7 (${dist(r[0], r[1])} blocks away)`);
  };
  C.list = () => chat('§7Players: ' + playerName);
  C.biome = () => { try { chat('§7Biome: §a' + (currentDim ? ['', 'nether', 'end'][currentDim] : surface(Math.floor(P().x), Math.floor(P().z)).b.replace(/_/g, ' '))); } catch (e) { chat('§cUnknown'); } };
  C.tp = a => {
    if (!a.length) return chat('§cUsage: /tp <x> <y> <z> [yaw] [pitch]  (~ relative, ^ local)');
    const c = coords(a, 0); if (!c) return chat('§cUsage: /tp <x> <y> <z> [yaw] [pitch]');
    teleport(c[0], c[1], c[2]);
    if (a[3] !== undefined && Number.isFinite(parseFloat(a[3]))) player.yaw = -parseFloat(a[3]) * Math.PI / 180;
    if (a[4] !== undefined && Number.isFinite(parseFloat(a[4]))) player.pitch = Math.max(-1.55, Math.min(1.55, -parseFloat(a[4]) * Math.PI / 180));
    chat(`§7Teleported to ${fmt(c[0])}, ${fmt(c[1])}, ${fmt(c[2])}`);
  };
  C.teleport = a => COMMANDS.tp(a);
  C.top = () => { const x = Math.floor(P().x), z = Math.floor(P().z); let y = CH - 1; while (y > 0 && !getBlock(x, y, z)) y--; teleport(P().x, y + 1.01, P().z, '§7Teleported to the top'); };
  C.time = a => {
    const NAMED = { day: 0.02, noon: 0.25, sunset: 0.48, night: 0.55, midnight: 0.75, sunrise: 0.98 };
    const toT = v => v in NAMED ? NAMED[v] : /^\d+(\.\d+)?t?$/.test(v) ? (parseFloat(v) / 24000) : /^\d+(\.\d+)?d$/.test(v) ? parseFloat(v) : NaN;   // ticks (24000 = 1 day) or Nd
    const op = (a[0] || '').toLowerCase();
    if (op === 'query' || !op) {
      const mins = Math.floor(((time * 24 + 6) % 24) * 60);
      return chat(`§7Time: §a${String(mins / 60 | 0).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}§7 (${Math.round(time * 24000)} ticks), day ${(world && world.day) || 1}`);
    }
    if (op === 'set' || op === 'add') {
      const v = toT((a[1] || '').toLowerCase()); if (!Number.isFinite(v)) return chat('§cUsage: /time set <day|noon|sunset|night|midnight|sunrise|ticks>  ·  /time add <ticks>  ·  /time query');
      time = ((((op === 'add' ? time + v : v) % 1) + 1) % 1);
      return chat(op === 'add' ? '§7Added ' + Math.round(v * 24000) + ' ticks' : '§7Set the time');
    }
    if (op in NAMED) return C.time(['set', op]);
    chat('§cUsage: /time <set|add|query> ...');
  };
  C.day = () => COMMANDS.time(['set', 'day']); C.night = () => COMMANDS.time(['set', 'night']);
  C.weather = (() => { const base = COMMANDS.weather; return a => { base(a); const d = parseFloat(a[1]); if (Number.isFinite(d) && d > 0 && typeof WEATHER === 'object') WEATHER.timer = d; }; })();
  C.gamemode = a => {
    const v = (a[0] || '').toLowerCase();
    const m = { survival: 'survival', s: 'survival', 0: 'survival', creative: 'creative', c: 'creative', 1: 'creative' }[v];
    if (!m) return chat('§cUsage: /gamemode <survival|creative>  (now ' + world.mode + ')');
    setGameMode(m); chat('§7Set own game mode to ' + m);
  };
  C.gm = a => COMMANDS.gamemode(a);
  C.give = a => {
    if (!a[0]) return chat('§cUsage: /give <item> [count]');
    let i = 0; if (a.length > 1 && !findItem(a[0]) && findItem(a[1])) i = 1;   // /give <me|player> <item> [count]
    const d = findItem(a[i]); if (!d) return chat('§cUnknown item: ' + a[i]);
    const n = Math.max(1, Math.min(64 * 36, parseInt(a[i + 1]) || 1));
    const left = addItem(d.id, n); if (left) dropItem(stack(d.id, left), P().x, P().y + 1, P().z);
    hudDirty = true; chat(`§7Gave ${n} [${d.n}] to ${playerName}`);
  };
  C.clear = a => {
    if (!a[0]) { inv.slots.fill(null); hudDirty = true; return chat('§7Cleared inventory'); }
    const d = findItem(a[0]); if (!d) return chat('§cUnknown item: ' + a[0]);
    let max = a[1] !== undefined ? Math.max(0, parseInt(a[1]) || 0) : Infinity, n = 0;
    for (let i = 0; i < inv.slots.length && max > 0; i++) { const s = inv.slots[i]; if (!s || s.id !== d.id) continue; const t = Math.min(s.count, max); s.count -= t; max -= t; n += t; if (s.count <= 0) inv.slots[i] = null; }
    hudDirty = true; chat(`§7Removed ${n} [${d.n}]`);
  };
  C.kill = a => {
    const t = (a[0] || '').toLowerCase();
    if (!t || t === '@s' || t === 'me' || t === String(playerName).toLowerCase()) { player.health = 0; return die('was killed by /kill'); }
    const sel = t === '@e' || t === 'all' || t === 'mobs' ? () => true : t === 'hostile' ? m => m.def.hostile : t === 'passive' ? m => !m.def.hostile : MOBS[t.replace(/s$/, '')] ? m => m.type === t.replace(/s$/, '') : null;
    if (!sel) return chat('§cUsage: /kill [me|mobs|hostile|passive|<mob>]');
    const list = mobs.filter(sel); list.forEach(removeMob); chat(`§7Killed ${list.length} mob${list.length === 1 ? '' : 's'}`);
  };
  C.summon = a => {
    const t = (a[0] || '').toLowerCase().replace(/^minecraft:/, '');
    if (!Object.prototype.hasOwnProperty.call(MOBS, t)) return chat('§cUsage: /summon <mob> [x y z] [count]  mobs: ' + Object.keys(MOBS).join(', '));
    const d = lookDir(); let pos = a.length >= 4 ? coords(a, 1) : null;
    if (a.length >= 4 && !pos) return chat('§cBad coordinates');
    if (!pos) pos = [P().x + d.x * 3, P().y + 0.5, P().z + d.z * 3];
    const n = Math.max(1, Math.min(20, parseInt(a[4] ?? (a.length === 2 ? a[1] : 1)) || 1));
    for (let i = 0; i < n; i++) spawnMob(t, pos[0] + (i ? Math.random() - 0.5 : 0), pos[1], pos[2] + (i ? Math.random() - 0.5 : 0));
    chat(`§7Summoned ${n > 1 ? n + ' x ' : 'new '}${MOBS[t].n}`);
  };
  C.spawnpoint = a => {
    const c = a.length >= 3 ? coords(a, 0) : [P().x, P().y, P().z]; if (!c) return chat('§cUsage: /spawnpoint [x y z]');
    if (currentDim) return chat('§cSpawn points can only be set in the Overworld.');
    player.spawn = [Math.floor(c[0]) + 0.5, c[1], Math.floor(c[2]) + 0.5]; saveWorld();
    chat(`§7Set your spawn point to ${player.spawn.map(fmt).join(', ')}`);
  };
  C.setworldspawn = a => {
    const c = a.length >= 3 ? coords(a, 0) : [P().x, P().y, P().z]; if (!c) return chat('§cUsage: /setworldspawn [x y z]');
    if (currentDim) return chat('§cThe world spawn must be in the Overworld.');
    world.spawnPoint = [Math.floor(c[0]) + 0.5, c[1], Math.floor(c[2]) + 0.5]; player.spawn = world.spawnPoint.slice(); saveWorld();
    chat(`§7Set the world spawn point to ${world.spawnPoint.map(fmt).join(', ')}`);
  };
  const MAX_VOL = 32768;
  function region(a, i) {
    const p1 = coords(a, i, undefined, true), p2 = coords(a, i + 3, undefined, true); if (!p1 || !p2) return null;
    const lo = [0, 1, 2].map(k => Math.min(p1[k], p2[k])), hi = [0, 1, 2].map(k => Math.max(p1[k], p2[k]));
    lo[1] = Math.max(0, lo[1]); hi[1] = Math.min(CH - 1, hi[1]);
    return { lo, hi, vol: (hi[0] - lo[0] + 1) * Math.max(0, hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) };
  }
  function blockOk(id) { return id === 0 || (id > 0 && B[id]); }
  C.fill = a => {
    const R = region(a, 0), id = blockArg(a[6]);
    if (!R || id === null || !blockOk(id)) return chat('§cUsage: /fill <x1 y1 z1> <x2 y2 z2> <block> [replace <block>|hollow|outline|keep|destroy]');
    if (R.vol > MAX_VOL) return chat(`§cToo many blocks (${R.vol} > ${MAX_VOL})`);
    const mode = (a[7] || 'replace').toLowerCase(), only = mode === 'replace' && a[8] ? blockArg(a[8]) : undefined;
    if (only === null) return chat('§cUnknown block: ' + a[8]);
    let n = 0;
    for (let y = R.lo[1]; y <= R.hi[1]; y++) for (let z = R.lo[2]; z <= R.hi[2]; z++) for (let x = R.lo[0]; x <= R.hi[0]; x++) {
      const edge = x === R.lo[0] || x === R.hi[0] || y === R.lo[1] || y === R.hi[1] || z === R.lo[2] || z === R.hi[2], cur = getBlock(x, y, z);
      let want = id;
      if (mode === 'keep' && cur) continue;
      if (only !== undefined && cur !== only) continue;
      if (mode === 'outline' && !edge) continue;
      if (mode === 'hollow' && !edge) want = 0;
      if (mode === 'destroy' && cur && cur !== want && B[cur] && !B[cur].liquid) try { dropItem(stack(B[cur].item ?? cur, 1), x + 0.5, y + 0.5, z + 0.5); } catch (e) {}
      if (cur !== want && setBlock(x, y, z, want)) n++;
    }
    chat(`§7Changed ${n} block${n === 1 ? '' : 's'}`);
  };
  C.setblock = a => {
    const c = coords(a, 0, undefined, true), id = blockArg(a[3]);
    if (!c || id === null || !blockOk(id)) return chat('§cUsage: /setblock <x y z> <block>');
    if (c[1] < 0 || c[1] >= CH) return chat('§cOut of the world');
    chat(setBlock(c[0], c[1], c[2], id) ? '§7Changed the block' : '§cCould not place the block (unchanged or not loaded)');
  };
  C.clone = a => {
    const R = region(a, 0), d = coords(a, 6, undefined, true);
    if (!R || !d) return chat('§cUsage: /clone <x1 y1 z1> <x2 y2 z2> <x y z> [masked]');
    if (R.vol > MAX_VOL) return chat(`§cToo many blocks (${R.vol} > ${MAX_VOL})`);
    const masked = (a[9] || '').toLowerCase() === 'masked', buf = [];
    for (let y = R.lo[1]; y <= R.hi[1]; y++) for (let z = R.lo[2]; z <= R.hi[2]; z++) for (let x = R.lo[0]; x <= R.hi[0]; x++) buf.push([x - R.lo[0], y - R.lo[1], z - R.lo[2], getBlock(x, y, z)]);
    let n = 0;
    for (const [x, y, z, id] of buf) { if (masked && !id) continue; const ty = d[1] + y; if (ty < 0 || ty >= CH) continue; if (setBlock(d[0] + x, ty, d[2] + z, id)) n++; }
    chat(`§7Cloned ${n} block${n === 1 ? '' : 's'}`);
  };
  C.difficulty = a => {
    const v = (a[0] || '').toLowerCase(), m = { peaceful: 'peaceful', p: 'peaceful', 0: 'peaceful', easy: 'easy', e: 'easy', 1: 'easy', normal: 'normal', n: 'normal', 2: 'normal', hard: 'hard', h: 'hard', 3: 'hard' }[v];
    if (!m) return chat('§7Difficulty: §a' + (world.difficulty || 'normal') + '§7   (/difficulty <peaceful|easy|normal|hard>)');
    world.difficulty = m; saveWorld();
    if (m === 'peaceful') [...mobs].filter(x => x.def.hostile).forEach(removeMob);
    chat('§7Set the difficulty to ' + m);
  };
  C.gamerule = a => {
    const keys = Object.keys(GAMERULES), k = keys.find(x => x.toLowerCase() === (a[0] || '').toLowerCase());
    if (!k) return chat('§7Game rules: ' + keys.map(x => `${x}=§a${gameRule(x)}§7`).join(', ') + '   (/gamerule <rule> [true|false])');
    if (a[1] === undefined) return chat(`§7${k} = §a${gameRule(k)}`);
    const v = { true: true, on: true, 1: true, false: false, off: false, 0: false }[a[1].toLowerCase()];
    if (v === undefined) return chat('§cUsage: /gamerule ' + k + ' <true|false>');
    (world.rules ||= {})[k] = v; saveWorld(); chat(`§7Game rule ${k} is now §a${v}`);
  };
  C.heal = () => { player.health = 20; player.air = 15; hudDirty = true; chat('§aHealed'); };
  C.feed = () => { player.hunger = 20; player.saturation = 5; player.exhaustion = 0; hudDirty = true; chat('§aFed'); };
  C.fly = a => {
    const v = (a[0] || '').toLowerCase(), on = v === 'on' || v === 'true' ? true : v === 'off' || v === 'false' ? false : !player.canFly;
    player.canFly = on; if (!on && world.mode !== 'creative') player.fly = false; else if (on) { player.fly = true; player.vel.y = 0; }
    chat('§7Flight ' + (on ? 'enabled (double-tap Space or F)' : 'disabled'));
  };
  C.speed = a => {
    if (!a[0]) return chat('§7Speed: x' + (player.speedMul || 1) + '   (/speed <0.1-10>, /speed reset)');
    const v = a[0] === 'reset' ? 1 : parseFloat(a[0]); if (!Number.isFinite(v) || v < 0.1 || v > 10) return chat('§cUsage: /speed <0.1-10>');
    player.speedMul = v; chat('§7Speed set to x' + v);
  };
  C.sethome = () => { world.home = [P().x, P().y, P().z, currentDim | 0]; saveWorld(); chat('§7Home set at ' + world.home.slice(0, 3).map(fmt).join(', ')); };
  C.home = () => {
    const h = world.home; if (!h) return chat('§cNo home yet: use /sethome');
    if ((h[3] | 0) !== (currentDim | 0)) return chat('§cYour home is in another dimension.');
    teleport(h[0], h[1], h[2], '§7Welcome home');
  };
  C.back = () => {
    const b = player.back; if (!b) return chat('§cNowhere to go back to yet.');
    if ((b[3] | 0) !== (currentDim | 0)) return chat('§cYour last position is in another dimension.');
    teleport(b[0], b[1], b[2], '§7Returned to your last position');
  };
  C.spawn = (() => { const base = COMMANDS.spawn; return a => { if (!currentDim) player.back = [P().x, P().y, P().z, 0]; base(a); }; })();
  C.me = a => a.length ? chat('§d* ' + playerName + ' ' + a.join(' ')) : chat('§cUsage: /me <action>');

  const USAGE = {
    help: '[command|page]', seed: '', pos: '', biome: '', spawn: '', home: '', sethome: '', back: '', kill: '[me|mobs|hostile|passive|<mob>]', list: '', me: '<action>',
    locate: '<structure> | biome <name>', locatebiome: '<biome>', tp: '<x y z> [yaw pitch]', top: '',
    time: '<set|add|query> [day|noon|night|midnight|ticks]', day: '', night: '', weather: '<clear|rain|thunder|snow> [seconds]',
    gamemode: '<survival|creative>', give: '<item> [count]', clear: '[item] [count]', summon: '<mob> [x y z] [count]', killall: '',
    heal: '', feed: '', fly: '[on|off]', speed: '<0.1-10|reset>', spawnpoint: '[x y z]', setworldspawn: '[x y z]',
    fill: '<x1 y1 z1> <x2 y2 z2> <block> [replace <block>|hollow|outline|keep|destroy]', setblock: '<x y z> <block>',
    clone: '<x1 y1 z1> <x2 y2 z2> <x y z> [masked]', difficulty: '<peaceful|easy|normal|hard>', gamerule: '<rule> [true|false]',
    dimension: '<overworld|nether|end>', esp: '<mobs|items|mob|block|off>', outline: '<chunk|biome|off>',
  };
  const shown = k => typeof DEBUG === 'undefined' || DEBUG.allowed(k);   // debug tools stay hidden from other names
  const usages = () => typeof DBG === 'undefined' ? USAGE : { ...DBG.usage, ...USAGE };
  C.help = a => {
    const all = usages(), names = Object.keys(COMMANDS).filter(k => k in all && shown(k)).sort();
    const q = (a[0] || '').toLowerCase().replace(/^\//, '');
    if (q && !/^\d+$/.test(q)) { if (!own(q) || !shown(q)) return chat('§cUnknown command: /' + q); return chat('§e/' + q + ' ' + (all[q] || '')); }
    const per = 10, pages = Math.ceil(names.length / per), pg = Math.max(1, Math.min(pages, parseInt(q) || 1));
    chat(`§e--- Commands (page ${pg}/${pages}) ---`);
    for (const k of names.slice((pg - 1) * per, pg * per)) chat('§b/' + k + ' §7' + all[k]);
    if (pg < pages) chat('§7/help ' + (pg + 1) + ' for more · Tab completes commands');
  };
  Object.assign(COMMANDS, C);

  // new worlds: fresh per-player extras; a world spawn set by /setworldspawn wins over the found one
  const _init = initPlayer;
  initPlayer = function () {
    player.canFly = false; player.speedMul = 1; player.back = null;
    const r = _init.apply(this, arguments);
    if (world && Array.isArray(world.spawnPoint) && !(world.player && world.player.spawn)) player.spawn = world.spawnPoint.slice();
    return r;
  };

  // ---------------- Tab completion ----------------
  const ARGS = {
    locate: () => [...STRUCTS, 'biome', 'village'], locatebiome: () => BIOMES, summon: () => Object.keys(MOBS), kill: () => ['me', 'mobs', 'hostile', 'passive', ...Object.keys(MOBS)],
    time: () => ['set', 'add', 'query'], weather: () => ['clear', 'rain', 'thunder', 'snow', 'cloudy'], gamemode: () => ['survival', 'creative'], gm: () => ['survival', 'creative'],
    difficulty: () => ['peaceful', 'easy', 'normal', 'hard'], gamerule: () => Object.keys(GAMERULES), fly: () => ['on', 'off'], dimension: () => ['overworld', 'nether', 'end'],
    give: () => [...B.filter(Boolean), ...Object.values(IT)].map(d => d.key), clear: () => [...B.filter(Boolean), ...Object.values(IT)].map(d => d.key),
    setblock: null, help: () => Object.keys(usages()).filter(shown),
    esp: () => DEBUG.isDebug() ? DEBUG.words('esp') : [], outline: () => DEBUG.isDebug() ? DEBUG.words('outline') : [],
  };
  const ARG2 = { time: { set: ['day', 'noon', 'sunset', 'night', 'midnight', 'sunrise'] }, locate: { biome: BIOMES }, gamerule: Object.fromEntries(Object.keys(GAMERULES).map(k => [k, ['true', 'false']])) };
  let tabState = null;
  chatInput.addEventListener('keydown', e => {
    if (e.key !== 'Tab') { tabState = null; return; }
    e.preventDefault();
    const v = chatInput.value; if (!v.startsWith('/')) return;
    if (!tabState || tabState.out !== v) {
      const parts = v.slice(1).split(' '), last = parts[parts.length - 1].toLowerCase();
      let opts = [];
      if (parts.length === 1) opts = Object.keys(COMMANDS).filter(shown);
      else if (parts.length === 2) { const name = parts[0].toLowerCase(), f = ARGS[name] || (typeof DBG !== 'undefined' && shown(name) && DBG.args[name]); opts = f ? f() : []; }
      else if (parts.length === 3) { const t = ARG2[parts[0].toLowerCase()]; opts = (t && t[parts[1]]) || []; }
      const m = [...new Set(opts)].filter(o => o.toLowerCase().startsWith(last)).sort();
      if (!m.length) return;
      tabState = { pre: parts.slice(0, -1).join(' '), m, i: -1 };
      if (m.length > 1) chat('§7' + m.slice(0, 30).join(', ') + (m.length > 30 ? ' ...' : ''));
    }
    tabState.i = (tabState.i + 1) % tabState.m.length;
    const pre = tabState.pre ? '/' + tabState.pre + ' ' : '/';
    chatInput.value = tabState.out = pre + tabState.m[tabState.i] + (tabState.m.length === 1 ? ' ' : '');
  });
})();
