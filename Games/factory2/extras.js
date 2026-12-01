'use strict';
// Counterfeit Tycoon 2 — your own car, weather & seasons, city events, crew, achievements & stats,
// minimap icons and waypoints. Loaded after city.js and hooks into it.

// ------------------------------------------------------------------ state
function freshMore() {
  return {
    crew: {}, ach: {}, driving: false, fit: 'classic', fitsOwned: { classic: true },
    dealer: { kind: 'both', heatCap: 70, keep: 10, level: 1, sold: 0, earned: 0 },
    weather: { kind: 'clear', until: 60 },
    event: null, eventNext: 150,
    seen: { seasons: {}, events: {} },
  };
}
const MORE_STATS = { jumps: 0, lookoutWarn: 0, walked: 0, driven: 0, redlights: 0, bumps: 0, birds: 0, found: 0, betsWon: 0, betsLost: 0, crewWashed: 0, crewJobs: 0, noRaidT: 0, bestSale: 0 };
function hydrateMore(st) {
  const f = freshMore();
  for (const k of Object.keys(f)) if (st[k] === undefined) st[k] = f[k];
  st.seen = Object.assign(f.seen, st.seen);
  st.dealer = Object.assign(f.dealer, st.dealer);
  st.fitsOwned = Object.assign({ classic: true }, st.fitsOwned);
  for (const [k, v] of Object.entries(MORE_STATS)) if (st.stats[k] === undefined) st.stats[k] = v;
}

// ------------------------------------------------------------------ 8. your own car
// Bought as a deal at the Gas Station. Press C next to a road to get in or out.
const driving = () => !!(S && S.driving && has('car'));
function playerSpeed() {
  const w = weatherFx();
  if (MAP && MAP.interior) return 4.5 * walkMul();  // no weather indoors
  return driving() ? 9 * (has('getaway') ? 1.4 : 1) * (has('sports') ? 1.6 : 1) * (buffOn('testdrive') ? 2 : 1) * w.drive : 4.5 * walkMul() * w.walk;
}
const moveOk = (x, y) => driving() ? drivable(x, y) : walkable(x, y);
function toggleCar() {
  if (!has('car')) return toast('You need a car first. The Gas Station sells a Beater Car.', 'bad');
  const m = MAP, p = m.p;
  if (!m || m.open || p.x !== p.tx || p.y !== p.ty) return;
  const around = [[0, 0], ...Object.values(DIRS)];
  if (!S.driving) {
    const spot = around.map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => drivable(x, y));
    if (!spot) return toast('Walk up to a road to get in your car.', 'bad');
    p.x = p.tx = spot[0]; p.y = p.ty = spot[1];
    S.driving = true; m.path = [];
    toast('You hop in your car. Press C to get out.', 'good');
  } else {
    const spot = Object.values(DIRS).map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => walkable(x, y) && !drivable(x, y));
    if (!spot) return toast('Pull over next to a sidewalk to get out.', 'bad');
    p.x = p.tx = spot[0]; p.y = p.ty = spot[1];
    S.driving = false; m.path = [];
    toast('You park the car and get out.', '');
  }
}
let redCd = 0, bumpCd = 0;
// called by tryStep before the player moves one tile; returns false to block the move
function beforeStep(nx, ny) {
  const m = MAP, p = m.p;
  if (!driving()) return true;
  // traffic and people in the way: honk, don't drive through them
  if (m.cars.some(o => at(o, nx, ny)) || m.peds.some(o => !o.inside && at(o, nx, ny))) {
    if (bumpCd <= 0) { toast('HONK! Somebody is in the way.', ''); S.stats.bumps++; bumpCd = 2; }
    m.path = [];
    return false;
  }
  // running a red light draws heat
  const j = m.juncs.get(ny * m.w + nx);
  if (j && !m.juncs.has(p.ty * m.w + p.tx) && lightState(j, nx !== p.tx ? 'ew' : 'ns') === 'red' && redCd <= 0 && !has('armored')) {
    const gain = 3 * CITY[S.city].heat * eventHeatMul();
    cs().heat += gain; S.stats.redlights++; redCd = 3;
    toast(`You ran a red light! +${Math.round(gain)}% heat`, 'bad');
    if (cs().heat >= 100) raid();
  }
  return true;
}
function afterStep() { leaveFootprint(); if (driving()) S.stats.driven++; else S.stats.walked++; }
window.addEventListener('keydown', e => {
  if ($('mapView').hidden || e.target.closest('textarea, input, select')) return;
  if (e.code === 'KeyC' && !(typeof typedBuf === 'string' && typedBuf.endsWith('prin'))) toggleCar();
});

