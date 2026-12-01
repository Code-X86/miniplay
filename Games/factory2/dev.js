'use strict';
// Counterfeit Tycoon 2 — dev mode. Talk to the Collector and type "devmode"; he asks "What?" and you type
// "rubberduck". From then on the ` key opens a small dev menu in the top-right corner: set your money,
// unlock cities, buildings, fits and tools, play the credits, and jump straight to The Outline.

// ------------------------------------------------------------------ the secret handshake
let devBuf = '', devAsk = false, devTyped = '';
function devAskStart() {
  if (dlg && dlg.timer) clearInterval(dlg.timer);
  dlg = null;
  $('chatChoices').hidden = true;
  if (S.dev) return say(['You already have it.', 'The ` key. Top right. Go on.'], menu);
  say(['*his eyes narrow*', 'What?'], () => {
    devAsk = true; devTyped = '';
    $('dlgNext').hidden = true;
    $('chatChoices').innerHTML = '<div class="devType">&gt; <span id="devTyped"></span><span class="cur">_</span></div>';
    $('chatChoices').hidden = false;
  });
}
function devAnswer() {
  devAsk = false;
  $('chatChoices').hidden = true;
  const said = devTyped;
  const uwu = fitNow() === 'maid';
  speak('me', [uwu ? 'UwU!' : said ? said[0].toUpperCase() + said.slice(1) + '.' : '...'], () => {
    if (said !== 'rubberduck') return say(['That’s not it.', 'Forget I asked. Forget you saw me.'], menu);
    say([...(uwu ? ['...', 'You said UwU, but I know what you meant.'] : ['...']),
      'Nobody has said that to me in a very long time.',
      'Fine. Press the ` key. The little one, under Escape.',
      'Don’t break anything. And don’t tell the Architect.'], () => {
      S.dev = true; save();
      toast('Dev mode unlocked! Press ` to open the dev menu.', 'good');
      menu();
    });
  });
}
window.addEventListener('keydown', e => {
  if (typeof chatOpen === 'undefined' || !chatOpen) { devBuf = ''; devAsk = false; return; }
  if (e.repeat) return;
  if (devAsk) {  // answering him: everything you type goes into the answer box
    if (e.key === 'Escape') { devAsk = false; return; }
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.key === 'Enter') return devAnswer();
    if (e.key === 'Backspace') devTyped = devTyped.slice(0, -1);
    else if (/^[a-z ]$/i.test(e.key) && devTyped.length < 20) devTyped += e.key.toLowerCase();
    const el = document.getElementById('devTyped');
    if (el) el.textContent = devTyped;
    if (devTyped.replace(/ /g, '') === 'rubberduck') { devTyped = 'rubberduck'; devAnswer(); }
    return;
  }
  if (/^[a-z]$/i.test(e.key)) {
    devBuf = (devBuf + e.key.toLowerCase()).slice(-12);
    if (devBuf.endsWith('devmode')) { devBuf = ''; devAskStart(); }
  }
}, true);

