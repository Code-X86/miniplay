'use strict';
// ================= DEBUG TOOLKIT: mobs and mayhem =================
// entities.js looks at m.foe (who to go for), m.calm (ignores the player), m.keep (never despawns or burns) and calls
// DBG_MOVE to let this file steer a mob.
let DBG_MOVE;
(() => {
  const { add, toggle, hooks, say, note, warn, num, box } = DBG;
  const P = () => player.pos;
  const mobWords = () => Object.keys(MOBS);
  const isMob = w => Object.prototype.hasOwnProperty.call(MOBS, w);
  const walks = m => !m.def.aquatic;
  const looked = () => { const h = raycastMobs(camera.position, lookDir(), 60); return h && h.mob; };
  const foeOf = other => ({ mob: other, heldId: 0, get pos() { return other.pos; }, get vel() { return other.vel; }, get dead() { return !!other.dead || !mobs.includes(other); } });
  const follower = () => ({ follow: true, heldId: 0, pos: player.pos, vel: player.vel, dead: false });
  function nearestMob(m, test) {
    let best = null, far = Infinity;
    for (const o of mobs) if (o !== m && test(o)) { const d = o.pos.distanceToSquared(m.pos); if (d < far) { far = d; best = o; } }
    return best;
  }

  const baseHurtTarget = hurtTarget;
  hurtTarget = function (tgt, n, fx, fz) { if (tgt && tgt.mob) return damageMob(tgt.mob, n || 2, fx, fz); return baseHurtTarget.apply(this, arguments); };
  const baseShoot = shootArrow;
  shootArrow = function (m, at) { const r = baseShoot.apply(this, arguments); if (m.foe && m.foe.mob) damageMob(m.foe.mob, m.def.dmg || 3, m.pos.x, m.pos.z); return r; };

  // ---------- fights, arena, army ----------
  let fight = null, arena = null, followAll = false, think = 0;
  const army = new Set();
  let victim = null;
  const baseDamage = damageMob;
  damageMob = function (m, amt, fx, fz, byPlayer) { if (byPlayer && army.size && !army.has(m)) victim = m; return baseDamage.apply(this, arguments); };

  function calmDown() {
    for (const m of mobs) { m.foe = null; m.angry = 0; }
  }
  add('fight', { group: 'Mobs', desc: 'Make mobs attack each other', usage: '<mob> <mob> | all | off', ask: true, example: 'all', words: () => ['all', 'off', ...mobWords()], run: a => {
    if (a[0] === 'off' || !a.length) { fight = null; calmDown(); return say('Fighting off'); }
    if (a[0] === 'all') { fight = { all: true }; think = 0; return say('Everyone is fighting'); }
    if (!isMob(a[0]) || !isMob(a[1])) return warn('Usage: /fight <mob> <mob>, such as /fight wolf sheep');
    calmDown(); fight = { a: a[0], b: a[1] }; think = 0;
    const count = t => mobs.filter(m => m.type === t).length;
    say(MOBS[a[0]].n + ' (' + count(a[0]) + ') versus ' + MOBS[a[1]].n + ' (' + count(a[1]) + ')' + (count(a[0]) && count(a[1]) ? '' : '. Use /summon or /arena to add some'));
  } });

  const score = box('left:50%;top:10px;transform:translateX(-50%);font-size:16px');
  function endArena(quiet) {
    if (!arena) return;
    for (const m of [...mobs]) if (m.team !== undefined) { if (quiet) removeMob(m); else { m.team = undefined; m.foe = null; m.keep = false; } }
    arena = null; score.style.display = 'none';
  }
  add('arena', { group: 'Mobs', desc: 'Two teams fight, with a score', usage: '<mob> <mob> [count] | off', ask: true, example: 'zombie wolf 6', words: () => ['off', ...mobWords()], run: a => {
    if (a[0] === 'off') { endArena(true); return say('Arena cleared'); }
    if (!isMob(a[0]) || !isMob(a[1]) || !walks({ def: MOBS[a[0]] }) || !walks({ def: MOBS[a[1]] })) return warn('Usage: /arena <mob> <mob> [count], land mobs only');
    endArena(true);
    const n = Math.round(num(a[2], 5, 1, 30)), d = lookDir(), flat = Math.hypot(d.x, d.z) || 1, fx = d.x / flat, fz = d.z / flat;
    const cx = P().x + fx * 10, cz = P().z + fz * 10;
    arena = { names: [MOBS[a[0]].n, MOBS[a[1]].n], done: false };
    for (let team = 0; team < 2; team++) for (let i = 0; i < n; i++) {
      const side = (team ? 4 : -4), row = (i % 6) - 2.5, back = Math.floor(i / 6) * 1.5 * (team ? 1 : -1);
      const x = cx - fz * (side + back) + fx * row * 1.2, z = cz + fx * (side + back) + fz * row * 1.2;
      const m = spawnMob(a[team], x, surfaceY(x, z, P().y), z);
      if (m) { m.team = team; m.keep = true; }
    }
    think = 0; say('Fight!');
  } });
  // first free standing spot near the player's height
  function surfaceY(x, z, y) {
    for (let k = 6; k >= -12; k--) { const yy = Math.floor(y) + k; if (isSolid(getBlock(Math.floor(x), yy - 1, Math.floor(z))) && !isSolid(getBlock(Math.floor(x), yy, Math.floor(z)))) return yy; }
    return y + 1;
  }

  add('army', { group: 'Mobs', desc: 'Followers that attack whatever you hit', usage: '<mob> [count] | off', ask: true, example: 'wolf 5', words: () => ['off', ...mobWords()], run: a => {
    if (a[0] === 'off') { for (const m of army) if (mobs.includes(m)) removeMob(m); army.clear(); return say('Army dismissed'); }
    if (!isMob(a[0]) || !walks({ def: MOBS[a[0]] })) return warn('Usage: /army <land mob> [count]');
    const n = Math.round(num(a[1], 5, 1, 30));
    for (let i = 0; i < n && army.size < 60; i++) {
      const x = P().x + Math.cos(i / n * 6.28) * 3, z = P().z + Math.sin(i / n * 6.28) * 3;
      const m = spawnMob(a[0], x, surfaceY(x, z, P().y), z);
      if (m) { m.keep = true; m.calm = true; m.army = true; m.foe = follower(); army.add(m); }
    }
    say('Army of ' + army.size + '. Hit something and they join in');
  } });

  hooks.sim.push(dt => {
    for (const m of army) if (!mobs.includes(m)) army.delete(m);
    if (arena) {
      const alive = [0, 1].map(t => mobs.filter(m => m.team === t).length);
      score.textContent = arena.names[0] + ' ' + alive[0] + '  :  ' + alive[1] + ' ' + arena.names[1];
      score.style.display = 'block';
      if (!arena.done && (!alive[0] || !alive[1])) {
        arena.done = true;
        say(alive[0] ? arena.names[0] + ' team wins' : alive[1] ? arena.names[1] + ' team wins' : 'Nobody is left');
        const over = arena;
        setTimeout(() => { if (arena === over) endArena(false); }, 4000);   // not a newer arena
      }
    }
    if ((think -= dt) > 0) return;
    think = 0.5;
    if (victim && (victim.dead || !mobs.includes(victim))) victim = null;
    for (const m of mobs) {
      if (!walks(m)) continue;
      if (army.has(m)) { m.foe = victim ? foeOf(victim) : follower(); continue; }
      if (m.team !== undefined) { const o = nearestMob(m, x => x.team !== undefined && x.team !== m.team); m.foe = o ? foeOf(o) : null; continue; }
      if (fight) {
        const want = fight.all ? x => walks(x) : m.type === fight.a ? x => x.type === fight.b : m.type === fight.b ? x => x.type === fight.a : null;
        if (want) { const o = nearestMob(m, want); m.foe = o ? foeOf(o) : null; }
      } else if (followAll) m.foe = follower();
    }
  });

  // ---------- general mob controls ----------
  let freezeMobs = false;
  const calmTypes = new Set();
  add('mobs', { group: 'Mobs', desc: 'Freeze, follow, resize or pacify mobs', usage: 'freeze | follow | size <n> | peaceful <mob> | normal', ask: true, example: 'follow', words: () => ['freeze', 'follow', 'size', 'peaceful', 'normal'], run: a => {
    if (a[0] === 'freeze') { freezeMobs = !freezeMobs; return say('Mobs ' + (freezeMobs ? 'frozen' : 'moving')); }
    if (a[0] === 'follow') { followAll = !followAll; if (!followAll) calmDown(); think = 0; return say(followAll ? 'Mobs are following you' : 'Mobs stopped following'); }
    if (a[0] === 'size') { const s = num(a[1], 2, 0.2, 8); for (const m of mobs) if (walks(m)) { m.scl = s; m.baby = false; } return say('Mobs resized x' + s + ' (hitboxes stay the same)'); }
    if (a[0] === 'peaceful') { if (!isMob(a[1])) return warn('Usage: /mobs peaceful <mob>'); calmTypes.add(a[1]); return say(MOBS[a[1]].n + ' mobs will ignore you'); }
    if (a[0] === 'normal') { freezeMobs = followAll = false; calmTypes.clear(); fight = null; calmDown(); for (const m of mobs) { m.scl = 1; m.calm = army.has(m); } return say('Mobs back to normal'); }
    note('Usage: /mobs freeze | follow | size <n> | peaceful <mob> | normal');
  } });

  add('name', { group: 'Mobs', desc: 'Name the mob you are looking at', usage: '<text>', ask: true, example: 'Biscuit', run: a => {
    const m = looked(), text = a.join(' ').slice(0, 24);
    if (!m || !text) return warn('Look at a mob and give a name');
    if (m.tag) { m.g.remove(m.tag); m.tag.material.map.dispose(); m.tag.material.dispose(); }
    m.name = text; m.tag = nameTag(text); m.tag.position.y = m.def.h + 0.35; m.g.add(m.tag); say('Named ' + text);
  } });
  add('health', { group: 'Mobs', desc: 'Set the health of the mob you look at', usage: '<amount>', ask: true, example: '200', run: a => { const m = looked(); if (!m) return warn('Look at a mob'); m.hp = num(a[0], 100, 1, 100000); say(m.def.n + ' health ' + m.hp); } });
  add('damage', { group: 'Mobs', desc: 'Damage the mob you look at', usage: '<amount>', ask: true, example: '5', run: a => { const m = looked(); if (!m) return warn('Look at a mob'); m.hurt = 0; damageMob(m, num(a[0], 5, 1, 100000), P().x, P().z, true); say('Hit ' + m.def.n); } });

  // ---------- possess and ride ----------
  let driven = null;   // { mob, mode: 'possess' | 'ride' }
  function release() {
    if (!driven) return;
    const m = driven.mob; m.calm = driven.calm; m.keep = driven.keep; m.g.visible = true;
    if (driven.mode === 'ride') P().y += 0.3;
    driven = null; player.vel.set(0, 0, 0); player.fallStart = null;
  }
  function drive(mode) {
    if (driven && driven.mode === mode) { release(); return say('Back to yourself'); }
    release();
    const m = looked();
    if (!m || !walks(m)) return warn('Look at a land mob first');
    driven = { mob: m, mode, calm: m.calm, keep: m.keep };
    m.calm = m.keep = true; m.foe = null;
    say((mode === 'ride' ? 'Riding ' : 'Possessing ') + m.def.n + '. WASD moves, Space jumps, /' + mode + ' again to stop');
  }
  add('possess', { group: 'Mobs', desc: 'Control the mob you look at', isOn: () => !!driven && driven.mode === 'possess', run: () => drive('possess') });
  add('ride', { group: 'Mobs', desc: 'Ride the mob you look at', isOn: () => !!driven && driven.mode === 'ride', run: () => drive('ride') });
  hooks.player.push({ before() {
    if (!driven) return false;
    const m = driven.mob;
    if (m.dead || !mobs.includes(m)) { release(); say('That mob is gone'); return false; }
    if (driven.mode === 'ride') { P().set(m.pos.x, m.pos.y + m.def.h * (m.scl || 1) - 0.4, m.pos.z); player.vel.set(0, 0, 0); player.fallStart = null; }
    else if (mouse.leftPressed) { const h = baseRayAt(m); if (h) damageMob(h, m.def.dmg || 3, m.pos.x, m.pos.z); mouse.leftPressed = false; }
    return true;
  } });
  const baseRayAt = self => { const dir = lookDir(); let best = null, near = 3.5; for (const o of mobs) if (o !== self) { const d = o.pos.distanceTo(self.pos); if (d < near && (o.pos.x - self.pos.x) * dir.x + (o.pos.z - self.pos.z) * dir.z > 0) { near = d; best = o; } } return best; };
  hooks.cam.push(() => {
    if (!driven || driven.mode !== 'possess') return;
    const m = driven.mob;
    camera.position.set(m.pos.x, m.pos.y + m.def.h * (m.scl || 1) * 0.9, m.pos.z); camera.rotation.set(player.pitch, player.yaw, 0); camera.updateMatrixWorld();
    m.g.visible = false;
  });

  // called from updateMobs for each walking mob, after its own AI has decided where to go
  DBG_MOVE = (m, wantX, wantZ, speed, dist, dx, dz) => {
    if (m.keep) m.burnT = 0;
    if (m.soft) { m.fall = 0; if (m.onGround) m.soft = false; }
    if (calmTypes.has(m.type)) { m.calm = true; }
    if (driven && driven.mob === m) {
      const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
      const x = -sin * f + cos * s, z = -cos * f - sin * s, len = Math.hypot(x, z);
      m.yaw = player.yaw + Math.PI; m.ai = 1; m.panic = 0; m.wander = null;
      if (keys.Space && m.onGround) m.vel.y = 8.6;
      return len ? [x / len, z / len, m.def.speed * 2.2] : [0, 0, speed];
    }
    if (freezeMobs) return [0, 0, speed];
    if (m.foe && m.foe.follow) {
      const flat = Math.hypot(dx, dz);
      if (dist > 60) { m.pos.set(P().x + 2, P().y + 1, P().z); m.soft = true; return [0, 0, speed]; }
      if (flat < 2.5) return [0, 0, speed];
      m.yaw = Math.atan2(dx, dz);
      return [Math.sin(m.yaw), Math.cos(m.yaw), Math.max(m.def.speed, 3)];
    }
    return [wantX, wantZ, m.army && m.foe ? Math.max(speed, 4.8) : speed];   // fast enough to catch a fleeing animal
  };

  // ---------- mayhem ----------
  const aim = () => { const h = raycast(150); if (h) return [h.x, h.y, h.z]; const d = lookDir(); return [Math.floor(P().x + d.x * 20), Math.floor(P().y + d.y * 20), Math.floor(P().z + d.z * 20)]; };
  const meteors = [];
  const rain = { left: 0, what: null, wait: 0 };
  add('explode', { group: 'Chaos', desc: 'Explosion where you look', usage: '[size 1-8]', run: a => { const [x, y, z] = aim(); explode(x, y, z, Math.round(num(a[0], 4, 1, 8))); } });
  add('meteor', { group: 'Chaos', desc: 'Call down a meteor where you look', run: () => { const [x, y, z] = aim(); meteors.push({ t: 0, to: new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5), from: new THREE.Vector3(x + 18, y + 45, z + 10) }); say('Incoming'); } });
  add('lightning', { group: 'Chaos', desc: 'Lightning strike where you look', run: () => {
    const [x, y, z] = aim();
    spawnBolt(camera.position, x, z, undefined, y + 1);
    for (const m of [...mobs]) if (m.pos.distanceTo(new THREE.Vector3(x, y + 1, z)) < 4) { m.hurt = 0; damageMob(m, 12, x, z); }
    burstColor(x, y + 1, z, 0xeaf4ff, 30);
  } });
  add('launch', { group: 'Chaos', desc: 'Throw nearby mobs into the sky', run: () => { let n = 0; for (const m of mobs) if (m.pos.distanceTo(P()) < 30) { m.vel.y = 24; m.onGround = false; m.soft = true; m.pos.y += 0.2; n++; } say('Launched ' + n); } });
  add('rain', { group: 'Chaos', desc: 'Make mobs or blocks fall from the sky', usage: '<mob|item> [count] | off', ask: true, example: 'chicken 30', words: () => ['off', ...mobWords()], run: a => {
    if (a[0] === 'off') { rain.left = 0; return say('Rain stopped'); }
    const item = !isMob(a[0]) && a[0] ? findItem(a[0]) : null;
    if (!isMob(a[0]) && !item) return warn('Usage: /rain <mob or item> [count]');
    rain.what = isMob(a[0]) ? { mob: a[0] } : { item: item.id }; rain.left = Math.round(num(a[1], 20, 1, 100)); say('Here it comes');
  } });
  hooks.sim.push(dt => {
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i]; m.t += DBG.speed.halted() ? 0 : dt / 1.4;
      const p = m.from.clone().lerp(m.to, Math.min(1, m.t));
      smokePuff(p.x, p.y, p.z, 0x555555, 1.1, 0.8, 1.5); burstColor(p.x - 0.5, p.y - 0.5, p.z - 0.5, 0xff8020, 8);
      if (m.t >= 1) { meteors.splice(i, 1); explode(Math.floor(m.to.x), Math.floor(m.to.y), Math.floor(m.to.z), 6); }
    }
    if (rain.left > 0 && (rain.wait -= dt) <= 0) {
      rain.wait = 0.12; rain.left--;
      const x = P().x + (Math.random() - 0.5) * 18, z = P().z + (Math.random() - 0.5) * 18, y = Math.min(CH - 2, P().y + 18);
      if (rain.what.mob) { if (mobs.length < 150) { const m = spawnMob(rain.what.mob, x, y, z); if (m) m.soft = true; } }
      else dropItem(stack(rain.what.item, 1), x, y, z, true);
    }
  });

  hooks.reset.push(() => {
    release(); endArena(true);
    for (const m of army) if (mobs.includes(m)) removeMob(m);
    army.clear(); victim = null; fight = null; followAll = freezeMobs = false; calmTypes.clear(); rain.left = 0; meteors.length = 0;
    for (const m of mobs) { m.foe = null; m.calm = false; m.keep = false; m.scl = m.baby ? 0.5 : 1; }
  });
})();