// ------------------------------------------------------------------ 6/7. seasons, weather, events
const SEASONS = ['Spring', 'Summer', 'Fall', 'Winter'];
const SEASON_LEN = 480;  // game seconds per season
const season = () => Math.floor(S.time / SEASON_LEN) % 4;
const NORTH = ['gary', 'scranton', 'flint', 'toledo'];
const WEATHER = {
  clear: { name: 'Clear', icon: '☀', desc: 'Nice day.', walk: 1, drive: 1, cop: 1, spot: 0.7 },
  rain: { name: 'Rain', icon: '☂', desc: 'Fewer people out, patrols slowed down.', walk: 0.95, drive: 0.9, cop: 0.75, spot: 0.7 },
  snow: { name: 'Snow', icon: '❄', desc: 'Slippery streets. Everyone moves slower.', walk: 0.8, drive: 0.7, cop: 0.7, spot: 0.7 },
  heat: { name: 'Heatwave', icon: '♨', desc: 'Lazy patrols, but tempers run hot: heat builds faster.', walk: 0.9, drive: 1, cop: 0.8, spot: 0.7 },
  fog: { name: 'Fog', icon: '≋', desc: 'Patrol cars have to get really close to spot you.', walk: 1, drive: 0.85, cop: 0.9, spot: 0.4 },
};
const weatherFx = () => WEATHER[(S && S.weather && S.weather.kind) || 'clear'];
function rollWeather() {
  const s = season(), north = NORTH.includes(S.city), south = S.city === 'tulsa';
  const table = [
    ['clear', 'clear', 'rain', 'rain', 'fog'],                       // spring
    ['clear', 'clear', 'clear', south ? 'heat' : 'rain', 'heat'],    // summer
    ['clear', 'rain', 'fog', 'fog', 'rain'],                         // fall
    north ? ['snow', 'snow', 'clear', 'fog', 'snow'] : ['clear', 'rain', 'fog', 'clear', 'rain'],  // winter
  ][s];
  const kind = table[Math.floor(Math.random() * table.length)];
  S.weather = { kind, until: S.time + 90 + Math.random() * 120 };
  if (kind !== 'clear') toast(`Weather: ${WEATHER[kind].name}. ${WEATHER[kind].desc}`, '');
}
const EVENTS = {
  fair: { name: 'Street Fair', desc: 'Crowds downtown: sale prices +20% here.', len: 120, seasons: [0, 2] },
  market: { name: 'Holiday Market', desc: 'Everyone is shopping: sale prices +15% here.', len: 120, seasons: [3] },
  parade: { name: 'Fourth of July Parade', desc: 'Too much going on: patrol cars can’t spot you.', len: 90, seasons: [1] },
  crackdown: { name: 'Police Crackdown', desc: 'Double patrols and heat builds 50% faster here.', len: 120, seasons: [0, 1, 2, 3] },
  tourists: { name: 'Tourist Bus', desc: 'Tourists in town: every contact’s demand refilled, prices +10%.', len: 90, seasons: [0, 1, 2, 3] },
};
const eventHere = id => S.event && S.event.id === id && S.event.city === S.city && S.time < S.event.until;
const eventSaleMul = () => eventHere('fair') ? 1.2 : eventHere('market') ? 1.15 : eventHere('tourists') ? 1.1 : 1;
const eventHeatMul = () => (eventHere('crackdown') ? 1.5 : 1) * ((S.weather && S.weather.kind) === 'heat' ? 1.1 : 1);
const spotImmune = () => eventHere('parade') || (has('scanner') && driving());
function startEvent() {
  const s = season();
  const pool = Object.keys(EVENTS).filter(k => EVENTS[k].seasons.includes(s));
  const id = pool[Math.floor(Math.random() * pool.length)], ev = EVENTS[id];
  S.event = { id, city: S.city, until: S.time + ev.len };
  S.seen.events[id] = true;
  if (id === 'tourists') for (const b of BUYERS) S.buyers[b.id].demand = b.max;
  if (id === 'crackdown' && MAP && MAP.city === S.city) {  // extra patrol cars for the duration
    const roads = [];
    for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (MAP.grid[y][x] === 'road') roads.push([x, y]);
    for (let i = 0; i < 1 + cityIdx() * 2 && roads.length; i++) {
      const [x, y] = roads[Math.floor(Math.random() * roads.length)];
      MAP.cops.push({ x, y, tx: x, ty: y, d: [1, 0], extra: true });
    }
  }
  toast(`EVENT in ${CITY[S.city].name}: ${ev.name}! ${ev.desc}`, 'good');
}
function endEvent() {
  if (S.event && S.event.id === 'crackdown' && MAP) MAP.cops = MAP.cops.filter(c => !c.extra);
  S.event = null;
}