// ------------------------------------------------------------------ the dev menu (tabs: Money, World, You, Ending, Unlock)
const DEV_TABS = [['money', 'Money'], ['world', 'World'], ['you', 'You'], ['end', 'Ending'], ['unlock', 'Unlock']];
const devBtn = (act, label, on, wide) => `<button class="btn small${on ? ' on' : ''}${wide ? ' wide' : ''}" data-dev="${act}">${label}</button>`;
function devEl() {
  let el = document.getElementById('devPanel');
  if (el) return el;
  el = document.createElement('div'); el.id = 'devPanel'; el.hidden = true;
  document.getElementById('app').appendChild(el);
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-devtab]');
    if (t) { S.devTab = t.dataset.devtab; return renderDev(); }
    const b = e.target.closest('[data-dev]');
    if (b) devAct(b.dataset.dev);
  });
  el.addEventListener('change', e => {
    const v = e.target.value;
    if (e.target.id === 'devCity' && v) devAct('go:' + v);
    if (e.target.id === 'devFit' && v) devAct('wear:' + v);
    if (e.target.id === 'devWeather' && v) devAct('weather:' + v);
  });
  el.addEventListener('input', e => {
    if (e.target.id !== 'devHeat') return;
    cs().heat = Number(e.target.value); $('devHeatV').textContent = `${e.target.value}%`;
  });
  el.addEventListener('keydown', e => { if (e.target.id === 'devCash' && e.key === 'Enter') devAct('setcash'); e.stopPropagation(); });
  return el;
}
function renderDev() {
  const el = devEl(), tab = S.devTab || 'money';
  let body = '';
  if (tab === 'money') body = `
    <div class="dsec" id="devMoney">Cash · ${fmt(S.cash)}</div>
    <div class="drow"><input id="devCash" type="text" placeholder="set cash: 5000000, 5m, 2b…"><button class="btn small" data-dev="setcash">Set</button></div>
    <div class="dgrid4">${[['+1K', 1e3], ['+1M', 1e6], ['+1B', 1e9], ['+1T', 1e12]].map(([l, v]) => devBtn(`add:${v}`, l)).join('')}</div>
    <div class="dgrid">${devBtn('x2', 'Double it')}${devBtn('zero', 'Go broke ($0)')}${devBtn('stash', '+500 stacks')}${devBtn('stashp', '+500 premium')}</div>
    <div class="dsec">Heat in ${CITY[S.city].name} · <span id="devHeatV">${Math.round(cs().heat)}%</span></div>
    <input id="devHeat" type="range" min="0" max="99" value="${Math.round(cs().heat)}">
    <div class="dgrid">${devBtn('heat', 'Clear all heat')}${devBtn('raid', 'Get raided')}</div>`;
  if (tab === 'world') body = `
    <div class="dsec">Cities</div>
    <div class="dgrid">${devBtn('cities', 'Unlock all cities')}${devBtn('props', 'Own every building')}${devBtn('floors', 'Max all floors')}${devBtn('heat', 'Clear all heat')}</div>
    <select id="devCity"><option value="">Travel to…</option>${CITIES.filter(c => S.cities[c.id].owned).map(c => `<option value="${c.id}" ${c.id === S.city ? 'disabled' : ''}>${c.name}, ${c.st}</option>`).join('')}</select>
    <div class="dsec">Weather</div>
    <select id="devWeather">${Object.entries(WEATHER).map(([k, w]) => `<option value="${k}" ${S.weather.kind === k ? 'selected' : ''}>${w.icon} ${w.name}</option>`).join('')}</select>
    <div class="dsec">On the map</div>
    <div class="dgrid">${devBtn('cashrain', 'Make it rain cash')}${devBtn('tpcollector', 'Go to the Collector')}${devBtn('cops', 'Call the cops')}${devBtn('nocops', 'Call them off')}</div>`;
  if (tab === 'you') body = `
    <div class="dsec">Outfit</div>
    <select id="devFit">${FITS.map(f => `<option value="${f.id}" ${fitNow() === f.id ? 'selected' : ''}>${f.name}${S.fitsOwned[f.id] ? '' : ' (locked)'}</option>`).join('')}</select>
    ${devBtn('wear:collector', '🎩 Become the Collector', fitNow() === 'collector', true)}
    <div class="dgrid">${devBtn('fits', 'Unlock all fits')}${devBtn('big', 'Biggie', !!S.big)}</div>
    <div class="dsec">Cheats</div>
    <div class="dgrid">${devBtn('god', 'God mode', !!S.devGod)}${devBtn('nocd', 'No Purple recharge', !!S.devNoCd)}</div>
    <div class="dsec">Walk speed</div>
    <div class="dgrid4">${[1, 2, 3, 5].map(v => devBtn(`speed:${v}`, `${v}×`, (S.devSpeed || 1) === v)).join('')}</div>`;
  if (tab === 'end') body = `
    <div class="dsec">The ending</div>
    <div class="dgrid">${devBtn('credits', 'Play the credits')}${devBtn('outline', 'Unlock The Outline')}${devBtn('gooutline', 'Go to The Outline')}${devBtn('goobby', 'Go to the Obby')}${devBtn('goarena', 'Go to the Arena')}${devBtn('fight', 'Fight the Collector')}</div>`;
  if (tab === 'unlock') body = `
    <div class="dsec">Unlock</div>
    <div class="dgrid">${devBtn('tools', 'All tools + duck')}${devBtn('learnpurple', 'Learn Hollow Purple')}${devBtn('collector', 'Collector’s items')}${devBtn('ach', 'All achievements')}${devBtn('fits', 'All fits')}${devBtn('props', 'Every building')}</div>
    <div class="dsec">Dev mode</div>
    ${devBtn('off', 'Turn dev mode off', false, true)}`;
  el.innerHTML = `<div class="dh"><b>DEV MODE</b><span>\` to close</span></div>
    <div class="dtabs">${DEV_TABS.map(([id, n]) => `<button data-devtab="${id}" class="${id === tab ? 'on' : ''}">${n}</button>`).join('')}</div>${body}`;
}
function devToggle(force) {
  if (!S || !S.dev) return;
  const el = devEl(), open = force !== undefined ? force : el.hidden;
  el.hidden = !open;
  if (open) renderDev();
}
function devAct(a) {
  const done = msg => { toast('DEV: ' + msg, 'good'); save(); refreshAll(); renderDev(); };
  const unlockCities = () => { for (const c of CITIES) { const ct = S.cities[c.id]; if (!ct.owned) { ct.owned = true; ct.props = freshProps(true); } } };
  const city = cityOf(MAP);
  const onStreet = () => MAP && city === MAP && !$('mapView').hidden;
  const toOutline = () => { S.creditsSeen = true; S.outlineOwned = true; devToggle(false); save(); switchTab('map'); if (!inVoid()) enterOutline(); };
  if (a === 'setcash') {
    const v = Number(String($('devCash').value).replace(/[$,\s]/g, '').replace(/k$/i, 'e3').replace(/m$/i, 'e6').replace(/b$/i, 'e9').replace(/t$/i, 'e12'));
    if (!isFinite(v) || v < 0) return toast('DEV: that’s not a number.', 'bad');
    S.cash = Math.floor(v); return done(`cash set to ${fmt(S.cash)}.`);
  }
  if (a.startsWith('add:')) { S.cash += Number(a.slice(4)); return done(`cash is now ${fmt(S.cash)}.`); }
  if (a.startsWith('go:')) { devToggle(false); switchCity(a.slice(3)); return; }
  if (a.startsWith('wear:')) {
    const id = a.slice(5);
    S.fitsOwned[id] = true; S.fit = id; applyFemboyUi();
    return done(id === 'collector' ? 'you are the Collector now. Nice hat.' : `now wearing: ${FIT[id].name}.`);
  }
  if (a.startsWith('weather:')) { const k = a.slice(8); S.weather = { kind: k, until: S.time + 600 }; return done(`weather set to ${WEATHER[k].name} for 10 minutes.`); }
  if (a.startsWith('speed:')) { S.devSpeed = Number(a.slice(6)); return done(`walk speed ${S.devSpeed}×.`); }
  switch (a) {
    case 'x2': S.cash *= 2; return done(`cash doubled: ${fmt(S.cash)}.`);
    case 'zero': S.cash = 0; return done('you’re broke. Good luck.');
    case 'stash': S.inv.stack += 500; return done('+500 cash stacks.');
    case 'stashp': S.inv.pstack += 500; return done('+500 premium stacks.');
    case 'raid': devToggle(false); raid(); return;
    case 'cities': unlockCities(); return done('every city unlocked.');
    case 'props':
      unlockCities();
      for (const c of CITIES) for (const p of PROPS) { const q = S.cities[c.id].props[p.id]; q.owned = true; q.stories = Math.max(1, q.stories || 0); }
      return done('you own every building in every city.');
    case 'floors':
      for (const c of CITIES) for (const p of PROPS) { const q = S.cities[c.id].props[p.id]; if (q.owned) q.stories = p.story.length; }
      return done('every building you own is maxed out.');
    case 'heat': for (const c of CITIES) S.cities[c.id].heat = 0; return done('the cops forgot all about you.');
    case 'cashrain': {
      if (!onStreet()) return toast('DEV: go out on the city map first.', 'bad');
      const p = MAP.p;
      for (let i = 0, n = 0; i < 200 && n < 14; i++) {
        const x = Math.round(p.x + (Math.random() - 0.5) * 12), y = Math.round(p.y + (Math.random() - 0.5) * 10);
        if (!walkable(x, y) || MAP.cash.some(c => c.x === x && c.y === y)) continue;
        MAP.cash.push({ x, y, v: niceRound(100 + Math.random() * 2000) }); n++;
      }
      return done('it’s raining money. Go pick it up.');
    }
    case 'tpcollector': {
      const st = onStreet() && strangerSpot();  // his corner is worked out the first time anyone looks
      if (!st) return toast('DEV: go out on the city map first.', 'bad');
      const spot = Object.values(DIRS).map(([dx, dy]) => [st.x + dx, st.y + dy]).find(([x, y]) => walkable(x, y));
      if (!spot) return toast('DEV: nowhere to stand next to him.', 'bad');
      MAP.p.x = MAP.p.tx = spot[0]; MAP.p.y = MAP.p.ty = spot[1]; MAP.path = [];
      devToggle(false); toast('DEV: you’re standing next to the Collector. Press E.', 'good'); return;
    }
    case 'cops': if (!onStreet()) return toast('DEV: go out on the city map first.', 'bad'); devToggle(false); startWanted(MAP, 2); return;
    case 'nocops': if (city) city.wanted = null; return done('the police lost interest.');
    case 'god': S.devGod = !S.devGod; return done(`god mode ${S.devGod ? 'ON: bullets can’t hurt you' : 'off'}.`);
    case 'nocd': S.devNoCd = !S.devNoCd; return done(`Hollow Purple recharge ${S.devNoCd ? 'OFF: spam away' : 'back on'}.`);
    case 'credits': devToggle(false); S.creditsSeen = true; save(); showCredits(); return;
    case 'outline': S.creditsSeen = true; S.outlineOwned = true; return done('The Outline is on your road map.');
    case 'gooutline': toOutline(); return;
    case 'goobby': toOutline(); enterObby(); return;
    case 'goarena': toOutline(); if (MAP.voidRoom !== 'arena') enterArena(); return;
    case 'fight': toOutline(); if (MAP.voidRoom !== 'arena') enterArena(); startHollowPurple({ name: 'Fists' }); return;
    case 'fits': for (const f of FITS) S.fitsOwned[f.id] = true; return done('every fit is in your wardrobe (press O).');
    case 'tools': giveTools(); S.tools.duck = true; S.tools.purple = true; learnTechniques(true); return done('all tools, the duck, and Hollow Purple. They’re on your hotbar (1-9).');
    case 'learnpurple': S.tools = S.tools || {}; S.tools.purple = true; S.tool = 'purple'; return done('Hollow Purple learned and equipped. F or click to cast.');
    case 'collector': for (const it of Object.values(SECRET_ITEMS)) S.upg[it.id] = true; return done('you have every one of the Collector’s items.');
    case 'ach': for (const [id] of ACH) if (!S.ach[id]) S.ach[id] = Math.max(1, Math.floor(S.time)); return done('every achievement unlocked.');
    case 'big': toggleBig(); renderDev(); return;
    case 'off': S.dev = false; devToggle(false); save(); toast('Dev mode off. The Collector will know if you ask again.', ''); return;
  }
}
window.addEventListener('keydown', e => {
  if (e.code !== 'Backquote' || !S || !S.dev) return;
  const t = e.target;
  if (t && t.closest && t.closest('input, textarea, select') && t.id !== 'devCash') return;
  e.preventDefault(); devToggle();
});
// keep the cash line fresh while the menu is open
setInterval(() => {
  const el = document.getElementById('devMoney');
  if (el && S) el.textContent = `Cash · ${fmt(S.cash)}`;
}, 500);

