'use strict';
// ================= EXTRA OPTIONS =================
// Sound mix, comfort and interface settings, added to the Options screen.
const OPTIONS = (() => {
  const DEFAULTS = {
    volBlocks: 1, volMobs: 1, volSteps: 1, volAmbient: 1, volBlockAmbience: 1, volUi: 1,
    audioOcclusion: true, subtitles: false, heartbeat: true,
    autoJump: false, invertY: false, brightness: 1, hudScale: 1, crosshairStyle: 'cross', crosshairColor: 'auto',
    dmgNumbers: true, mobBars: true, waypointsShown: true, advPopups: true,
  };
  for (const k in DEFAULTS) if (S[k] === undefined) S[k] = DEFAULTS[k];

  const COLORS = { auto: '', white: '#ffffff', green: '#6dff6d', yellow: '#ffe34a', pink: '#ff6ad5' };
  const look = document.createElement('style'); document.head.appendChild(look);
  function apply() {
    const rules = [];
    if (S.hudScale !== 1) rules.push('#hud{zoom:' + S.hudScale + '}');
    if (S.brightness !== 1) rules.push('#game{filter:brightness(' + S.brightness + ')}');
    const tint = COLORS[S.crosshairColor];
    if (S.crosshairStyle === 'none') rules.push('#crosshair{display:none!important}');
    else if (S.crosshairStyle === 'dot') rules.push('#crosshair{width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:' + (tint || '#fff') + (tint ? ';mix-blend-mode:normal' : '') + '}#crosshair:before,#crosshair:after{display:none}');
    else if (tint) rules.push('#crosshair{mix-blend-mode:normal}#crosshair:before,#crosshair:after{background:' + tint + '}');
    look.textContent = rules.join('\n');
  }
  apply();

  const percent = v => Math.round(v * 100) + '%';
  function build({ head, sub, slider, toggle, select, note }) {
    head('Sound mix');
    for (const [label, key] of [['Blocks', 'volBlocks'], ['Creatures', 'volMobs'], ['Footsteps', 'volSteps'], ['Weather & nature', 'volAmbient'], ['Block ambience', 'volBlockAmbience'], ['Interface', 'volUi']]) slider(label, key, 0, 1.5, 0.05, percent);
    toggle('Walls muffle sounds', 'audioOcclusion');
    toggle('Subtitles with direction', 'subtitles');
    toggle('Heartbeat at low health', 'heartbeat');
    head('Comfort');
    toggle('Auto-jump up single blocks', 'autoJump');
    toggle('Invert mouse up / down', 'invertY');
    slider('Brightness', 'brightness', 0.6, 1.8, 0.05, percent, apply);
    slider('HUD size', 'hudScale', 0.7, 1.6, 0.05, percent, apply);
    select('Crosshair', 'crosshairStyle', [['cross', 'Cross'], ['dot', 'Dot'], ['none', 'Hidden']], apply);
    select('Crosshair color', 'crosshairColor', [['auto', 'Automatic'], ['white', 'White'], ['green', 'Green'], ['yellow', 'Yellow'], ['pink', 'Pink']], apply);
    toggle('Damage numbers', 'dmgNumbers');
    toggle('Mob health bars', 'mobBars');
    toggle('Show waypoints', 'waypointsShown');
    toggle('Advancement pop-ups', 'advPopups');
  }

  addEventListener('mousemove', e => {
    if (S.invertY && locked) { const y = e.movementY; Object.defineProperty(e, 'movementY', { configurable: true, get: () => -y }); }
  }, true);

  const basePlayer = updatePlayer;
  updatePlayer = function (dt, controls) {
    if (S.autoJump && controls && keys.KeyW && player.onGround && !player.fly && !player.inWater && !player.sneak) {
      const x = player.pos.x - Math.sin(player.yaw) * 0.55, z = player.pos.z - Math.cos(player.yaw) * 0.55, y = Math.floor(player.pos.y + 0.05);
      const solid = h => isSolid(getBlock(Math.floor(x), y + h, Math.floor(z)));
      if (solid(0) && !solid(1) && !solid(2) && !boxHits(player.pos.x, player.pos.y + 1.05, player.pos.z, 0.3, 1.8)) player.vel.y = 8.6;
    }
    basePlayer(dt, controls);
  };

  return { build, apply };
})();