// ------------------------------------------------------------------ 9. crew
const CREW = {
  runner: { name: 'Runner', hire: 2500, wage: 20, desc: 'Handles delivery and courier jobs for you ~45s after you take them (keeps 20%).' },
  lookout: { name: 'Lookout', hire: 4000, wage: 30, desc: 'Warns you before a raid and halves heat from patrol cars.' },
  accountant: { name: 'Accountant', hire: 10000, wage: 60, desc: 'Launders a few stacks every minute at the Laundromat rate, no heat.' },
  dealer: { name: 'Dealer', hire: 6000, wage: 40, desc: 'Sells your stacks for you, automatically, to your best-paying contact. Keeps a 10% cut.' },
};
function crewHtml() {
  let h = `<h4>Crew for hire</h4>`;
  for (const [id, c] of Object.entries(CREW)) {
    const hired = S.crew[id];
    h += `<div class="deal ${hired ? 'own' : ''}"><div><div class="dn">${c.name} <span class="ld">(${fmt(c.wage)}/min)</span></div><div class="ld">${c.desc}</div></div>` +
      (hired ? btn(`crew:fire:${id}`, 'Let go', true, 'small') : btn(`crew:hire:${id}`, fmtK(c.hire), S.cash >= c.hire, 'small gold')) + `</div>`;
  }
  return h;
}
function crewAct(what, id) {
  const c = CREW[id];
  if (!c) return;
  if (what === 'hire' && !S.crew[id] && S.cash >= c.hire) { S.cash -= c.hire; S.crew[id] = { since: S.time }; toast(`${c.name} joined your crew.`, 'good'); logCrew(id, 'Joined the crew.'); }
  if (what === 'fire' && S.crew[id]) { delete S.crew[id]; toast(`You let the ${c.name.toLowerCase()} go.`, ''); logCrew(id, 'Left the crew.'); }
}
let wageT = 0, washT = 0, lookoutWarned = {};
function crewTick(dt) {
  wageT += dt; washT += dt;
  if (wageT >= 60) {
    wageT = 0;
    for (const [id, c] of Object.entries(CREW)) if (S.crew[id]) {
      const wage = Math.round(c.wage * (has('pizzadeal') ? 0.75 : 1));
      if (S.cash >= wage) S.cash -= wage;
      else { delete S.crew[id]; toast(`Your ${c.name.toLowerCase()} quit: you couldn't pay them.`, 'bad'); logCrew(id, 'Quit. You couldn\u2019t make payroll.'); }
    }
  }
  if (S.crew.accountant && washT >= 60) {
    washT = 0;
    const n = Math.min(Math.floor(S.inv.stack), 5 * (1 + cityIdx()));
    if (n > 0) {
      const got = n * washPrice('stack');
      S.inv.stack -= n; S.cash += loanCut(got); S.earned += got; S.stats.washed += n; S.stats.crewWashed += n;
      toast(`Your accountant laundered ${n} stacks: +${fmt(got)}`, 'good');
      logCrew('accountant', `Laundered ${n} stacks for ${fmt(got)}.`);
    }
  }
  if (S.crew.runner) for (const j of [...S.jobs.active]) {
    if (!['deliver', 'courier'].includes(j.type)) continue;
    j.runnerT = (j.runnerT || 0) + dt;
    if (j.runnerT < 45) continue;
    if (j.type === 'deliver') { if (S.inv[j.kind] < j.n) continue; S.inv[j.kind] -= j.n; }
    const full = j.reward;
    j.reward = Math.round(full * 0.8);
    finishJob(j); S.stats.crewJobs++;
    toast(`Your runner finished "${j.title}".`, 'good');
    logCrew('runner', `Finished "${j.title}" (+${fmt(j.reward)}).`);
  }
  if (S.crew.lookout) for (const [id, ct] of Object.entries(S.cities)) {
    if (!ct.owned) continue;
    if (ct.heat >= 80 && !lookoutWarned[id]) { lookoutWarned[id] = true; S.stats.lookoutWarn++; logCrew('lookout', `Warned you: ${CITY[id].name} heat at ${Math.floor(ct.heat)}%.`); showModal('LOOKOUT WARNING', `Your lookout in ${CITY[id].name} says the cops are circling (${Math.floor(ct.heat)}% heat). Lie low, bribe someone, or move your stacks into safes!`); }
    if (ct.heat < 60) lookoutWarned[id] = false;
  }
}
const patrolHeatMul = () => (S.crew && S.crew.lookout ? 0.5 : 1) * eventHeatMul();