// dev walk speed
const _devPlayerSpeed = playerSpeed;
playerSpeed = function () { return _devPlayerSpeed() * (S && S.dev && S.devSpeed || 1); };

// ------------------------------------------------------------------ the Collector skin: a proper smoking animation
// Walking, the cigarette stays in your mouth and trails a thin line of smoke. Stand still and every few
// seconds you take a drag: hand up to the cigarette, the ember flares bright, you take it out and hold it
// down at your side, blow a big cloud of smoke, sometimes flick the ash, then put it back.
CITY_ASSETS.push(...['down', 'up', 'left', 'right'].flatMap(d => ['pinch', 'drag', 'lowered'].map(p => `map/player_collector_${d}_${p}`)),
  ...[0, 1, 2, 3].map(f => `ui/player_front_collector_${f}`));
const SMOKE_CYCLE = [  // [seconds into the idle cycle it starts, pose]
  [0, null], [1.2, 'pinch'], [1.5, 'drag'], [2.5, 'pinch'], [2.7, 'lowered'], [5.2, 'pinch'], [5.4, null],
];
const SMOKE_LEN = 7.5;
const smk = { t: 0, pose: null, exhaled: false, flicked: false };
// sprite-pixel (16px art) spots, turned into map pixels: where the ember is, and where your mouth is
const EMBER = { null: { down: [13, 6], right: [14, 6], left: [1, 6], up: [12, 5] },
  lowered: { down: [14, 9], right: [14, 10], left: [1, 10], up: [13, 10] },
  drag: { down: [13, 6], right: [14, 6], left: [1, 6], up: [13, 5] } };
