'use strict';
// ================= HIT AND REWARD EFFECTS =================
// Damage numbers and a health bar on mobs you hit, and glowing experience orbs that fly to you.
(() => {
  const live = [];            // {sprite, kind, age, life, vel, mob}
  const textures = new Map();
  const MAX = 60;

  function canvasTexture(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter;
    return t;
  }
  function numberTexture(text) {
    let t = textures.get(text);
    if (!t) {
      t = canvasTexture(96, 48, g => {
        g.font = 'bold 32px Courier New, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 6; g.strokeStyle = '#1a0000'; g.strokeText(text, 48, 24);
        g.fillStyle = '#ffe14a'; g.fillText(text, 48, 24);
      });
      textures.set(text, t);
    }
    return t;
  }
  const orbTexture = canvasTexture(32, 32, g => {
    const glow = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, '#ffffff'); glow.addColorStop(0.25, '#d6ff5c'); glow.addColorStop(0.55, 'rgba(110,220,40,.55)'); glow.addColorStop(1, 'rgba(80,200,20,0)');
    g.fillStyle = glow; g.fillRect(0, 0, 32, 32);
  });

  function add(map, sx, sy, props, blend) {
    if (live.length >= MAX) remove(0);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: props.kind === 'orb', fog: false, blending: blend || THREE.NormalBlending }));
    sprite.scale.set(sx, sy, 1); sprite.renderOrder = 950;
    scene.add(sprite);
    const e = { sprite, age: 0, ...props };
    live.push(e);
    return e;
  }
  function remove(i) {
    const e = live[i];
    scene.remove(e.sprite);
    if (e.kind === 'bar') e.sprite.material.map.dispose();
    e.sprite.material.dispose();
    live.splice(i, 1);
  }
  const clearAll = () => { while (live.length) remove(live.length - 1); };

  function healthBar(m) {
    let e = live.find(x => x.kind === 'bar' && x.mob === m);
    if (!e) {
      e = add(canvasTexture(64, 8, () => {}), 0.9, 0.11, { kind: 'bar', mob: m, life: 3.5 });
    }
    const c = e.sprite.material.map.image, g = c.getContext('2d'), f = Math.max(0, m.hp / m.def.hp);
    g.fillStyle = '#101010'; g.fillRect(0, 0, 64, 8);
    g.fillStyle = 'hsl(' + Math.round(f * 115) + ',85%,48%)'; g.fillRect(1, 1, Math.round(62 * Math.min(1, f)), 6);
    e.sprite.material.map.needsUpdate = true;
    e.age = 0;
  }

  let source = null;          // where the next experience came from
  const baseDamage = damageMob;
  damageMob = function (m, amt, fromX, fromZ, byPlayer) {
    const before = m.hp;
    if (byPlayer) source = new THREE.Vector3(m.pos.x, m.pos.y + m.def.h * 0.6, m.pos.z);
    baseDamage(m, amt, fromX, fromZ, byPlayer);
    const dealt = before - m.hp;
    source = null;
    if (!byPlayer || dealt <= 0) return;
    if (!m.dead && S.mobBars !== false) healthBar(m);
    if (S.dmgNumbers === false) return;
    const n = add(numberTexture(String(Math.round(dealt * 10) / 10)), 1.1, 0.55, { kind: 'number', life: 0.9, vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.7, (Math.random() - 0.5) * 0.8) });
    n.sprite.position.set(m.pos.x, m.pos.y + m.def.h + 0.6, m.pos.z);
  };

  const baseXP = gainXP;
  gainXP = function (amount) {
    baseXP(amount);
    if (!(amount > 0) || !playing || player.dead) return;
    let from = source;
    if (!from) {
      const h = raycast();
      from = h ? new THREE.Vector3(h.x + 0.5, h.y + 0.7, h.z + 0.5) : camera.position.clone().addScaledVector(lookDir(), 2);
    }
    for (let i = 0; i < Math.min(8, Math.ceil(amount)); i++) {
      const o = add(orbTexture, 0.26, 0.26, { kind: 'orb', life: 3, vel: new THREE.Vector3((Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3) }, THREE.AdditiveBlending);
      o.sprite.position.copy(from);
    }
  };

  const target = new THREE.Vector3();
  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const e = live[i], p = e.sprite.position;
      e.age += dt;
      if (e.age > e.life) { remove(i); continue; }
      if (e.kind === 'number') {
        e.vel.y -= 3.2 * dt; p.addScaledVector(e.vel, dt);
        e.sprite.material.opacity = Math.min(1, (e.life - e.age) * 2.5);
      } else if (e.kind === 'bar') {
        if (e.mob.dead || !mobs.includes(e.mob)) { remove(i); continue; }
        p.set(e.mob.pos.x, e.mob.pos.y + e.mob.def.h + 0.18, e.mob.pos.z);
      } else {
        target.set(player.pos.x, player.pos.y + 0.9, player.pos.z).sub(p);
        const d = target.length();
        if (e.age > 0.35 && d < 0.55) { remove(i); continue; }
        // pop outwards first, then home in ever faster
        const pull = Math.max(0, e.age - 0.25) * 45;
        e.vel.addScaledVector(target.divideScalar(d || 1), pull * dt).multiplyScalar(1 - Math.min(0.9, 3.5 * dt));
        p.addScaledVector(e.vel, dt);
        const s = 0.22 + 0.07 * Math.sin(e.age * 14 + i);
        e.sprite.scale.set(s, s, 1);
      }
    }
  }
  const baseParticles = updateParticles;
  updateParticles = function (dt) { baseParticles(dt); update(dt); };
  const baseClear = clearWorldObjects;
  clearWorldObjects = function () { clearAll(); baseClear(); };
})();