// ------------------------------------------------------------------ dealer (auto-seller) & the Crew tab
const DEALER_LEVELS = [
  { every: 5, n: 2, cost: 0, name: 'Corner Dealer' },
  { every: 4, n: 4, cost: 25000, name: 'Street Dealer' },
  { every: 3, n: 8, cost: 150000, name: 'Distributor' },
];
const DEALER_CUT = 0.1;
const crewLog = [];
function logCrew(who, msg) {
  crewLog.unshift({ t: S.time, who, msg });
  if (crewLog.length > 14) crewLog.pop();
}
let dealT = 0;
function dealerStatus() {
  const d = S.dealer;
  if (!S.crew.dealer) return 'Not hired.';
  if (cs().heat >= d.heatCap) return `Laying low: ${CITY[S.city].name} heat ${Math.floor(cs().heat)}% ≥ ${d.heatCap}%.`;
  const kinds = d.kind === 'both' ? ['pstack', 'stack'] : [d.kind];
  if (kinds.every(k => S.inv[k] <= d.keep)) return `Nothing to sell (keeping ${d.keep} in reserve).`;
  if (!BUYERS.some(b => S.buyers[b.id].hired && S.buyers[b.id].demand >= 1)) return 'Your contacts are stocked up. Waiting for demand.';
  return `Selling in ${CITY[S.city].name}.`;
}
function dealerTick(dt) {
  if (!S.crew.dealer) return;
  const d = S.dealer, lv = DEALER_LEVELS[d.level - 1];
  dealT += dt;
  if (dealT < lv.every * (has('encrypted') ? 0.66 : 1)) return;
  dealT = 0;
  if (cs().heat >= d.heatCap) return;
  let left = lv.n;
  for (const kind of d.kind === 'both' ? ['pstack', 'stack'] : [d.kind]) {
    while (left > 0 && S.inv[kind] > d.keep) {
      // best price among contacts that still want some
      const best = BUYERS.filter(b => S.buyers[b.id].hired && S.buyers[b.id].demand >= 1)
        .sort((a, b) => (kind === 'pstack' ? b.pbase : b.base) * S.buyers[b.id].mult - (kind === 'pstack' ? a.pbase : a.base) * S.buyers[a.id].mult)[0];
      if (!best) return;
      const before = S.inv[kind];
      const got = sell(best.id, kind, Math.min(left, Math.floor(S.inv[kind] - d.keep)));
      const n = before - S.inv[kind];
      if (!got || !n) break;
      const cut = Math.round(got * DEALER_CUT);
      S.cash -= cut; left -= n;
      d.sold += n; d.earned += got - cut;
      logCrew('dealer', `Sold ${n} ${kind === 'pstack' ? 'premium ' : ''}stack${n > 1 ? 's' : ''} to ${best.name} for ${fmt(got)} (kept ${fmt(cut)})`);
      if (cs().heat >= d.heatCap) return;
    }
  }
}
function crewCard(id) {
  const c = CREW[id], hired = S.crew[id], d = S.dealer;
  const seg = (key, opts) => `<div class="seg">` + opts.map(([v, label]) =>
    `<button data-crew="set:${key}:${v}" class="${String(d[key]) === String(v) ? 'on' : ''}">${label}</button>`).join('') + `</div>`;
  let stats = '', status = '';
  if (id === 'runner') stats = `Jobs finished: <b>${S.stats.crewJobs}</b>`;
  if (id === 'lookout') stats = `Warnings given: <b>${S.stats.lookoutWarn || 0}</b>`;
  if (id === 'accountant') stats = `Stacks laundered: <b>${S.stats.crewWashed}</b>`;
  if (id === 'dealer') {
    stats = `Stacks sold: <b>${d.sold}</b> · Earned you: <b>${fmt(d.earned)}</b>`;
    status = `<div class="cstat">${hired ? dealerStatus() : ''}</div>`;
  }
  let h = `<div class="crewcard ${hired ? 'hired' : ''}"><img class="por" src="assets/buyers/crew_${id}.png" alt=""><div class="cb">` +
    `<div class="cn">${id === 'dealer' && hired ? DEALER_LEVELS[d.level - 1].name : c.name}<span class="wage">${fmt(c.wage)}/min</span></div>` +
    `<div class="ld">${c.desc}</div>${status}<div class="ld cs">${stats}</div>`;
  if (id === 'dealer' && hired) {
    const next = DEALER_LEVELS[d.level];
    h += `<div class="opts"><span>Sell</span>${seg('kind', [['stack', 'Regular'], ['pstack', 'Premium'], ['both', 'Both']])}</div>` +
      `<div class="opts"><span>Stop at heat</span>${seg('heatCap', [[50, '50%'], [70, '70%'], [90, '90%'], [101, 'Never']])}</div>` +
      `<div class="opts"><span>Keep in reserve</span>${seg('keep', [[0, '0'], [10, '10'], [25, '25'], [50, '50']])}</div>` +
      `<div class="ld">Sells ${DEALER_LEVELS[d.level - 1].n} stacks every ${DEALER_LEVELS[d.level - 1].every}s to your best-paying contact in the city you're in, keeping ${DEALER_CUT * 100}%. Sales draw heat like yours do.</div>` +
      (next ? `<button class="btn small gold" data-crew="upgrade:dealer" ${S.cash < next.cost ? 'disabled' : ''}>Promote to ${next.name} (${next.n}/${next.every}s) — ${fmtK(next.cost)}</button>` : '');
  }
  h += `<div class="acts">` + (hired ? `<button class="btn small" data-crew="fire:${id}">Let go</button>`
    : `<button class="btn small gold" data-crew="hire:${id}" ${S.cash < c.hire ? 'disabled' : ''}>Hire — ${fmtK(c.hire)}</button>`) + `</div></div></div>`;
  return h;
}
function renderCrew() {
  const hired = Object.keys(CREW).filter(k => S.crew[k]);
  const wages = hired.reduce((s, k) => s + CREW[k].wage, 0);
  let h = `<div class="crewhead"><h3 class="grp">Your crew (${hired.length}/${Object.keys(CREW).length})</h3><span class="ld">Wages: <b>${fmt(wages)}/min</b>. Anyone you can't pay quits.</span></div>`;
  h += `<div class="crewgrid">${Object.keys(CREW).map(crewCard).join('')}</div>`;
  h += `<h3 class="grp">Activity</h3><div class="crewlog">` + (crewLog.length ? crewLog.map(e =>
    `<div><span class="who">${CREW[e.who] ? CREW[e.who].name : e.who}</span> ${e.msg}</div>`).join('') : `<div class="ld">Nothing yet.</div>`) + `</div>`;
  setHTML($('crewView'), h);
}
$('crewView').addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-crew]');
  if (!b || b.disabled || e.button !== 0) return;
  const [a, k, v] = b.dataset.crew.split(':');
  if (a === 'hire' || a === 'fire') crewAct(a, k);
  else if (a === 'set') S.dealer[k] = k === 'kind' ? v : +v;
  else if (a === 'upgrade') {
    const next = DEALER_LEVELS[S.dealer.level];
    if (next && S.cash >= next.cost) { S.cash -= next.cost; S.dealer.level++; logCrew('dealer', `Promoted to ${next.name}.`); }
  }
  renderCrew(); renderTop();
});