EMBER.pinch = EMBER.null;
const MOUTH = { down: [8, 6], right: [11, 6], left: [4, 6], up: [8, 4] };
const EXHALE = { down: [0.35, 0.5], right: [1, -0.15], left: [-1, -0.15], up: [0.2, -0.8] };
function spritePx(p, [x, y]) {  // the player sprite is drawn 32px wide, head starting 4px above the tile top
  const jh = typeof jumpHeight === 'function' ? jumpHeight(p) * bigScale() : 0;
  return [p.x * MT + x * 2 + 1, p.y * MT - 4 + y * 2 + 1 - jh];
}
// city.js asks this which sprite to draw for you
function playerSpriteKey(p) {
  if (fitNow() !== 'collector' || !smk.pose || driving()) return null;
  return `map/player_collector_${p.dir}_${smk.pose}`;
}
const _devVoidTick = voidTick;
voidTick = function (dt) {
  _devVoidTick(dt);
  const m = MAP;
  if (!m || !m.p) return;
  const p = m.p;
  m.smoke = m.smoke || [];
  const on = fitNow() === 'collector' && !driving() && !m.fall && !$('mapView').hidden;
  const idle = on && p.x === p.tx && p.y === p.ty && !(p.jumpT > 0) && !(p.atkT > 0) && !m.hp;
  if (!idle) { smk.t = 0; smk.pose = null; smk.exhaled = smk.flicked = false; }
  else {
    smk.t += dt;
    if (smk.t >= SMOKE_LEN) { smk.t -= SMOKE_LEN; smk.exhaled = smk.flicked = false; }
    smk.pose = SMOKE_CYCLE.filter(([at]) => smk.t >= at).pop()[1];
    if (!smk.exhaled && smk.t >= 2.8) {  // blow the cloud out the way you're facing
      smk.exhaled = true;
      const [mx, my] = spritePx(p, MOUTH[p.dir]), [ex, ey] = EXHALE[p.dir];
      for (let i = 0; i < 18; i++) {
        const sp = 16 + Math.random() * 26;
        m.smoke.push({ x: mx, y: my, vx: ex * sp + (Math.random() - 0.5) * 8, vy: ey * sp + (Math.random() - 0.5) * 6 - 4, life: 1.8 + Math.random() * 1.2, big: true, ph: Math.random() * 6 });
      }
    }
    if (!smk.flicked && smk.t >= 4.2 && Math.random() < 0.6) {  // tap the ash off, now and then
      smk.flicked = true;
      const [ax, ay] = spritePx(p, EMBER.lowered[p.dir]);
      for (let i = 0; i < 3; i++) m.smoke.push({ x: ax, y: ay, vx: (Math.random() - 0.5) * 8, vy: -4, life: 0.8, ash: true, hot: i === 0 });
    } else if (smk.t >= 4.2) smk.flicked = true;
  }
  // the ember always gives off a thin line of smoke (thicker when you're holding it still)
  if (on) {
    m.smokeT = (m.smokeT || 0) - dt;
    if (m.smokeT <= 0) {
      m.smokeT = (smk.pose === 'lowered' ? 0.12 : 0.22) + Math.random() * 0.12;
      const [x, y] = spritePx(p, (EMBER[smk.pose] || EMBER.null)[p.dir]);
      m.smoke.push({ x, y: y - 1, vx: (Math.random() - 0.5) * 4, vy: -13, life: 1.5, ph: Math.random() * 6 });
    }
  }
  for (const s of m.smoke) {
    s.life -= dt;
    if (s.ash) { s.vy += 60 * dt; s.x += s.vx * dt; s.y += s.vy * dt; continue; }
    s.vx *= Math.pow(0.35, dt); s.vy = s.vy * Math.pow(0.35, dt) - 10 * dt;  // slows down and rises
    s.x += (s.vx + Math.sin(s.life * 4 + s.ph) * 4) * dt; s.y += s.vy * dt;
  }
  m.smoke = m.smoke.filter(s => s.life > 0);
};
const _devDrawVoid = drawVoid;
drawVoid = function (g, items) {
  _devDrawVoid(g, items);
  const m = MAP, p = m.p;
  if (fitNow() === 'collector' && !driving() && !m.fall) {  // the ember's glow, brightest mid-drag
    items.push({ y: p.y + 0.04, draw: () => {
      const [x, y] = spritePx(p, (EMBER[smk.pose] || EMBER.null)[p.dir]);
      const a = smk.pose === 'drag' ? 0.45 + 0.15 * Math.sin(mapAnim * 20) : 0.16 + 0.06 * Math.sin(mapAnim * 7);
      const glow = g.createRadialGradient(x, y, 0, x, y, smk.pose === 'drag' ? 9 : 5);
      glow.addColorStop(0, `rgba(255,150,60,${a.toFixed(2)})`); glow.addColorStop(1, 'rgba(255,150,60,0)');
      g.fillStyle = glow; g.fillRect(x - 10, y - 10, 20, 20);
    } });
  }
  if (m.smoke && m.smoke.length) items.push({ y: p.y + 0.05, draw: () => {
    for (const s of m.smoke) {
      if (s.ash) { g.fillStyle = s.hot ? '#ff9a40' : '#8a8a90'; g.fillRect(Math.round(s.x), Math.round(s.y), 2, 2); continue; }
      const full = s.big ? 3 : 1.5, k = Math.max(0, 1 - s.life / full), sz = Math.round((s.big ? 4 : 2) + k * (s.big ? 9 : 3));
      g.fillStyle = s.big ? `rgba(235,235,242,${(0.7 * (1 - k)).toFixed(2)})` : `rgba(210,210,220,${(0.6 * (1 - k)).toFixed(2)})`;
      g.fillRect(Math.round(s.x - sz / 2), Math.round(s.y - sz / 2), sz, sz);
    }
  } });
};
// cutscenes: the front view breathes too (ember flares, smoke curls up)
setInterval(() => {
  for (const el of document.querySelectorAll('#csMe, #bMe, .star img, #creditsMe, img.front')) {
    const m = el.src && el.src.match(/player_front_collector(?:_(\d))?\.png/);
    if (!m) continue;
    const f = ((m[1] ? Number(m[1]) : 0) + 1) % 4;
    el.src = el.src.replace(/player_front_collector(?:_\d)?\.png/, `player_front_collector_${f}.png`);
  }
}, 260);

// the Collector skin gets its own end-credits speech
SPEECHES.collector = st => ['*a figure in a top hat steps into the spotlight. The cigarette glows.*', '...',
  'You can see me?', 'Most people walk right past. Their eyes just slide off.', 'Not tonight, apparently.',
  `${st.earned}. Five cities. Every building. Every floor.`, 'I watched all of it from the corner of every map.',
  'Then one day I looked over and... there was a second one of me.', 'Same coat. Same hat. Same cigarette.',
  'I don’t know how you got the coat. I have a guess. It involves a rubber duck.',
  'Thank you to the pigeons. Thank you to the Architect, who drew all of this.', 'And thank you to whoever typed "devmode" to a stranger in an alley.',
  '*tips the hat*', 'You were never here.'];