// ------------------------------------------------------------------ 10. achievements & stats
const ownedCities = () => Object.values(S.cities).filter(c => c.owned).length;
const ACH = [
  ['first_stack', 'First Batch', 'Make your first cash stack.', () => S.stats.made + S.stats.pmade >= 1],
  ['first_sale', 'Open for Business', 'Sell a stack.', () => S.stats.sold >= 1],
  ['sold100', 'Moving Weight', 'Sell 100 stacks.', () => S.stats.sold >= 100],
  ['sold1000', 'Distribution Network', 'Sell 1,000 stacks.', () => S.stats.sold >= 1000],
  ['million', 'Millionaire', 'Earn $1,000,000 in total.', () => S.earned >= 1e6],
  ['tenmillion', 'Kingpin in Training', 'Earn $10,000,000 in total.', () => S.earned >= 1e7],
  ['raided', 'Survivor', 'Live through a police raid.', () => S.raids >= 1],
  ['clean', 'Clean Record', 'Go 10 minutes without a raid.', () => S.stats.noRaidT >= 600],
  ['explorer', 'Local Expert', 'Visit 12 different places on the City Map.', () => Object.keys(S.stats.visited).length >= 12],
  ['globe', 'Coast to Coast', 'Own a hideout in all 5 cities.', () => ownedCities() >= 5],
  ['birds', 'Bird Scarer', 'Scatter 50 birds.', () => S.stats.birds >= 50],
  ['walker', 'Street Smart', 'Walk 2,000 tiles.', () => S.stats.walked >= 2000],
  ['driver', 'Road Warrior', 'Drive 1,000 tiles.', () => S.stats.driven >= 1000],
  ['redlight', 'Red Light Runner', 'Run 10 red lights.', () => S.stats.redlights >= 10],
  ['finder', 'Finders Keepers', 'Pick up $1,000 off the sidewalks.', () => S.stats.found >= 1000],
  ['gambler', 'High Roller', 'Win 10 bets at the Casino.', () => S.stats.betsWon >= 10],
  ['jobs25', 'Fixer', 'Finish 25 side jobs.', () => S.stats.jobs >= 25],
  ['wash500', 'Squeaky Clean', 'Wash 500 stacks.', () => S.stats.washed >= 500],
  ['crew', 'Crew Boss', 'Have your whole crew at once.', () => Object.keys(CREW).every(k => S.crew[k])],
  ['dealer', 'Hands Off', 'Let your dealer sell 500 stacks for you.', () => S.dealer.sold >= 500],
  ['seasons', 'Four Seasons', 'See all four seasons.', () => Object.keys(S.seen.seasons).length >= 4],
  ['events', 'Party Animal', 'Be around for 3 different city events.', () => Object.keys(S.seen.events).length >= 3],
  ['deals10', 'Well Connected', 'Own 10 deals.', () => Object.keys(S.upg).length >= 10],
  ['fashion', 'Fashionista', 'Own 5 different fits.', () => Object.keys(S.fitsOwned || {}).length >= 5],
  ['royalty', 'Your Highness', 'Discover the secret princess fit.', () => !!(S.fitsOwned && S.fitsOwned.princess)],
  ['uwu', 'Officer, uwu', 'Discover the secret maid outfit.', () => !!(S.fitsOwned && S.fitsOwned.maid)],
  ['biggie', 'Supersize Me', 'Order something special at the Diner or the Pizzeria.', () => !!S.everBig],
];
function checkAch() {
  for (const [id, name, desc, test] of ACH) if (!S.ach[id] && test()) {
    S.ach[id] = Math.max(1, Math.floor(S.time));  // never 0: 0 would read as "not earned"
    toast(`🏆 Achievement: ${name}: ${desc}`, 'good');
  }
}
function statsHtml() {
  const t = Math.floor(S.time), hh = Math.floor(t / 3600), mm = Math.floor(t / 60) % 60;
  const rows = [
    ['Time played', `${hh}h ${mm}m`], ['Total earned', fmt(S.earned)], ['Stacks made', `${S.stats.made} + ${S.stats.pmade} premium`],
    ['Stacks sold', S.stats.sold], ['Stacks washed', S.stats.washed], ['Raids survived', S.raids], ['Side jobs', S.stats.jobs],
    ['Bribes paid', S.stats.bribes], ['Bets won / lost', `${S.stats.betsWon} / ${S.stats.betsLost}`], ['Cash found', fmt(S.stats.found)],
    ['Tiles walked', S.stats.walked], ['Jumps', S.stats.jumps || 0], ['Tiles driven', S.stats.driven], ['Red lights run', S.stats.redlights], ['Birds scattered', S.stats.birds],
    ['Deals owned', `${Object.keys(S.upg).length}/${DEALS.length}`], ['Cities', `${ownedCities()}/5`],
  ];
  let h = `<h3 class="grp">Stats</h3><div class="stats">` + rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('') + `</div>`;
  h += S.creditsSeen ? `<div class="row"><button class="btn small gold" data-credits="1">▶ Watch the credits again</button></div>`
    : `<div class="ld">The end: own all 5 cities, every property in them, and $10,000,000 in cash.</div>`;
  const got = ACH.filter(a => S.ach[a[0]]).length;
  h += `<h3 class="grp">Achievements (${got}/${ACH.length})</h3>`;
  const SECRET_ACH = ['stranger', 'collector', 'royalty', 'uwu', 'biggie', 'outline', 'purple', 'uwupurple', 'honored'];  // stay hidden until you earn them
  h += ACH.map(([id, name, desc]) => { const hide = SECRET_ACH.includes(id) && !S.ach[id];
    return `<div class="ach ${S.ach[id] ? 'got' : ''}"><span class="tro">${S.ach[id] ? '🏆' : '🔒'}</span><div><div class="qn">${hide ? '???' : name}</div><div class="ld">${hide ? 'Secret achievement.' : desc}</div></div></div>`; }).join('');
  const crew = Object.keys(CREW).filter(k => S.crew[k]);
  h += `<h3 class="grp">Crew</h3>` + (crew.length ? crew.map(k => `<div class="quest done"><div class="qn">${CREW[k].name}</div><div class="ld">${CREW[k].desc}</div></div>`).join('')
    : `<div class="ld">Nobody yet. Hire crew at the <b>Diner</b>.</div>`);
  return h;
}

// ------------------------------------------------------------------ 12. minimap icons & waypoints
function setWaypoint(loc, quiet) {
  const m = ensureMap(), b = m.blocks.find(q => q.loc === loc);
  if (!b) return;
  m.waypoint = loc;
  if (!m.open) {
    let goal = b.door;
    if (driving()) {  // drive to the road tile nearest the door
      let best = null, bd = 1e9;
      for (let y = b.y0 - 4; y <= b.y0 + 6; y++) for (let x = b.bx - 4; x <= b.bx + 6; x++)
        if (drivable(x, y)) { const d = Math.abs(x - b.entry[0]) + Math.abs(y - b.entry[1]); if (d < bd) { bd = d; best = [x, y]; } }
      goal = best || goal;
    }
    m.path = bfs(m.p.tx, m.p.ty, ...goal);
  }
  if (!quiet) toast(`Waypoint: ${LOC[loc].name}`, '');
}
function renderGoto() {
  const m = MAP;
  if (!m) return;
  const key = m.city + ':' + m.blocks.length;
  const sel = $('gotoSel');
  if (sel.dataset.key !== key) {
    sel.dataset.key = key;
    sel.innerHTML = `<option value="">Go to…</option>` + m.blocks.filter(b => b.loc).map(b => b.loc)
      .sort((a, b) => LOC[a].name.localeCompare(LOC[b].name)).map(l => `<option value="${l}">${LOC[l].name}</option>`).join('');
  }
}
$('gotoSel').onchange = e => { if (e.target.value) setWaypoint(e.target.value); e.target.value = ''; e.target.blur(); };
$('carBtn').onclick = () => toggleCar();
$('wardBtn').onclick = () => openWardrobe();
function drawMinimapIcons(g, mi) {
  const m = MAP;
  for (const b of m.blocks) if (b.loc) {
    const x = mi.x0 + (b.bx + 1.5) * MT * mi.s, y = mi.y0 + (b.y0 + 1) * MT * mi.s;
    g.fillStyle = b.loc === 'hideout' ? '#7fc46a' : b.loc === m.waypoint ? '#f2c53d' : '#ffffff';
    g.strokeStyle = '#000'; g.lineWidth = 1;
    g.fillRect(x - 2.5, y - 2.5, 5, 5); g.strokeRect(x - 2.5, y - 2.5, 5, 5);
  }
}
// arrow at the screen edge pointing to the waypoint when it's off screen; marker over it when on screen
function drawWaypoint(g) {
  const m = MAP;
  if (!m.waypoint) return;
  const b = m.blocks.find(q => q.loc === m.waypoint);
  if (!b) return;
  const tx = (b.bx + 1.5) * MT - m.cam.x, ty = b.y0 * MT - m.cam.y;
  if (Math.hypot(m.p.x - b.entry[0], m.p.y - b.entry[1]) < 1.2) { m.waypoint = null; return; }
  const W = mcv.width, H = mcv.height;
  if (tx > 0 && tx < W && ty > 0 && ty < H) {
    const bob = Math.sin(mapAnim * 6) * 3;
    g.fillStyle = '#f2c53d'; g.strokeStyle = '#000'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(tx, ty - 22 + bob); g.lineTo(tx - 9, ty - 36 + bob); g.lineTo(tx + 9, ty - 36 + bob); g.closePath(); g.fill(); g.stroke();
    return;
  }
  const cx = W / 2, cy = H / 2, ang = Math.atan2(ty - cy, tx - cx);
  const k = Math.min((W / 2 - 26) / Math.abs(Math.cos(ang) || 1e-6), (H / 2 - 26) / Math.abs(Math.sin(ang) || 1e-6));
  const ax = cx + Math.cos(ang) * k, ay = cy + Math.sin(ang) * k;
  g.save(); g.translate(ax, ay); g.rotate(ang);
  g.fillStyle = '#f2c53d'; g.strokeStyle = '#000'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(16, 0); g.lineTo(-10, -11); g.lineTo(-4, 0); g.lineTo(-10, 11); g.closePath(); g.fill(); g.stroke();
  g.restore();
  g.font = '16px VT323, monospace'; g.textAlign = 'center'; g.fillStyle = '#000b';
  const label = LOC[m.waypoint].name, lw = g.measureText(label).width + 8;
  const lx = Math.max(lw / 2 + 4, Math.min(W - lw / 2 - 4, ax - Math.cos(ang) * 30)), ly = Math.max(14, Math.min(H - 14, ay - Math.sin(ang) * 30));
  g.fillRect(lx - lw / 2, ly - 9, lw, 18); g.fillStyle = '#ffe9a3'; g.fillText(label, lx, ly + 1);
}

// ------------------------------------------------------------------ weather & season drawing
let flakes = null;
function drawWeather(g, dt) {
  if (MAP.interior) return;
  const W = mcv.width, H = mcv.height, kind = S.weather.kind, s = season();
  // season tint
  const tint = ['rgba(120,220,120,0.04)', 'rgba(255,200,80,0.05)', 'rgba(220,120,40,0.08)', 'rgba(200,225,255,0.12)'][s];
  g.fillStyle = tint; g.fillRect(0, 0, W, H);
  if (!flakes) flakes = Array.from({ length: 140 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 0.6 + Math.random() * 0.8 }));
  if (kind === 'rain') {
    g.fillStyle = 'rgba(40,60,110,0.18)'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(180,210,255,0.55)'; g.lineWidth = 1;
    g.beginPath();
    for (const f of flakes) {
      f.y += 700 * f.v * dt; f.x -= 120 * f.v * dt;
      if (f.y > H) { f.y -= H + 20; f.x = Math.random() * (W + 100); }
      if (f.x < -10) f.x += W + 20;
      g.moveTo(f.x, f.y); g.lineTo(f.x - 4, f.y + 14);
    }
    g.stroke();
  } else if (kind === 'snow') {
    g.fillStyle = 'rgba(230,240,255,0.14)'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (const f of flakes) {
      f.y += 60 * f.v * dt; f.x += Math.sin(mapAnim * 2 + f.v * 10) * 20 * dt;
      if (f.y > H) { f.y -= H + 10; f.x = Math.random() * W; }
      g.fillRect(f.x, f.y, f.v > 1 ? 3 : 2, f.v > 1 ? 3 : 2);
    }
  } else if (kind === 'fog') {
    for (let i = 0; i < 3; i++) {
      const off = (mapAnim * (10 + i * 6)) % W;
      const grd = g.createLinearGradient(0, 0, W, 0);
      grd.addColorStop(0, 'rgba(220,220,230,0)'); grd.addColorStop(0.5, 'rgba(220,220,230,0.22)'); grd.addColorStop(1, 'rgba(220,220,230,0)');
      g.fillStyle = grd; g.save(); g.translate(off - W / 2, 0); g.fillRect(0, 0, W, H); g.translate(-W, 0); g.fillRect(0, 0, W, H); g.restore();
    }
  } else if (kind === 'heat') {
    g.fillStyle = `rgba(255,170,60,${0.08 + Math.sin(mapAnim * 2) * 0.03})`; g.fillRect(0, 0, W, H);
  }
}
function renderHud() {
  const w = WEATHER[S.weather.kind];
  const txt = `${w.icon} ${SEASONS[season()]} · ${w.name}`;
  if ($('weatherHud').textContent !== txt) { $('weatherHud').textContent = txt; $('weatherHud').title = w.desc; }
  const car = has('car') ? (driving() ? 'Get out (C)' : 'Drive (C)') : '';
  $('carBtn').hidden = !car;
  if ($('carBtn').textContent !== car) $('carBtn').textContent = car;
  const ev = S.event && S.time < S.event.until ? S.event : null;
  const bn = $('eventBanner');
  bn.hidden = !ev;
  if (ev) {
    const txt2 = `${EVENTS[ev.id].name} in ${CITY[ev.city].name} — ${EVENTS[ev.id].desc} (${Math.ceil(ev.until - S.time)}s)`;
    if (bn.textContent !== txt2) bn.textContent = txt2;
  }
}

// ------------------------------------------------------------------ per-frame hook
let lastRaids = -1;
function moreTick(dt) {
  if (lastRaids < 0) lastRaids = S.raids;
  if (S.raids !== lastRaids) { lastRaids = S.raids; S.stats.noRaidT = 0; } else S.stats.noRaidT += dt;
  redCd -= dt; bumpCd -= dt;
  S.seen.seasons[season()] = true;
  if (S.time >= S.weather.until) rollWeather();
  if (S.event && S.time >= S.event.until) endEvent();
  if (!S.event && S.time >= S.eventNext) { startEvent(); S.eventNext = S.time + 200 + Math.random() * 160; }
  crewTick(dt);
  dealerTick(dt);
  checkAch();
}
