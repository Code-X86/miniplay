'use strict';
// Counterfeit Tycoon 2 — City Map, locations, deals, services, quests and side jobs.
// Loaded after game.js; shares its globals (S, $, toast, fmt, CITIES, ...).

// ------------------------------------------------------------------ locations
const LOCS = [
  { id: 'hideout', name: 'Your Hideout', desc: 'Home sweet home. Step inside to manage your machines.' },
  { id: 'store', name: 'Office Supply Store', desc: 'Paper, ink and a manager who never asks questions.' },
  { id: 'gas', name: 'Gas Station', desc: 'Fuel for the generators and snacks for the road.' },
  { id: 'alley', name: 'Dark Alley', desc: 'Shady deals and shadier jobs. Watch your back.' },
  { id: 'bank', name: 'Bank', desc: 'Loans for "small business owners" and a very private vault.' },
  { id: 'police', name: 'Police Station', desc: 'Every badge has a price. Some are cheaper than others.' },
  { id: 'pawn', name: 'Pawn Shop', desc: 'Second-hand gear and connections to cheap equipment.' },
  { id: 'print', name: 'Print Shop', desc: 'Legit printers who can tune up your machines.' },
  { id: 'casino', name: 'Casino', desc: 'Double or nothing. The house usually wins.' },
  { id: 'diner', name: 'Diner', desc: 'Cheap coffee, a job board and all the town gossip.' },
  { id: 'laundro', name: 'Laundromat', desc: 'Wash your stacks into clean cash. No heat, lower pay.' },
  { id: 'bus', name: 'Bus Station', desc: 'Tickets to every city in your network.' },
  // bigger cities add their own shops (and keep the ones from smaller cities)
  { id: 'mill', city: 1, name: 'Paper Mill', desc: 'Straight from the source. Paper by the ton.' },
  { id: 'hardware', city: 1, name: 'Hardware Store', desc: 'Wiring, steel doors and duct tape.' },
  { id: 'tattoo', city: 1, name: 'Tattoo Parlor', desc: 'Front for a local street crew. They pay big for dirty work.' },
  { id: 'junkyard', city: 2, name: 'Junkyard', desc: 'Scrap engines and things people wanted to disappear.' },
  { id: 'chopshop', city: 2, name: 'Chop Shop', desc: 'Getaway cars and plates that never match.' },
  { id: 'motel', city: 2, name: 'Motel', desc: 'Cash only. No names. Great for laying low.' },
  { id: 'docks', city: 3, name: 'Docks', desc: 'Ship your stacks across the lake to foreign buyers.' },
  { id: 'lawfirm', city: 3, name: 'Law Firm', desc: 'Expensive suits who make charges disappear.' },
  { id: 'nightclub', city: 3, name: 'Nightclub', desc: 'Loud music, dim lights, very clean books.' },
  { id: 'refinery', city: 4, name: 'Refinery', desc: 'Oil money and all the power you could want.' },
  { id: 'airstrip', city: 4, name: 'Private Airstrip', desc: 'Fly whole pallets of product to the cartel.' },
  { id: 'country', city: 4, name: 'Country Club', desc: 'Where senators and oilmen make deals over golf.' },
  { id: 'barber', name: 'Barber Shop', desc: 'A fresh cut makes you look like an honest citizen.' },
  { id: 'pizza', name: 'Pizzeria', desc: 'Nothing motivates a crew like free pizza.' },
  { id: 'arcade', name: 'Arcade', desc: 'Claw machines, blinking lights and token change.' },
  { id: 'bar', name: 'Bar', desc: 'Buy a round and everybody likes you a little more.' },
  { id: 'gym', name: 'Gym', desc: 'Get your legs in shape for all that running.' },
  { id: 'hotel', city: 1, name: 'Hotel', desc: 'A suite on a quiet floor. No questions asked.' },
  { id: 'library', city: 1, name: 'Library', desc: 'Free books on chemistry, law and printing. Very educational.' },
  { id: 'techstore', city: 2, name: 'Tech Store', desc: 'Phones, burners and encrypted everything.' },
  { id: 'gallery', city: 3, name: 'Art Gallery', desc: 'Modern art: nobody knows what it\u2019s worth. Perfect for washing money.' },
  { id: 'cardealer', city: 4, name: 'Car Dealership', desc: 'Upgrade your ride.' },
];
for (const l of LOCS) l.city = l.city || 0;
// non-enterable scenery that fills out the bigger maps
const LANDMARKS = { gary: 'Steel Mill', scranton: 'Coal Breaker', flint: 'Water Tower', toledo: 'Lighthouse', tulsa: 'Oil Derrick' };
const cityLocs = (id = S.city) => LOCS.filter(l => l.city <= cityIdx(id));
const LOC = Object.fromEntries(LOCS.map(l => [l.id, l]));

// Permanent upgrades bought at locations. `city` is the smallest city (index) that sells it,
// so bigger cities have better deals.
const DEALS = [
  { id: 'paper1', loc: 'store', city: 0, cost: 1500, name: 'Bulk Paper Contract', desc: 'Paper supply fees −50%.' },
  { id: 'ink1', loc: 'store', city: 0, cost: 2000, name: 'Ink Wholesale Account', desc: 'Ink supply fees −50%.' },
  { id: 'locker', loc: 'store', city: 0, cost: 4000, name: 'Storage Locker', desc: '+150 material storage.' },
  { id: 'mill', loc: 'store', city: 2, cost: 60000, name: 'Paper Mill Direct', desc: 'All supply fees another −50%.' },
  { id: 'suit', loc: 'store', city: 3, cost: 250000, name: 'Tailored Suits', desc: 'Buyers trust you. Sale prices +10%.' },
  { id: 'car', loc: 'gas', city: 0, cost: 5000, name: 'Beater Car', desc: 'Your own ride: drive the streets twice as fast. Press C next to a road.' },
  { id: 'drink', loc: 'gas', city: 0, cost: 300, name: 'Energy Drink Habit', desc: 'Walk 35% faster on the map.' },
  { id: 'fuel1', loc: 'gas', city: 0, cost: 3000, name: 'Fuel Card', desc: 'Generators make +25% power.' },
  { id: 'fuel2', loc: 'gas', city: 1, cost: 40000, name: 'Diesel Contract', desc: 'Generators make another +25% power.' },
  { id: 'tanker', loc: 'gas', city: 3, cost: 600000, name: 'Tanker Hookup', desc: 'Generators make another +50% power.' },
  { id: 'lookouts', loc: 'alley', city: 0, cost: 2500, name: 'Corner Lookouts', desc: 'Heat drops 0.3/s faster in every city.' },
  { id: 'ids', loc: 'alley', city: 0, cost: 8000, name: 'Fake IDs', desc: 'Raid fines drop from 15% to 5% of your cash.' },
  { id: 'uvink', loc: 'alley', city: 1, cost: 20000, name: 'Stolen UV Ink', desc: 'UV Stampers work 2x faster.' },
  { id: 'burner', loc: 'alley', city: 2, cost: 80000, name: 'Burner Phones', desc: 'Sale prices +10%.' },
  { id: 'ghost', loc: 'alley', city: 4, cost: 1500000, name: 'Ghost Network', desc: 'Raids seize 30% of stacks instead of 60%.' },
  { id: 'box1', loc: 'bank', city: 0, cost: 12000, name: 'Safe Deposit Box', desc: '+40 raid-proof stack storage.' },
  { id: 'box2', loc: 'bank', city: 2, cost: 300000, name: 'Private Vault Room', desc: '+200 raid-proof stack storage.' },
  { id: 'offshore', loc: 'bank', city: 4, cost: 2000000, name: 'Offshore Account', desc: 'Raids can no longer fine your cash.' },
  { id: 'badge', loc: 'police', city: 1, cost: 25000, name: 'Friend on the Force', desc: 'Heat drops 0.6/s faster in every city.' },
  { id: 'chief', loc: 'police', city: 3, cost: 900000, name: 'Chief on the Payroll', desc: 'Heat drops 1.5/s faster in every city.' },
  { id: 'pawn1', loc: 'pawn', city: 0, cost: 5000, name: 'Pawn Connections', desc: 'All machines cost 15% less.' },
  { id: 'bike', loc: 'pawn', city: 0, cost: 1200, name: 'Used Moped', desc: 'Walk 60% faster on the map.' },
  { id: 'pawn2', loc: 'pawn', city: 2, cost: 150000, name: 'Wholesale Fence', desc: 'All machines cost another 15% less.' },
  { id: 'tune1', loc: 'print', city: 0, cost: 4000, name: 'Printer Tune-up', desc: 'Printers and presses work 25% faster.' },
  { id: 'tune2', loc: 'print', city: 1, cost: 10000, name: 'Sharpened Blades', desc: 'Cutters, counters and bundlers work 25% faster.' },
  { id: 'tune3', loc: 'print', city: 3, cost: 400000, name: 'Pro Maintenance Plan', desc: 'Every machine works 20% faster.' },
  { id: 'vip', loc: 'casino', city: 1, cost: 50000, name: 'VIP Card', desc: 'Better odds: win 50% of bets instead of 45%.' },
  { id: 'bigwash', loc: 'laundro', city: 0, cost: 5000, name: 'Bigger Machines', desc: 'Wash 3x as many stacks per load.' },
  { id: 'soap', loc: 'laundro', city: 1, cost: 15000, name: 'Industrial Soap', desc: 'Washing pays 75% instead of 55%.' },
  { id: 'fade', loc: 'barber', city: 0, cost: 3000, name: 'Clean Cut', desc: 'Patrol cars have a harder time spotting you (−25% range).' },
  { id: 'pizzadeal', loc: 'pizza', city: 0, cost: 6000, name: 'Pizza Contract', desc: 'Your crew\u2019s wages drop 25%.' },
  { id: 'tokens', loc: 'arcade', city: 0, cost: 8000, name: 'Token Laundering', desc: 'Washing and your accountant pay +10% more.' },
  { id: 'regular', loc: 'bar', city: 0, cost: 5000, name: 'Bar Regular', desc: 'Everybody knows your name: contacts restock 20% faster.' },
  { id: 'membership', loc: 'gym', city: 0, cost: 4000, name: 'Gym Membership', desc: 'Walk 15% faster, all the time.' },
  { id: 'suite', loc: 'hotel', city: 1, cost: 60000, name: 'Penthouse Stash', desc: '+150 raid-proof stack storage.' },
  { id: 'chem', loc: 'library', city: 1, cost: 25000, name: 'Chemistry Books', desc: 'UV Stampers work 30% faster.' },
  { id: 'encrypted', loc: 'techstore', city: 2, cost: 120000, name: 'Encrypted Phones', desc: 'Your dealer sells 50% faster.' },
  { id: 'eye', loc: 'gallery', city: 3, cost: 700000, name: 'Collector\u2019s Eye', desc: 'Sale prices +5%.' },
  { id: 'sports', loc: 'cardealer', city: 4, cost: 1500000, name: 'Sports Car', desc: 'Your car is 60% faster.' },
  { id: 'armored', loc: 'cardealer', city: 4, cost: 3000000, name: 'Armored SUV', desc: 'Running red lights and bumping traffic adds no heat.' },
  { id: 'millcontract', loc: 'mill', city: 1, cost: 30000, name: 'Mill Contract', desc: 'Paper Crates and Pallets work 2x faster.' },
  { id: 'wiring', loc: 'hardware', city: 1, cost: 20000, name: 'Heavy Wiring', desc: 'Every property gets +30% base power.' },
  { id: 'doors', loc: 'hardware', city: 1, cost: 15000, name: 'Steel Doors', desc: '+30 raid-proof stack storage.' },
  { id: 'crew', loc: 'tattoo', city: 1, cost: 35000, name: 'Street Crew', desc: 'Heat drops 0.4/s faster in every city.' },
  { id: 'scrapgen', loc: 'junkyard', city: 2, cost: 90000, name: 'Rebuilt Engines', desc: 'Generators make another +30% power.' },
  { id: 'getaway', loc: 'chopshop', city: 2, cost: 60000, name: 'Getaway Car', desc: 'Engine swap: your car is 40% faster, and you walk 50% faster.' },
  { id: 'plates', loc: 'chopshop', city: 2, cost: 120000, name: 'Fake Plates', desc: 'Patrol cars that spot you add no heat.' },
  { id: 'safehouse', loc: 'motel', city: 2, cost: 200000, name: 'Safehouse Room', desc: '+120 raid-proof stack storage.' },
  { id: 'container', loc: 'docks', city: 3, cost: 500000, name: 'Container Lease', desc: 'Ship 3x as many stacks per boat.' },
  { id: 'lawyer', loc: 'lawfirm', city: 3, cost: 750000, name: 'Legal Retainer', desc: 'Raids no longer seize loose bills or sheets.' },
  { id: 'appeals', loc: 'lawfirm', city: 3, cost: 1200000, name: 'Appeals Team', desc: 'Raids seize 25% fewer stacks.' },
  { id: 'vipclub', loc: 'nightclub', city: 3, cost: 400000, name: 'Silent Partner', desc: 'The club washes 2x as many stacks per night.' },
  { id: 'oil', loc: 'refinery', city: 4, cost: 3000000, name: 'Oil Contract', desc: 'Generators make another +100% power.' },
  { id: 'pipeline', loc: 'refinery', city: 4, cost: 5000000, name: 'Pipeline Tap', desc: 'Every property gets another +100% base power.' },
  { id: 'jet', loc: 'airstrip', city: 4, cost: 4000000, name: 'Private Jet', desc: 'Cargo flights carry 2x as much.' },
  { id: 'mayor', loc: 'country', city: 4, cost: 6000000, name: 'Golf with the Mayor', desc: 'Sale prices +15%.' },
  { id: 'senator', loc: 'country', city: 4, cost: 10000000, name: "Senator's Favor", desc: 'Heat drops 3/s faster in every city.' },
];
const DEAL = Object.fromEntries(DEALS.map(d => [d.id, d]));
const has = id => !!S.upg[id];

// effects used by game.js
const PRINTERS = ['inkjet', 'laser', 'color_press', 'offset_press'];
const CUTTERS = ['cutter', 'guillotine', 'counter', 'bundler'];
function feeMul(type) {
  let f = 1;
  if (['paper_crate', 'paper_pallet'].includes(type) && has('paper1')) f *= 0.5;
  if (['ink_barrel', 'ink_tank'].includes(type) && has('ink1')) f *= 0.5;
  if (has('mill')) f *= 0.5;
  return f;
}
function speedMul(type) {
  let s = 1;
  if (has('tune1') && PRINTERS.includes(type)) s *= 1.25;
  if (has('tune2') && CUTTERS.includes(type)) s *= 1.25;
  if (has('uvink') && type === 'uv_stamper') s *= 2;
  if (has('millcontract') && ['paper_crate', 'paper_pallet'].includes(type)) s *= 2;
  if (has('ghostink') && (PRINTERS.includes(type) || type === 'uv_stamper')) s *= 1.25;
  if (has('chem') && type === 'uv_stamper') s *= 1.3;
  if (buffOn('pizza')) s *= 1.2;
  if (has('tune3')) s *= 1.2;
  return s;
}
const genMul = () => (has('fuel1') ? 1.25 : 1) * (has('fuel2') ? 1.25 : 1) * (has('tanker') ? 1.5 : 1) * (has('scrapgen') ? 1.3 : 1) * (has('oil') ? 2 : 1);
const propPowerMul = () => 1 + (has('wiring') ? 0.3 : 0) + (has('pipeline') ? 1 : 0);
const costMul = () => (has('pawn1') ? 0.85 : 1) * (has('pawn2') ? 0.85 : 1);
const machineCost = type => Math.round(M[type].cost * costMul());
const coolBonus = () => (has('lookouts') ? 0.3 : 0) + (has('badge') ? 0.6 : 0) + (has('chief') ? 1.5 : 0) + (has('crew') ? 0.4 : 0) + (has('senator') ? 3 : 0);
const safeBonus = () => (has('box1') ? 40 : 0) + (has('box2') ? 200 : 0) + (has('doors') ? 30 : 0) + (has('safehouse') ? 120 : 0) + (has('suite') ? 150 : 0);
const storageBonus = () => (has('locker') ? 150 : 0);
const saleMul = () => (has('suit') ? 1.1 : 1) * (has('burner') ? 1.1 : 1) * (has('mayor') ? 1.15 : 1) * (has('ledger') ? 1.1 : 1) * (has('eye') ? 1.05 : 1) * (buffOn('round') ? 1.1 : 1) * eventSaleMul();
const raidMods = () => ({
  loss: (has('ghost') ? 0.3 : 0.6) * (has('appeals') ? 0.75 : 1),
  fine: has('offshore') ? 0 : has('ids') ? 0.05 : 0.15,
  loose: has('lawyer') ? 1 : 0.5,
});
const walkMul = () => (has('drink') ? 1.35 : 1) * (has('bike') ? 1.6 : 1) * (has('getaway') ? 1.5 : 1) * (has('membership') ? 1.15 : 1) * (buffOn('gym') ? 1.25 : 1);
// a quarter of all income goes to paying off a bank loan
function loanCut(got) {
  if (!S.loan) return got;
  const cut = Math.min(S.loan, Math.round(got * 0.25));
  S.loan -= cut;
  if (!S.loan) toast('Bank loan fully repaid!', 'good');
  return got - cut;
}

function freshExtras() {
  return {
    upg: {}, loan: 0, time: 0, quest: 0, cd: {},
    stats: { made: 0, pmade: 0, sold: 0, washed: 0, bribes: 0, jobs: 0, gambles: 0, crew: 0, digs: 0, shipped: 0, flights: 0, visited: {}, ...MORE_STATS },
    jobs: { boards: {}, next: {}, active: [], nextId: 1 },
    ...freshMore(),
  };
}
function hydrateExtras(st, s) {
  const f = freshExtras();
  for (const k of Object.keys(f)) if (st[k] === undefined) st[k] = f[k];
  st.stats = Object.assign(f.stats, s.stats);
  st.stats.visited = Object.assign({}, st.stats.visited);
  st.jobs = Object.assign(f.jobs, s.jobs);
  st.upg = Object.assign({}, s.upg);
  st.cd = Object.assign({}, s.cd);
  hydrateMore(st);
}

// ------------------------------------------------------------------ helpers
const cityIdx = (id = S.city) => CITIES.findIndex(c => c.id === id);
const cdLeft = k => Math.max(0, (S.cd[k] || 0) - S.time);
function maxTier() {
  let t = 1;
  for (const ct of Object.values(S.cities)) if (ct.owned) for (const p of PROPS) if (ct.props[p.id].owned) t = Math.max(t, p.tier);
  return t;
}
// what an average stack is worth right now: best hired contact's base price in this city
function unitPrice(kind = 'stack') {
  let best = BUYERS[0];
  for (const b of BUYERS) if (S.buyers[b.id].hired) best = b;
  return (kind === 'pstack' ? best.pbase : best.base) * CITY[S.city].price;
}
function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const pick = a => a[Math.floor(Math.random() * a.length)];
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

// ------------------------------------------------------------------ quests
const hiredCount = () => BUYERS.filter(b => S.buyers[b.id].hired).length;
const ownsProp = id => Object.values(S.cities).some(c => c.owned && c.props[id].owned);
const ownsCity = id => S.cities[id].owned;
const Q = (title, desc, reward, cur, max) => ({ title, desc, reward, cur, max });
const MAIN = [
  Q('First Batch', 'Make your first cash stack with a Money Counter.', 250, () => S.stats.made + S.stats.pmade, 1),
  Q('Hit the Streets', 'Open the City Map and visit the Office Supply Store.', 200, () => +!!S.stats.visited.store, 1),
  Q('First Customers', 'Sell 5 stacks at the Street Market.', 400, () => S.stats.sold, 5),
  Q('Networking', 'Hire 2 contacts at the Street Market.', 800, hiredCount, 2),
  Q('Shop Smart', 'Buy any deal from a shop on the City Map.', 600, () => Object.keys(S.upg).length, 1),
  Q('Odd Jobs', 'Finish a side job from the Diner or the Dark Alley.', 1000, () => S.stats.jobs, 1),
  Q('Moving Up', 'Buy the Apartment.', 2500, () => +ownsProp('apt'), 1),
  Q('Clean Money', 'Wash 10 stacks at the Laundromat.', 2000, () => S.stats.washed, 10),
  Q('Grease the Wheels', 'Bribe the Police Station once.', 1500, () => S.stats.bribes, 1),
  Q('Premium Product', 'Make 10 premium stacks (UV Stamper → Money Counter).', 5000, () => S.stats.pmade, 10),
  Q('Warehouse Life', 'Buy a Tiny Warehouse.', 20000, () => +ownsProp('twh'), 1),
  Q('Hustler', 'Finish 10 side jobs.', 30000, () => S.stats.jobs, 10),
  Q('Six Figures', 'Earn $500,000 in total sales.', 50000, () => Math.floor(S.earned), 500000),
  Q('Big Business', 'Buy a Big Warehouse.', 150000, () => +ownsProp('bwh'), 1),
  Q('Industrialist', 'Buy a Factory. Then the road map opens up.', 1000000, () => +ownsProp('fac'), 1),
  Q('Road Trip', 'Move into Scranton, PA from the road map.', 500000, () => +ownsCity('scranton'), 1),
  Q('Straight From the Source', 'Visit the Paper Mill in Scranton.', 100000, () => +!!S.stats.visited.mill, 1),
  Q('Ink and Needles', 'Finish a crew job from the Tattoo Parlor.', 200000, () => S.stats.crew, 1),
  Q('Flint Calling', 'Build a Factory in Scranton, then move into Flint, MI.', 1500000, () => +ownsCity('flint'), 1),
  Q('Junk Treasure', 'Dig through the scrap at the Flint Junkyard.', 300000, () => S.stats.digs, 1),
  Q('Lake Erie', 'Build a Factory in Flint, then move into Toledo, OH.', 4000000, () => +ownsCity('toledo'), 1),
  Q('Overseas', 'Ship 50 stacks from the Toledo Docks.', 1500000, () => S.stats.shipped, 50),
  Q('Oil Money', 'Build a Factory in Toledo, then move into Tulsa, OK.', 10000000, () => +ownsCity('tulsa'), 1),
  Q('Wheels Up', 'Fly a cargo flight from the Tulsa Private Airstrip.', 5000000, () => S.stats.flights, 1),
  Q('Kingpin', 'Earn $100,000,000 in total sales.', 10000000, () => Math.floor(S.earned), 100000000),
];
function checkQuests() {
  const q = MAIN[S.quest];
  if (!q || q.cur() < q.max) return;
  S.cash += q.reward; S.quest++;
  toast(`Quest complete: ${q.title}! +${fmt(q.reward)}`, 'good');
  if (MAIN[S.quest]) toast(`New quest: ${MAIN[S.quest].title}`, '');
  save();
}

// ------------------------------------------------------------------ side jobs
const NO_DROPS = ['hideout', 'bus', 'alley', 'tattoo'];
const JOB_SRC = { diner: { mul: 1, title: 'Job board' }, alley: { mul: 1.6, title: 'Shady jobs' }, tattoo: { mul: 2.2, title: 'Crew jobs' } };
function makeJob(src) {
  const shady = src !== 'diner', mul = JOB_SRC[src].mul;
  const JOB_LOCS = cityLocs().map(l => l.id).filter(l => !NO_DROPS.includes(l));
  const scale = CITY[S.city].price * 3 ** (maxTier() - 1);
  const kind = S.stats.pmade > 0 && Math.random() < 0.4 ? 'pstack' : 'stack';
  const types = ['deliver', 'deliver', 'courier', 'make', 'cool'];
  const type = pick(shady ? types.filter(t => t !== 'cool') : types);
  const j = { id: S.jobs.nextId++, src, type, city: S.city, shady, kind };
  const others = JOB_LOCS.filter(l => l !== src);
  if (type === 'deliver') {
    j.n = randInt(3, 8) * maxTier(); j.loc = pick(others); j.time = 240;
    j.reward = Math.round(j.n * unitPrice(kind) * 1.5 * mul);
    j.title = `Deliver ${j.n} ${kind === 'pstack' ? 'premium ' : ''}stacks to the ${LOC[j.loc].name}`;
  } else if (type === 'courier') {
    j.from = pick(others); j.to = pick(others.filter(l => l !== j.from)); j.stage = 0; j.time = 150;
    j.reward = Math.round(180 * scale * mul);
    j.title = `Pick up a package at the ${LOC[j.from].name}, drop it at the ${LOC[j.to].name}`;
  } else if (type === 'make') {
    j.n = 5 * maxTier(); j.base = kind === 'pstack' ? S.stats.pmade : S.stats.made; j.time = 300;
    j.reward = Math.round(j.n * unitPrice(kind) * 0.8 * mul);
    j.title = `Produce ${j.n} ${kind === 'pstack' ? 'premium ' : ''}stacks`;
  } else {
    j.max = 30; j.secs = 90; j.held = 0; j.time = 300;
    j.reward = Math.round(220 * scale);
    j.title = `Keep ${CITY[S.city].name} heat under ${j.max}% for ${j.secs}s`;
  }
  j.reward = niceRound(j.reward);
  return j;
}
function board(src) {
  const key = `${S.city}:${src}`;
  if (!S.jobs.boards[key] || S.time > (S.jobs.next[key] || 0)) {
    S.jobs.boards[key] = [makeJob(src), makeJob(src), makeJob(src)];
    S.jobs.next[key] = S.time + 180;
  }
  return S.jobs.boards[key];
}
function acceptJob(src, id) {
  if (S.jobs.active.length >= 2) return toast('You can only work 2 side jobs at once.', 'bad');
  const b = board(src), j = b.find(x => x.id === id);
  if (!j) return;
  b.splice(b.indexOf(j), 1);
  j.expire = S.time + j.time;
  S.jobs.active.push(j);
  toast(`Job accepted: ${j.title}`, 'good');
}
function finishJob(j) {
  S.jobs.active = S.jobs.active.filter(x => x !== j);
  S.cash += loanCut(j.reward); S.stats.jobs++;
  if (j.src === 'tattoo') S.stats.crew++;
  if (j.shady) S.cities[j.city].heat += 8 * CITY[j.city].heat;
  toast(`Job done: +${fmt(j.reward)}${j.shady ? ' (+heat)' : ''}`, 'good');
  save();
}
function jobProgress(j) {
  if (j.type === 'make') return `${Math.min(j.n, (j.kind === 'pstack' ? S.stats.pmade : S.stats.made) - j.base)}/${j.n}`;
  if (j.type === 'cool') return `${Math.floor(j.held)}/${j.secs}s`;
  if (j.type === 'courier') return j.stage ? `Package in hand → ${LOC[j.to].name}` : `Go to the ${LOC[j.from].name}`;
  return `Have ${Math.floor(S.inv[j.kind])}/${j.n}`;
}
function jobsTick(dt) {
  for (const j of [...S.jobs.active]) {
    if (j.type === 'make' && (j.kind === 'pstack' ? S.stats.pmade : S.stats.made) - j.base >= j.n) { finishJob(j); continue; }
    if (j.type === 'cool') {
      j.held = S.cities[j.city].heat < j.max ? j.held + dt : 0;
      if (j.held >= j.secs) { finishJob(j); continue; }
    }
    if (S.time > j.expire) {
      S.jobs.active = S.jobs.active.filter(x => x !== j);
      toast(`Job failed (out of time): ${j.title}`, 'bad');
    }
  }
}
// called when the player walks into a location
function jobsOnVisit(loc) {
  for (const j of [...S.jobs.active]) {
    if (j.city !== S.city) continue;
    if (j.type === 'deliver' && j.loc === loc) {
      if (S.inv[j.kind] >= j.n) { S.inv[j.kind] -= j.n; finishJob(j); }
      else toast(`The drop needs ${j.n} ${j.kind === 'pstack' ? 'premium ' : ''}stacks. You have ${Math.floor(S.inv[j.kind])}.`, 'bad');
    }
    if (j.type === 'courier') {
      if (!j.stage && j.from === loc) { j.stage = 1; toast(`Picked up the package. Now take it to the ${LOC[j.to].name}.`, 'good'); }
      else if (j.stage && j.to === loc) finishJob(j);
    }
  }
}
// locations an active job wants you to walk to in this city
function jobTargets() {
  const t = new Set();
  for (const j of S.jobs.active) {
    if (j.city !== S.city) continue;
    if (j.type === 'deliver') t.add(j.loc);
    if (j.type === 'courier') t.add(j.stage ? j.to : j.from);
  }
  return t;
}

// ------------------------------------------------------------------ city map
// The map is a grid of 5x4-tile blocks separated by 1-tile roads. Bigger cities have more blocks;
// the canvas shows a VW x VH window that follows the player, with a minimap for the rest.
const MT = 32, VW = 25, VH = 16;
const CITY_ASSETS = ['map/road_h', 'map/road_v', 'map/road_x', 'map/cash',
  ...[...Array(16).keys()].map(i => `map/road_m${i}`), ...[0, 1, 2, 3].flatMap(f => [`map/wave_${f}`, `map/foam_${f}`]), 'map/path', 'map/plaza', 'map/lot', 'map/sand', 'map/water_0', 'map/water_1', 'map/shore', 'map/bridge', 'map/pier',
  'map/field_0', 'map/field_1', 'map/field_2', 'map/d_hay', 'map/d_dumpster', 'map/d_barn',
  ...['bush', 'flowers', 'bench', 'lamp', 'hydrant', 'trash', 'mailbox', 'planter', 'picnic', 'slide', 'sandbox', 'boat', 'car_0', 'car_1', 'car_2', 'car_3', 'car_4', 'fountain', 'pond', 'statue', 'swings', 'house_0', 'house_1', 'house_2', 'house_3'].map(k => `map/d_${k}`),
  'map/cop_h_0', 'map/cop_h_1', 'map/cop_v_0', 'map/cop_v_1', 'icons/star',
  ...LOCS.map(l => `map/bld_${l.id}`), ...['house', 'apts', 'park', 'office', 'brownstone', 'cornerstore', 'townhouses', 'church', 'warehouse'].map(f => `map/bld_${f}`),
  ...CITIES.flatMap(c => [`map/bld_lm_${c.id}`, `map/${c.id}_grass`, `map/${c.id}_tree`, `map/${c.id}_walk_0`, `map/${c.id}_walk_1`]),
  ...['down', 'up', 'left', 'right'].flatMap(d => [`map/player_${d}_0`, `map/player_${d}_1`, `map/mycar_${d}`]), 'map/stranger_0', 'map/stranger_1',
  ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap(i => ['down', 'up', 'left', 'right'].flatMap(d => [`map/ped_${i}_${d}_0`, `map/ped_${i}_${d}_1`])),
  ...[0, 1, 2].flatMap(i => ['left', 'right'].flatMap(d => [`map/dog_${i}_${d}_0`, `map/dog_${i}_${d}_1`])),
  ...[0, 1, 2, 3, 4, 5].flatMap(i => ['up', 'down', 'left', 'right'].map(d => `map/traffic_${i}_${d}`)),
  'map/light_red', 'map/light_yellow', 'map/light_green',
  ...['pigeon', 'sparrow', 'gull'].flatMap(k => [0, 1].flatMap(f => [`map/bird_${k}_stand_${f}`, `map/bird_${k}_fly_${f}`]))];
const mcv = $('mapCv'), mctx = mcv.getContext('2d');
let MAP = null; // runtime map for the current city (not saved)
const keysDown = new Set();
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYDIR = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };

// Water per city: a lakefront along the top and/or a river through the middle (with bridges).
const CITY_WATER = { gary: { lake: true }, scranton: { river: true }, flint: { river: true }, toledo: { lake: true, river: true }, tulsa: { river: true } };
// map size in tiles; bigger cities sprawl further
const CITY_SIZE = { gary: [60, 42], scranton: [68, 46], flint: [76, 50], toledo: [84, 54], tulsa: [92, 58] };
const DECO_1 = ['hay', 'dumpster', 'bush', 'flowers', 'bench', 'lamp', 'hydrant', 'trash', 'mailbox', 'planter', 'picnic', 'slide', 'sandbox', 'boat', 'car_0', 'car_1', 'car_2', 'car_3', 'car_4'];
const DECO_2 = ['barn', 'fountain', 'pond', 'statue', 'swings', 'house_0', 'house_1', 'house_2', 'house_3'];
const WALK_GROUND = ['road', 'walk', 'grass', 'path', 'plaza', 'lot', 'sand', 'pier', 'bridge', 'field_0', 'field_1', 'field_2'];

// The city grows from a road network: recursive splits give avenues, T-junctions and blocks of
// every size. Downtown (the middle) gets small dense blocks of shops and apartments; the
// outskirts get big blocks with houses, cul-de-sacs, parks and parking.
function buildMap() {
  const r = rng(7 + cityIdx() * 101), ri = (a, b) => a + Math.floor(r() * (b - a + 1)), rp = a => a[Math.floor(r() * a.length)];
  const [w, h] = CITY_SIZE[S.city], water = CITY_WATER[S.city] || {};
  const grid = [], deco = new Map(), blocked = new Set(), reserved = new Set();
  for (let y = 0; y < h; y++) grid.push(new Array(w).fill('land'));
  const K = (x, y) => y * w + x;
  const G = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? null : grid[y][x];
  const set = (x, y, g) => { if (G(x, y) !== null) grid[y][x] = g; };
  const put = (x, y, k, sz = DECO_2.includes(k) ? 2 : 1) => {
    for (let i = 0; i < sz; i++) for (let j = 0; j < sz; j++) { blocked.add(K(x + i, y + j)); deco.delete(K(x + i, y + j)); }
    deco.set(K(x, y), { k, x, y, sz });
  };
  const free = (x, y) => G(x, y) === 'land' && !blocked.has(K(x, y)) && !reserved.has(K(x, y));

  // ---- the city is an irregular blob in the middle of countryside
  for (let y = 0; y < h; y++) grid[y].fill('wild');
  const ph = [0, 1, 2, 3, 4, 5, 6, 7].map(() => r() * Math.PI * 2);
  const shoreY = x => water.lake ? 3 + Math.round(1.6 * Math.sin(x / 7 + ph[0]) + 1 * Math.sin(x / 3.1 + ph[1])) : -9;
  const cx = w / 2 + ri(-3, 3), cy = h / 2 + (water.lake ? 3 : 0) + ri(-2, 2);
  const rx = w * 0.42, ry = h * 0.4;
  const edge = (x, y) => {  // 0 at the centre, 1 at the city limits
    const ax = (x - cx) / rx, ay = (y - cy) / ry, ang = Math.atan2(ay, ax);
    const lim = 1 + 0.16 * Math.sin(3 * ang + ph[2]) + 0.09 * Math.sin(5 * ang + ph[3]) + 0.06 * Math.sin(2 * ang + ph[4]);
    return Math.hypot(ax, ay) / lim;
  };
  const inCity = (x, y) => x > 1 && y > 1 && x < w - 2 && y < h - 2 && edge(x, y) < 1 && y > shoreY(x) + 3;
  // lake along the top with a beach; a winding river through town
  if (water.lake) for (let x = 0; x < w; x++) {
    const sy = shoreY(x);
    for (let y = 0; y <= sy; y++) set(x, y, 'water');
    set(x, sy + 1, 'sand'); set(x, sy + 2, 'sand');
  }
  const ri0 = ri(-3, 3);
  const riverY = x => Math.round(cy + ri0 + 3.5 * Math.sin(x / 11 + ph[5]) + 1.5 * Math.sin(x / 4.7 + ph[6]));
  const isRiver = (x, y) => water.river && y >= riverY(x) && y <= riverY(x) + 2;
  if (water.river) for (let x = 0; x < w; x++) for (let y = riverY(x); y <= riverY(x) + 2; y++) set(x, y, 'water');

  // ---- streets: east-west streets with buildings facing them, north-south streets linking them
  const band = y => { const d = Math.abs(y - cy) / ry; return d < 0.35 ? 5 : d < 0.7 ? 6 : 7; };
  const hs = [Math.round(cy)];
  for (let y = hs[0]; y > 2;) { y -= band(y); hs.unshift(y); }
  for (let y = hs[hs.length - 1]; y < h - 3;) { y += band(y); hs.push(y); }
  const vs = [Math.round(cx)];
  const gap = x => { const d = Math.abs(x - cx) / rx; return d < 0.35 ? ri(10, 12) : d < 0.7 ? ri(12, 15) : ri(14, 18); };
  for (let x = vs[0]; x > 2;) { x -= gap(x); vs.unshift(x); }
  for (let x = vs[vs.length - 1]; x < w - 3;) { x += gap(x); vs.push(x); }
  const landOk = (x, y) => G(x, y) !== 'water' && G(x, y) !== 'sand';
  for (const y of hs) for (let x = 0; x < w; x++) if (inCity(x, y) && landOk(x, y)) set(x, y, 'road');
  // vertical streets run between consecutive east-west streets; some stretches are left out so blocks vary
  for (const x of vs) for (let k = 0; k + 1 < hs.length; k++) {
    const ya = hs[k], yb = hs[k + 1];
    const crossesRiver = water.river && [...Array(yb - ya).keys()].some(i => isRiver(x, ya + i));
    const keep = crossesRiver ? r() < 0.75 : r() < (edge(x, (ya + yb) / 2) < 0.45 ? 0.95 : 0.7);
    if (!keep) continue;
    for (let y = ya; y <= yb; y++) {
      if (!inCity(x, y) && !isRiver(x, y)) continue;
      if (G(x, y) === 'water') { if (isRiver(x, y) && inCity(x, y - 3) && inCity(x, y + 3)) set(x, y, 'bridge'); }
      else if (landOk(x, y)) set(x, y, 'road');
    }
  }
  // lakeshore drive along the beach
  if (water.lake) for (let x = 0; x < w; x++) { const y = shoreY(x) + 3; if (inCity(x, y + 1) || inCity(x, y + 2)) set(x, y, 'road'); }
  // highways out of town to the map edges
  const midH = hs.reduce((a, b) => Math.abs(b - cy) < Math.abs(a - cy) ? b : a);
  for (let x = 0; x < w; x++) if (landOk(x, midH)) set(x, midH, 'road');
  const midV = vs.reduce((a, b) => Math.abs(b - cx) < Math.abs(a - cx) ? b : a);
  for (let y = water.lake ? shoreY(midV) + 3 : 0; y < h; y++) set(midV, y, G(midV, y) === 'water' ? 'bridge' : 'road');
  // keep only the main connected road network
  {
    const roadish = (x, y) => G(x, y) === 'road' || G(x, y) === 'bridge';
    const comp = new Map(); let best = null, bestN = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!roadish(x, y) || comp.has(K(x, y))) continue;
      const id = K(x, y), q = [[x, y]]; comp.set(id, id);
      for (let i = 0; i < q.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = q[i][0] + dx, ny = q[i][1] + dy;
        if (roadish(nx, ny) && !comp.has(K(nx, ny))) { comp.set(K(nx, ny), id); q.push([nx, ny]); }
      }
      if (q.length > bestN) { bestN = q.length; best = id; }
    }
    for (const [k, id] of comp) if (id !== best) grid[Math.floor(k / w)][k % w] = G(k % w, Math.floor(k / w)) === 'bridge' ? 'water' : 'wild';
  }
  // city land between the streets
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (G(x, y) === 'wild' && inCity(x, y)) set(x, y, 'land');
  // riverbanks stay green
  if (water.river) for (let x = 0; x < w; x++) for (const y of [riverY(x) - 1, riverY(x) + 3]) if (G(x, y) === 'land') set(x, y, 'bank');

  // ---- blocks: connected pieces of city land
  const comps = [], seen = new Set();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (G(x, y) !== 'land' || seen.has(K(x, y))) continue;
    const tiles = [], q = [[x, y]]; seen.add(K(x, y));
    for (let i = 0; i < q.length; i++) {
      const [a, b] = q[i]; tiles.push(q[i]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const na = a + dx, nb = b + dy;
        if (G(na, nb) === 'land' && !seen.has(K(na, nb))) { seen.add(K(na, nb)); q.push([na, nb]); }
      }
    }
    const xs = tiles.map(t => t[0]), ys = tiles.map(t => t[1]);
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    comps.push({ tiles, box, dist: edge((box[0] + box[2]) / 2, (box[1] + box[3]) / 2), size: tiles.length, set: new Set(tiles.map(([a, b]) => K(a, b))) });
  }
  const isRoad = (x, y) => G(x, y) === 'road' || G(x, y) === 'bridge';
  const nearRoad = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isRoad(x + dx, y + dy));
  // sidewalks line every street
  for (const c of comps) for (const [x, y] of c.tiles) if (nearRoad(x, y)) set(x, y, 'walk');

  // lots: along the bottom of each block, buildings stand on the two rows behind the front sidewalk
  const need = cityLocs().length + 1;
  const bySize = [...comps].sort((a, b) => a.dist - b.dist);
  // the most central big block becomes the town square; a few others become parks
  const square = bySize.find(c => c.size >= 20 && c.size <= 90);
  const parks = new Set(square ? [square] : []);
  for (const c of comps) if (c !== square && c.dist > 0.3 && c.size >= 18 && r() < 0.16) parks.add(c);
  const lotsIn = (c, lw, spacing) => {
    const out = [];
    const [x0, , x1, y1] = c.box;
    // the front row is the lowest row of the block that has land
    for (let fy = y1; fy >= c.box[1] + 2; fy -= 3) {
      let x = x0 + 1;
      while (x + lw - 1 <= x1 - 1) {
        const ok = [...Array(lw).keys()].every(i => [fy - 2, fy - 1].every(y => c.set.has(K(x + i, y)) && G(x + i, y) === 'land'))
          && c.set.has(K(x + Math.floor(lw / 2), fy));
        if (ok) { out.push({ sx: x, sy: fy - 2, ex: x + Math.floor(lw / 2), ey: fy, dist: c.dist, comp: c }); x += lw + spacing(); }
        else x++;
      }
      if (fy - 3 < c.box[1] + 2 || c.box[3] - c.box[1] < 6) break;  // deep blocks get a second row of buildings
    }
    return out;
  };
  // commercial blocks from the centre out until there is room for every shop (+ some slack for pocket parks)
  const commercial = new Set();
  let big = [];
  for (const c of bySize) {
    if (parks.has(c)) continue;
    if (big.length >= Math.ceil(need * 1.3) + 2) break;
    commercial.add(c);
    big.push(...lotsIn(c, 3, () => c.dist < 0.4 ? (r() < 0.2 ? 1 : 0) : (r() < 0.5 ? 1 : 0)));
  }
  big.sort((a, b) => a.dist - b.dist);
  const blocks = [], sides = new Set();
  const place = (s, it) => {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) set(s.sx + i, s.sy + j, 'bld');
    if (it.loc) set(s.sx + 1, s.sy + 1, 'door');
    set(s.ex, s.ey, 'walk'); reserved.add(K(s.ex, s.ey));
    blocks.push({ ...it, bx: s.sx, y0: s.sy, door: [s.sx + 1, s.sy + 1], entry: [s.ex, s.ey] });
  };
  const pocket = s => {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { set(s.sx + i, s.sy + j, 'grass'); reserved.add(K(s.sx + i, s.sy + j)); }
    set(s.ex, s.ey, 'walk'); reserved.add(K(s.ex, s.ey));
    const left = r() < 0.5;
    put(left ? s.sx : s.sx + 1, s.sy, rp(['fountain', 'statue', 'pond', 'fountain']));
    const ox = left ? s.sx + 2 : s.sx;
    put(ox, s.sy, rp(['tree', 'tree', 'bush'])); put(ox, s.sy + 1, rp(['bench', 'flowers', 'bench']));
  };
  // landmark on the outskirts: the furthest commercial lot, or a suburban one
  const outer = [...comps].filter(c => !parks.has(c) && !commercial.has(c)).sort((a, b) => b.dist - a.dist);
  let lmSlot = null;
  for (const c of outer) { const l = lotsIn(c, 3, () => 1); if (l.length) { lmSlot = l[0]; break; } }
  if (!lmSlot) lmSlot = big.pop();
  place(lmSlot, { kind: 'landmark', loc: null, art: `lm_${S.city}`, name: LANDMARKS[S.city] });
  // the hideout sits a little away from the centre; shops fill downtown with a pocket park every few doors
  const hideSlot = big.splice(Math.min(big.length - 1, Math.floor(big.length * 0.55)), 1)[0];
  place(hideSlot, { kind: 'shop', loc: 'hideout', art: 'hideout' });
  const others = cityLocs().filter(l => l.id !== 'hideout');
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  const nPockets = Math.max(0, Math.min(big.length - others.length, Math.floor(others.length / 5)));
  let si = 0;
  others.forEach((l, i) => {
    if (i > 0 && i % 5 === 0 && i / 5 <= nPockets) pocket(big[si++]);
    place(big[si++], { kind: 'shop', loc: l.id, art: l.id });
  });
  // the rest of the street front: offices and apartments downtown, brownstones, shops and churches further out
  for (const s of big.slice(si)) {
    if (r() < 0.08) { pocket(s); continue; }
    const art = s.dist < 0.35 ? rp(['office', 'office', 'apts', 'brownstone', 'cornerstore'])
      : s.dist < 0.7 ? rp(['brownstone', 'townhouses', 'cornerstore', 'apts', 'church', 'townhouses'])
      : rp(['townhouses', 'warehouse', 'cornerstore', 'church']);
    place(s, { kind: 'filler', loc: null, art });
  }

  // houses: a neat row along each suburban street, a tree or hedge between them
  for (const c of comps) {
    if (parks.has(c) || commercial.has(c)) continue;
    for (const s of lotsIn(c, 2, () => 1)) {
      if (![0, 1].every(i => [0, 1].every(j => free(s.sx + i, s.sy + j)))) continue;
      if (r() < 0.12) continue;
      put(s.sx, s.sy, `house_${ri(0, 3)}`);
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(s.sx + i, s.sy + j, 'grass');
      if (G(s.sx, s.sy + 2) === 'land') set(s.sx, s.sy + 2, 'path');
      if (G(s.sx + 1, s.sy + 2) === 'land') set(s.sx + 1, s.sy + 2, 'path');
      reserved.add(K(s.sx, s.sy + 2)); reserved.add(K(s.sx + 1, s.sy + 2));
      if (free(s.sx + 2, s.sy + 1) && r() < 0.7) put(s.sx + 2, s.sy + 1, rp(['tree', 'bush', 'bush', 'mailbox']));
    }
  }

  // infill: any open space left inside a block gets another building (downtown) or house (suburbs),
  // as long as there's a walkable tile in front of it
  for (const c of comps) {
    if (parks.has(c)) continue;
    const com = commercial.has(c), lw = com ? 3 : 2;
    const [x0, y0, x1, y1] = c.box;
    for (let y = y0 + 1; y <= y1 - 2; y++) for (let x = x0 + 1; x <= x1 - lw; x++) {
      const area = [];
      for (let i = -1; i <= lw; i++) for (let j = 0; j < 2; j++) area.push([x + i, y + j, i >= 0 && i < lw]);
      if (!area.every(([a, b, inside]) => inside ? free(a, b) : !['bld', 'door'].includes(G(a, b)) && !(deco.get(K(a, b)) || {}).k?.startsWith?.('house'))) continue;
      const ex = x + Math.floor(lw / 2), ey = y + 2;
      if (!(free(ex, ey) || ['walk', 'path'].includes(G(ex, ey))) || blocked.has(K(ex, ey))) continue;
      if (com) {
        place({ sx: x, sy: y, ex, ey }, { kind: 'filler', loc: null, art: c.dist < 0.35 ? rp(['office', 'apts', 'brownstone']) : rp(['brownstone', 'townhouses', 'cornerstore', 'apts']) });
      } else {
        put(x, y, `house_${ri(0, 3)}`);
        for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(x + i, y + j, 'grass');
        if (G(ex, ey) === 'land') set(ex, ey, 'path');
        reserved.add(K(ex, ey));
      }
      x += lw;
    }
  }

  // parks: paths across the middle, ponds and fountains, trees; the town square is paved
  for (const c of parks) {
    const [x0, y0, x1, y1] = c.box, mx = Math.round((x0 + x1) / 2), my = Math.round((y0 + y1) / 2);
    const sq = c === square;
    for (const [x, y] of c.tiles) if (G(x, y) === 'land') set(x, y, sq ? 'plaza' : x === mx || y === my ? 'path' : 'grass');
    const bigs = sq ? ['fountain', 'statue', 'fountain'] : ['pond', 'fountain', 'pond', 'swings', 'statue'];
    const spots = c.tiles.filter(([x, y]) => [[0, 0], [1, 0], [0, 1], [1, 1]].every(([i, j]) => c.set.has(K(x + i, y + j)) && ['grass', 'plaza'].includes(G(x + i, y + j)) && !blocked.has(K(x + i, y + j)) && !nearRoad(x + i, y + j)));
    for (let i = 0; i < 1 + Math.floor(c.size / 35) && spots.length; i++) {
      const [x, y] = rp(spots);
      if ([[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => blocked.has(K(x + a, y + b)))) continue;
      put(x, y, rp(bigs));
    }
    for (const [x, y] of c.tiles) {
      if (blocked.has(K(x, y)) || G(x, y) === 'walk') continue;
      if (sq) { if (r() < 0.1) put(x, y, rp(['bench', 'lamp', 'planter', 'tree'])); }
      else if (G(x, y) === 'grass' && r() < 0.3) put(x, y, rp(['tree', 'tree', 'tree', 'bush', 'flowers', 'picnic']));
    }
  }

  // everything left inside blocks: back alleys downtown, backyards in the suburbs
  for (const c of comps) {
    if (parks.has(c)) continue;
    const downtown = commercial.has(c);
    for (const [x, y] of c.tiles) {
      if (G(x, y) !== 'land') continue;
      set(x, y, downtown ? 'walk' : 'grass');
      if (reserved.has(K(x, y)) || blocked.has(K(x, y))) continue;
      const roll = r();
      if (downtown) {
        // alley behind the buildings: bins, dumpsters, a parked car; planters in the gaps
        const behind = G(x, y + 1) === 'bld' || G(x, y + 1) === 'door';
        if (behind) { if (roll < 0.2) put(x, y, rp(['dumpster', 'trash', 'car_0', 'car_3', 'dumpster'])); }
        else if (G(x - 1, y) === 'bld' || G(x + 1, y) === 'bld') { set(x, y, 'grass'); if (roll < 0.6) put(x, y, rp(['planter', 'bush', 'flowers', 'tree'])); }
        else { set(x, y, 'grass'); if (roll < 0.3) put(x, y, rp(['tree', 'tree', 'bush', 'bench', 'flowers'])); }  // leafy courtyard
      } else if (roll < 0.25) put(x, y, rp(['tree', 'tree', 'bush', 'flowers', 'picnic', 'sandbox']));
    }
  }
  // street furniture on sidewalks, never in front of a door
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (G(x, y) !== 'walk' || reserved.has(K(x, y)) || blocked.has(K(x, y))) continue;
    const corner = [[1, 1], [-1, 1], [1, -1], [-1, -1]].some(([dx, dy]) => isRoad(x + dx, y) && isRoad(x, y + dy));
    const beforeBld = G(x, y - 1) === 'bld' || G(x, y - 1) === 'door';
    if (corner && r() < 0.5) put(x, y, rp(['lamp', 'hydrant', 'lamp']));
    else if (!beforeBld && r() < 0.12) put(x, y, rp(['tree', 'tree', 'lamp', 'bench', 'trash']));
  }
  // banks of the river and lake beach
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (G(x, y) === 'bank') { set(x, y, 'grass'); if (r() < 0.3) put(x, y, rp(['tree', 'tree', 'bench', 'bush'])); }
    if (G(x, y) === 'sand' && G(x, y - 1) === 'water' && x % 13 === 5) { set(x, y - 1, 'pier'); set(x, y - 2, 'pier'); if (G(x + 1, y - 2) === 'water') put(x + 1, y - 2, 'boat'); }
    else if (G(x, y) === 'sand' && r() < 0.05) put(x, y, rp(['bench', 'trash']));
  }

  // ---- countryside outside the city limits: forests, crop fields, meadows, the odd farm
  const n1 = (x, y) => Math.sin(x * 0.19 + ph[7]) * Math.sin(y * 0.23 + ph[2]) + 0.6 * Math.sin((x + y) * 0.09 + ph[3]);
  const n2 = (x, y) => Math.sin(x * 0.13 + ph[4]) * Math.cos(y * 0.17 + ph[5]);
  const fieldKind = (x, y) => Math.abs(Math.floor(x / 7) * 3 + Math.floor(y / 5) * 5) % 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (G(x, y) !== 'wild') continue;
    const cityNear = edge(x, y) < 1.12;
    if (!cityNear && n2(x, y) > 0.35) set(x, y, `field_${fieldKind(x, y)}`);
    else {
      set(x, y, 'grass');
      if (n1(x, y) > 0.45 && r() < 0.6) put(x, y, rp(['tree', 'tree', 'tree', 'bush']));
      else if (r() < 0.04) put(x, y, rp(['tree', 'bush', 'flowers']));
    }
  }
  for (let i = 0; i < 3 + cityIdx(); i++) {  // farms: a barn and hay bales at the edge of a field
    const x = ri(2, w - 4), y = ri(2, h - 4);
    if (edge(x, y) < 1.2 || ![[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => ['grass'].includes(G(x + a, y + b)) && !blocked.has(K(x + a, y + b)))) continue;
    put(x, y, 'barn');
    for (const [a, b] of [[2, 1], [3, 0], [-1, 1]]) if (G(x + a, y + b) === 'grass' && !blocked.has(K(x + a, y + b)) && r() < 0.8) put(x + a, y + b, 'hay');
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (['land', 'wild', 'bank'].includes(G(x, y))) set(x, y, 'grass');
  // entries to shops are sidewalk, never blocked
  for (const b of blocks) { if (!['walk', 'road', 'bridge', 'plaza'].includes(G(...b.entry))) set(...b.entry, 'walk'); blocked.delete(K(...b.entry)); deco.delete(K(...b.entry)); }

  const home = blocks.find(b => b.loc === 'hideout');
  const m = {
    city: S.city, w, h, grid, deco, blocked, blocks, cache: null, path: [], cops: [], cash: [], hitCd: 0, cashT: 5, open: null, hoverLoc: null,
    cam: { x: 0, y: 0 }, mini: null,
    p: { x: home.entry[0], y: home.entry[1], tx: home.entry[0], ty: home.entry[1], dir: 'down', walkT: 0 },
  };
  // make sure every door connects to the street network: carve a path (clearing decor) where needed
  MAP = m;
  const reach = new Set(), flood = (sx, sy) => {
    const q = [[sx, sy]]; reach.add(K(sx, sy));
    for (let i = 0; i < q.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = q[i][0] + dx, ny = q[i][1] + dy;
      if (!reach.has(K(nx, ny)) && walkable(nx, ny)) { reach.add(K(nx, ny)); q.push([nx, ny]); }
    }
  };
  const start = (() => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (grid[y][x] === 'road') return [x, y]; })();
  flood(...start);
  const clearAt = (x, y) => {
    for (const d of [...deco.values()]) if (x >= d.x && x < d.x + d.sz && y >= d.y && y < d.y + d.sz) {
      for (let i = 0; i < d.sz; i++) for (let j = 0; j < d.sz; j++) blocked.delete(K(d.x + i, d.y + j));
      deco.delete(K(d.x, d.y));
    }
  };
  for (const b of blocks) {
    if (reach.has(K(...b.entry))) continue;
    const prev = new Map([[K(...b.entry), null]]), q = [b.entry];
    let hit = null;
    for (let i = 0; i < q.length && !hit; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = q[i][0] + dx, ny = q[i][1] + dy, k = K(nx, ny);
      if (prev.has(k) || !WALK_GROUND.includes(G(nx, ny))) continue;
      prev.set(k, K(...q[i])); q.push([nx, ny]);
      if (reach.has(k)) { hit = k; break; }
    }
    for (let k = hit; k !== null && k !== undefined; k = prev.get(k)) {
      const x = k % w, y = Math.floor(k / w);
      clearAt(x, y);
      if (grid[y][x] === 'grass') grid[y][x] = 'path';
    }
    flood(...b.entry);
  }
  spawnLife(m, r);
  // patrol cars start on random road tiles away from the player; more in bigger cities
  const roads = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (grid[y][x] === 'road' && Math.abs(x - m.p.x) + Math.abs(y - m.p.y) > 6) roads.push([x, y]);
  for (let i = 0; i < 1 + cityIdx() * 2; i++) {
    const [x, y] = roads[Math.floor(r() * roads.length)];
    m.cops.push({ x, y, tx: x, ty: y, d: [1, 0] });
  }
  return m;
}
function ensureMap() { if (!MAP || MAP.city !== S.city) MAP = buildMap(); return MAP; }
const tileAt = (x, y) => (x < 0 || y < 0 || x >= MAP.w || y >= MAP.h) ? null : MAP.grid[y][x];
const walkable = (x, y) => { const t = tileAt(x, y); return (WALK_GROUND.includes(t) || (!!t && (t.startsWith('if_') || t === 'mat'))) && !MAP.blocked.has(y * MAP.w + x); };
const drivable = (x, y) => ['road', 'bridge'].includes(tileAt(x, y));
const blockAt = (x, y) => MAP.blocks.find(b => x >= b.bx && x <= b.bx + 2 && y >= b.y0 && y <= b.y0 + 1);

function mapCache() {
  const m = MAP, c = document.createElement('canvas');
  c.width = m.w * MT; c.height = m.h * MT;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const isRoad = (x, y) => drivable(x, y);
  const isWater = (x, y) => ['water', 'bridge', 'pier'].includes(tileAt(x, y));
  m.water = [];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = m.grid[y][x];
    let k;
    if (t === 'road') {
      k = `road_m${(isRoad(x, y - 1) ? 1 : 0) | (isRoad(x + 1, y) ? 2 : 0) | (isRoad(x, y + 1) ? 4 : 0) | (isRoad(x - 1, y) ? 8 : 0)}`;
    } else if (t === 'water') { m.water.push([x, y, y > 0 && !isWater(x, y - 1)]); continue; }
    else if (t === 'grass') k = `${m.city}_grass`;
    else if (['path', 'plaza', 'lot', 'sand', 'pier', 'bridge', 'field_0', 'field_1', 'field_2', 'mat'].includes(t) || t.startsWith('if_') || t.startsWith('iw_')) k = t;
    else k = (x * 7 + y * 13) % 5 === 0 ? `${m.city}_walk_1` : `${m.city}_walk_0`;
    g.drawImage(IMG[`map/${k}`], x * MT, y * MT);
  }
  // decor and buildings, back to front so tall things overlap correctly
  const items = [...m.deco.values()].map(d => ({ y: d.y + d.sz, draw: () => g.drawImage(IMG[d.k === 'tree' ? `map/${m.city}_tree` : `map/d_${d.k}`], d.x * MT, d.y * MT) }));
  for (const b of m.blocks) items.push({ y: b.y0 + 2, draw: () => g.drawImage(IMG[`map/bld_${b.art}`], b.bx * MT, b.y0 * MT) });
  items.sort((a, b) => a.y - b.y).forEach(i => i.draw());
  return c;
}

function bfs(sx, sy, gx, gy) {
  const goalDoor = tileAt(gx, gy) === 'door', W = MAP.w;
  const prev = new Map(), key = (x, y) => y * W + x, q = [[sx, sy]];
  prev.set(key(sx, sy), null);
  for (let qi = 0; qi < q.length; qi++) {
    const [x, y] = q[qi];
    if (x === gx && y === gy) {
      const path = []; let k = key(x, y);
      while (k !== null && k !== key(sx, sy)) { path.unshift([k % W, Math.floor(k / W)]); k = prev.get(k); }
      return path;
    }
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx, ny = y + dy;
      if (prev.has(key(nx, ny))) continue;
      if (!(moveOk(nx, ny) || (goalDoor && !driving() && nx === gx && ny === gy))) continue;
      prev.set(key(nx, ny), key(x, y)); q.push([nx, ny]);
    }
  }
  return [];
}

function tryStep(dx, dy) {
  const p = MAP.p, nx = Math.round(p.tx) + dx, ny = Math.round(p.ty) + dy;  // rounded: riding a moving platform leaves you between tiles
  p.dir = dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'up' : 'down';
  if (strangerAt(nx, ny)) { MAP.path = []; if (!driving()) openChat(); return; }
  if (tileAt(nx, ny) === 'door' && !driving()) {
    const b = MAP.blocks.find(q => q.door[0] === nx && q.door[1] === ny); MAP.path = [];
    if (b.loc === 'hideout') openLoc(b.loc); else enterInterior(b.loc);  // walk inside the building
    return;
  }
  if (MAP.interact && MAP.interact.has(ny * MAP.w + nx)) { MAP.path = []; MAP.interact.get(ny * MAP.w + nx)(); return; }
  if (tileAt(nx, ny) === 'mat') { exitInterior(); return; }
  if (!moveOk(nx, ny)) { MAP.path = []; return; }
  if (!beforeStep(nx, ny)) return;
  p.tx = nx; p.ty = ny;
  afterStep();
}

function mapTick(dt) {
  ensureMap();
  const m = MAP, p = m.p, ci = cityIdx();
  // player
  if (!m.open && !chatOpen && !talkOpen && !battle) {
    const speed = playerSpeed();
    const dx = p.tx - p.x, dy = p.ty - p.y, dist = Math.hypot(dx, dy);
    if (dist > 0.001) {
      const step = Math.min(dist, speed * dt);
      p.x += dx / dist * step; p.y += dy / dist * step; p.walkT += dt;
    }
    if (Math.hypot(p.tx - p.x, p.ty - p.y) < 0.001) {
      p.x = p.tx; p.y = p.ty;
      const held = [...keysDown].map(k => KEYDIR[k]).filter(Boolean).pop();
      if (held) { m.path = []; tryStep(...DIRS[held]); }
      else if (m.path.length) { const [nx, ny] = m.path.shift(); tryStep(nx - p.tx, ny - p.ty); }
      else p.walkT = 0;
    }
  }
  lifeTick(dt);
  // patrol cars
  const cspeed = (2.4 + ci * 0.35) * weatherFx().cop;
  for (const c of m.cops) {
    if (!c.route) {  // patrol beat: a loop through a few junctions, starting where the car is
      // only junctions this car can actually drive to (some road stubs aren't linked to the grid)
      const reach = new Set([c.ty * m.w + c.tx]), q = [[c.tx, c.ty]];
      for (let i = 0; i < q.length; i++) for (const [ax, ay] of Object.values(DIRS)) {
        const nx = q[i][0] + ax, ny = q[i][1] + ay;
        if (drivable(nx, ny) && !reach.has(ny * m.w + nx)) { reach.add(ny * m.w + nx); q.push([nx, ny]); }
      }
      const js = [...m.juncs.values()].filter(j => reach.has(j.y * m.w + j.x)).map(j => [j.x, j.y]);
      const pool = js.length >= 2 ? js : q;
      const rt = pool.length > 1 ? loopRoute(m, [[c.tx, c.ty], pick(pool), pick(pool), pick(pool)], carCost) : null;
      c.route = rt ? rt.route : [[c.tx, c.ty]]; c.ri = 0;
    }
    const dx = c.tx - c.x, dy = c.ty - c.y, dist = Math.hypot(dx, dy);
    if (dist > 0.001) { const s = Math.min(dist, cspeed * dt); c.x += dx / dist * s; c.y += dy / dist * s; continue; }
    c.x = c.tx; c.y = c.ty;
    if (c.route.length < 2) continue;
    c.ri = (c.ri + 1) % c.route.length;
    const [nx, ny] = c.route[c.ri];
    c.d = [nx - c.x, ny - c.y]; c.tx = nx; c.ty = ny;
  }
  m.hitCd -= dt;
  if (m.hitCd <= 0 && !m.open && !spotImmune()) for (const c of m.cops) {
    if (Math.hypot(c.x - p.x, c.y - p.y) < weatherFx().spot * (has('fade') ? 0.75 : 1)) {
      m.hitCd = 4;
      if (has('plates')) { toast('A patrol car ran your plates… clean. They drive on.', 'good'); break; }
      const stacks = S.inv.stack + S.inv.pstack;
      const gain = (5 + Math.min(15, stacks * 0.05)) * CITY[S.city].heat * patrolHeatMul();
      cs().heat += gain;
      toast(`A patrol car spotted you! +${Math.round(gain)}% heat`, 'bad');
      if (cs().heat >= 100) raid();
      break;
    }
  }
  // dropped cash on the sidewalks; bigger maps have more of it
  m.cashT -= dt;
  if (m.cashT <= 0 && m.cash.length < 2 + ci) {
    m.cashT = 12 + Math.random() * 10;
    for (let i = 0; i < 40; i++) {
      const x = randInt(0, m.w - 1), y = randInt(0, m.h - 1);
      if (['walk', 'path', 'plaza'].includes(tileAt(x, y)) && walkable(x, y) && !m.cash.some(c => c.x === x && c.y === y)) {
        m.cash.push({ x, y, v: niceRound((15 + Math.random() * 60) * CITY[S.city].price * 2 ** (maxTier() - 1)) });
        break;
      }
    }
  }
  for (const c of [...m.cash]) if (Math.hypot(c.x - p.x, c.y - p.y) < 0.5) {
    m.cash = m.cash.filter(q => q !== c);
    S.cash += c.v; S.stats.found += c.v;
    toast(`Found ${fmt(c.v)} on the sidewalk!`, 'good');
  }
}

let mapAnim = 0;
function resizeMap() {
  const w = Math.min(VW, MAP.w) * MT, h = Math.min(VH, MAP.h) * MT;
  if (mcv.width !== w || mcv.height !== h) { mcv.width = w; mcv.height = h; }
  const wrap = $('mapWrap');
  const s = Math.min((wrap.clientWidth - 16) / w, (wrap.clientHeight - 16) / h, 1.5);
  mcv.style.width = Math.floor(w * s) + 'px';
  mcv.style.height = Math.floor(h * s) + 'px';
}
function drawMap(dt) {
  ensureMap();
  resizeMap();
  mapAnim += dt;
  const g = mctx, m = MAP, p = m.p;
  g.imageSmoothingEnabled = false;
  if (!m.cache) m.cache = mapCache();
  // camera follows the player, clamped to the map edges
  const cx = Math.max(0, Math.min(m.w * MT - mcv.width, Math.round(p.x * MT + 16 - mcv.width / 2)));
  const cy = Math.max(0, Math.min(m.h * MT - mcv.height, Math.round(p.y * MT + 16 - mcv.height / 2)));
  const [shx, shy] = shakeOffset();
  m.cam = { x: cx + shx, y: cy + shy };
  g.clearRect(0, 0, mcv.width, mcv.height);
  // animated water under the (transparent-where-wet) map
  const wf = Math.floor(mapAnim * 3);
  for (const [x, y, foam] of m.water) {
    const px = x * MT - m.cam.x, py = y * MT - m.cam.y;
    if (px < -MT || py < -MT || px > mcv.width || py > mcv.height) continue;
    g.drawImage(IMG[`map/${foam ? 'foam' : 'wave'}_${(wf + (foam ? 0 : y % 2)) % 4}`], px, py);
  }
  g.drawImage(m.cache, -m.cam.x, -m.cam.y);
  g.save(); g.translate(-m.cam.x, -m.cam.y);
  const targets = jobTargets();
  g.font = '18px VT323, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const b of m.blocks) {
    if (!b.loc && !b.name) continue; // scenery has no sign
    const lx = (b.bx + 1.5) * MT, ly = b.y0 * MT + 2;
    const name = b.loc ? LOC[b.loc].name : b.name, w = g.measureText(name).width + 10;
    const hot = b.loc && m.hoverLoc === b.loc;
    g.fillStyle = hot ? '#5a4513ee' : b.loc ? '#000c' : '#1d2a44cc';
    g.fillRect(lx - w / 2, ly - 9, w, 18);
    if (hot) { g.strokeStyle = '#f2c53d'; g.lineWidth = 2; g.strokeRect(lx - w / 2, ly - 9, w, 18); }
    g.fillStyle = b.loc === 'hideout' ? '#7fc46a' : hot ? '#ffe9a3' : !b.loc ? '#9fc3ff' : LOC[b.loc].city ? '#ffcf8a' : '#e9e4d6';
    g.fillText(name, lx, ly + 1);
    if (targets.has(b.loc)) g.drawImage(IMG['icons/star'], lx - 16, ly - 44 + Math.sin(mapAnim * 5) * 4, 32, 32);
  }
  g.fillStyle = '#f2c53d88';
  for (const [x, y] of m.path) g.fillRect(x * MT + 13, y * MT + 13, 6, 6);
  for (const c of m.cash) g.drawImage(IMG['map/cash'], c.x * MT, c.y * MT + Math.sin(mapAnim * 4 + c.x) * 2);
  drawDecals(g);
  drawLife(g, Math.floor(mapAnim * 6) % 2);
  g.restore();
  drawWeather(g, dt);
  drawWaypoint(g);
  drawRoomTitle(g);
  drawVoidHud(g);
  drawMinimap(targets);
}
// minimap in the top-right corner when the city doesn't fit on screen
function drawMinimap(targets) {
  const m = MAP;
  if (m.w <= VW && m.h <= VH) { m.mini = null; return; }
  const s = 170 / (m.w * MT), mw = m.w * MT * s, mh = m.h * MT * s;
  const x0 = mcv.width - mw - 8, y0 = 8, g = mctx;
  m.mini = { x0, y0, s, mw, mh };
  g.fillStyle = '#000b'; g.fillRect(x0 - 4, y0 - 4, mw + 8, mh + 8);
  g.imageSmoothingEnabled = true;
  g.fillStyle = '#346eb4'; g.fillRect(x0, y0, mw, mh);  // water isn't in the cache
  g.drawImage(m.cache, x0, y0, mw, mh);
  g.imageSmoothingEnabled = false;
  drawMinimapIcons(g, m.mini);
  g.strokeStyle = '#ffffffaa'; g.lineWidth = 1;
  g.strokeRect(x0 + m.cam.x * s, y0 + m.cam.y * s, mcv.width * s, mcv.height * s);
  for (const b of m.blocks) if (targets.has(b.loc)) {
    g.fillStyle = '#f2c53d'; g.fillRect(x0 + (b.bx + 1) * MT * s - 3, y0 + b.y0 * MT * s - 3, 7, 7);
  }
  g.fillStyle = '#e5534b';
  for (const c of m.cops) g.fillRect(x0 + (c.x + 0.5) * MT * s - 2, y0 + (c.y + 0.5) * MT * s - 2, 4, 4);
  g.fillStyle = '#7fc46a';
  g.fillRect(x0 + (m.p.x + 0.5) * MT * s - 3, y0 + (m.p.y + 0.5) * MT * s - 3, 6, 6);
}

function mapPointFromEvent(e) {
  const r = mcv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * mcv.width / r.width, y: (e.clientY - r.top) * mcv.height / r.height };
}
function mapTileFromEvent(e) {
  const pt = mapPointFromEvent(e), mi = MAP.mini;
  if (mi && pt.x >= mi.x0 && pt.x <= mi.x0 + mi.mw && pt.y >= mi.y0 && pt.y <= mi.y0 + mi.mh)
    return { x: Math.floor((pt.x - mi.x0) / mi.s / MT), y: Math.floor((pt.y - mi.y0) / mi.s / MT), mini: true };
  return { x: Math.floor((pt.x + MAP.cam.x) / MT), y: Math.floor((pt.y + MAP.cam.y) / MT) };
}
mcv.addEventListener('mousemove', e => {
  if (!MAP) return;
  const t = mapTileFromEvent(e), b = blockAt(t.x, t.y);
  MAP.hoverLoc = b && b.loc ? b.loc : null;
  mcv.style.cursor = t.mini || (b && b.loc) ? 'pointer' : walkable(t.x, t.y) ? 'crosshair' : 'default';
});
mcv.addEventListener('mouseleave', () => { if (MAP) MAP.hoverLoc = null; });
mcv.addEventListener('mousedown', e => {
  if (e.button !== 0 || !MAP || MAP.open) return;
  const t = mapTileFromEvent(e), b = blockAt(t.x, t.y);
  if (b && b.loc) { setWaypoint(b.loc, true); return; }
  let goal = b && b.loc ? b.door : [t.x, t.y];
  if (!(b && b.loc) && !walkable(...goal)) {
    // clicked scenery: walk to the nearest sidewalk instead
    if (!b) return;
    goal = b.entry;
  }
  MAP.path = bfs(MAP.p.tx, MAP.p.ty, ...goal);
});
window.addEventListener('keydown', e => {
  if ($('mapView').hidden || e.target.closest('textarea, input')) return;
  if (KEYDIR[e.code]) { keysDown.add(e.code); e.preventDefault(); }
  if (e.key === 'Escape' && MAP && MAP.open) closeLoc();
});
window.addEventListener('keyup', e => keysDown.delete(e.code));
window.addEventListener('blur', () => keysDown.clear());

// ------------------------------------------------------------------ street life
// Pedestrians (some walking dogs), stray dogs, civilian traffic and traffic lights at junctions.
const PED_GROUND = ['walk', 'path', 'plaza', 'grass', 'sand', 'pier'];
const DIR_NAME = d => d[0] > 0 ? 'right' : d[0] < 0 ? 'left' : d[1] < 0 ? 'up' : 'down';
function spawnLife(m, r) {
  const W = m.w, key = (x, y) => y * W + x, ci = cityIdx();
  const road = (x, y) => ['road', 'bridge'].includes(m.grid[y] && m.grid[y][x]);
  // junctions: road tiles where 3 or 4 roads meet get traffic lights
  m.juncs = new Map(); m.inters = new Set();
  for (let y = 0; y < m.h; y++) for (let x = 0; x < W; x++) {
    if (m.grid[y][x] !== 'road') continue;
    const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => road(x + dx, y + dy)).length;
    if (n >= 3) m.inters.add(key(x, y));
    // lights at crossings and T-junctions, but never two lit junctions within a few tiles of each other
    const crowded = [...m.juncs.values()].some(j => Math.abs(j.x - x) + Math.abs(j.y - y) <= 4);
    if (n >= 3 && !crowded) m.juncs.set(key(x, y), { x, y, off: Math.floor(r() * 12) });
  }
  m.t = 0;
  const pickT = a => a[Math.floor(r() * a.length)];
  const tiles = pred => { const out = []; for (let y = 0; y < m.h; y++) for (let x = 0; x < W; x++) if (pred(x, y, m.grid[y][x])) out.push([x, y]); return out; };
  const open = (x, y) => !m.blocked.has(key(x, y));
  const shopsAt = m.blocks.filter(b => b.loc).map(b => b.entry);
  const parkSpots = tiles((x, y, t) => (t === 'path' || t === 'plaza' || t === 'sand' || t === 'pier') && open(x, y));
  const sidewalks = tiles((x, y, t) => t === 'walk' && open(x, y));
  const lawns = tiles((x, y, t) => (t === 'grass' || t === 'path') && open(x, y));
  const roadTiles = tiles((x, y, t) => t === 'road' && !m.inters.has(key(x, y)));
  const near = (pool, [x, y], rad) => { const c = pool.filter(([a, b]) => Math.abs(a - x) + Math.abs(b - y) <= rad); return c.length ? pickT(c) : pickT(pool); };

  // pedestrians: a daily loop like home -> a shop -> the park -> another errand -> home
  m.peds = [];
  for (let i = 0; i < 8 + ci * 5; i++) {
    let home, rt = null;
    for (let tries = 0; tries < 6 && !rt; tries++) {  // some spots can't be reached (e.g. a fenced-in lawn): try others
      home = pickT(sidewalks.length ? sidewalks : lawns);
      rt = loopRoute(m, [home, near(shopsAt, home, 18), near(parkSpots, home, 16), r() < 0.6 ? near(shopsAt, home, 22) : near(sidewalks, home, 14)], pedCost);
    }
    if (!rt) continue;
    const ped = { ...rt, x: rt.route[0][0], y: rt.route[0][1], tx: rt.route[0][0], ty: rt.route[0][1], ri: 0, d: [0, 1],
      look: Math.floor(r() * 8), speed: 1.1 + r() * 0.6, pause: r() * 3, walkT: 0, shopStops: new Set(shopsAt.map(([x, y]) => key(x, y))) };
    if (r() < 0.4) ped.dog = { x: ped.x, y: ped.y, look: Math.floor(r() * 3), d: [1, 0] };
    m.peds.push(ped);
  }
  // stray dogs: rounds of their own neighbourhood
  m.strays = [];
  for (let i = 0; i < 2 + ci && lawns.length; i++) {
    let a, rt = null;
    for (let tries = 0; tries < 6 && !rt; tries++) {
      a = pickT(lawns);
      rt = loopRoute(m, [a, near(lawns, a, 8), near(parkSpots, a, 10), near(lawns, a, 8)], dogCost);
    }
    if (!rt) continue;
    m.strays.push({ ...rt, x: a[0], y: a[1], tx: a[0], ty: a[1], ri: 0, d: [1, 0], look: Math.floor(r() * 3), speed: 1.8, pause: 0, walkT: 0 });
  }
  spawnBirds(m, r);
  // cars: fixed loops through town
  m.cars = [];
  for (let i = 0; i < 4 + ci * 3 && roadTiles.length; i++) {
    let rt = null;
    for (let tries = 0; tries < 6 && (!rt || rt.route.length < 4); tries++) rt = loopRoute(m, [pickT(roadTiles), pickT(roadTiles), pickT(roadTiles)], carCost);
    if (!rt || rt.route.length < 4) continue;
    const [x, y] = rt.route[0], [x2, y2] = rt.route[1];
    m.cars.push({ route: rt.route, ri: 0, x, y, tx: x, ty: y, d: [x2 - x, y2 - y], col: Math.floor(r() * 6), wait: 0 });
  }
}
// ---- routes: loops through waypoints, precomputed once with a cheapest-path search
const pedCost = (x, y) => {
  const t = tileAt(x, y);
  if (!t || MAP.blocked.has(y * MAP.w + x)) return Infinity;
  if (PED_GROUND.includes(t)) return 1;
  return t === 'road' || t === 'bridge' ? (MAP.inters.has(y * MAP.w + x) ? 12 : 5) : Infinity;  // cross mid-block, not in intersections
};
const dogCost = (x, y) => ['grass', 'path'].includes(tileAt(x, y)) && !MAP.blocked.has(y * MAP.w + x) ? 1 : pedCost(x, y) + 1;
const carCost = (x, y) => drivable(x, y) ? 1 : Infinity;
function cheapestPath(sx, sy, gx, gy, cost) {
  const W = MAP.w, N = W * MAP.h, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const heap = [[0, sy * W + sx]], push = e => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r2 = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r2 < heap.length && heap[r2][0] < heap[m][0]) m = r2; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  dist[sy * W + sx] = 0;
  const goal = gy * W + gx;
  while (heap.length) {
    const [dd, k] = pop();
    if (dd > dist[k]) continue;
    if (k === goal) break;
    const x = k % W, y = (k - x) / W;
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ax, ny = y + ay, c = cost(nx, ny);
      if (c === Infinity) continue;
      const nk = ny * W + nx;
      if (dd + c < dist[nk]) { dist[nk] = dd + c; prev[nk] = k; push([dd + c, nk]); }
    }
  }
  if (dist[goal] === Infinity) return null;
  const out = [];
  for (let k = goal; k !== sy * W + sx; k = prev[k]) out.unshift([k % W, Math.floor(k / W)]);
  return out;
}
function loopRoute(m, pts, cost) {
  const prevMap = MAP; MAP = m;
  pts = pts.filter((q, i) => pts.findIndex(o => o[0] === q[0] && o[1] === q[1]) === i);
  const route = [pts[0]], stops = new Set([0]);
  for (let i = 0; i < pts.length; i++) {
    const a = route[route.length - 1], b = pts[(i + 1) % pts.length];
    const seg = cheapestPath(a[0], a[1], b[0], b[1], cost);
    if (!seg) { MAP = prevMap; return null; }
    route.push(...seg);
    stops.add(route.length - 1);
  }
  route.pop(); stops.delete(route.length);  // last tile is the start again
  MAP = prevMap;
  return route.length > 1 ? { route, stops } : null;
}
// walk the next step of a route, pausing at waypoints (and ducking into shops)
function followRoute(o, dt) {
  const dx = o.tx - o.x, dy = o.ty - o.y, dist = Math.hypot(dx, dy);
  if (dist > 0.001) { const st = Math.min(dist, o.speed * dt); o.x += dx / dist * st; o.y += dy / dist * st; o.walkT += dt; return; }
  o.x = o.tx; o.y = o.ty; o.walkT = 0;
  if (o.pause > 0) { o.pause -= dt; if (o.pause <= 0) o.inside = false; return; }
  if (o.stops && o.stops.has(o.ri) && !o.stopped) {
    o.stopped = true; o.pause = 2 + Math.random() * 4;
    o.inside = !!(o.shopStops && o.shopStops.has(o.y * MAP.w + o.x));
    return;
  }
  o.stopped = false;
  o.ri = (o.ri + 1) % o.route.length;
  const [nx, ny] = o.route[o.ri];
  o.d = [Math.sign(nx - o.x), Math.sign(ny - o.y)];
  o.tx = nx; o.ty = ny;
}
// NS and EW take turns: 5s green, 1s yellow, then red while the other way goes
function lightState(j, axis) {
  const t = (MAP.t + j.off) % 12;
  if (axis === 'ns') return t < 5 ? 'green' : t < 6 ? 'yellow' : 'red';
  return t >= 6 && t < 11 ? 'green' : t >= 11 ? 'yellow' : 'red';
}
const at = (o, x, y) => Math.round(o.x) === x && Math.round(o.y) === y;
function lifeTick(dt) {
  const m = MAP;
  m.t += dt;
  for (const ped of m.peds) {
    if (ped.hurt) continue;  // knocked flat by a Hollow Purple (purple.js)
    if (!(ped.flee && pedFlee(ped, dt))) followRoute(ped, dt);
    if (ped.dog && !ped.inside) {  // dog trots a little behind its owner (and waits outside shops)
      const g = ped.dog, bx = ped.x - ped.d[0] * 0.75, by = ped.y - ped.d[1] * 0.75;
      if (Math.hypot(bx - g.x, by - g.y) > 2) { g.x = bx; g.y = by; }
      const k = Math.min(1, dt * 5), ddx = (bx - g.x) * k, ddy = (by - g.y) * k;
      g.x += ddx; g.y += ddy;
      if (Math.abs(ddx) > 0.002) g.d = [Math.sign(ddx), 0];
      g.moving = Math.hypot(ddx, ddy) > 0.002;
    } else if (ped.dog) ped.dog.moving = false;
  }
  for (const d of m.strays) if (!(d.flee && pedFlee(d, dt))) followRoute(d, dt);
  birdTick(dt);
  // traffic follows its loop but stops at red lights, behind other cars, and for anyone ahead
  const speed = 2.2;
  for (const c of m.cars) {
    const dx = c.tx - c.x, dy = c.ty - c.y, dist = Math.hypot(dx, dy);
    if (dist > 0.001) { const st = Math.min(dist, speed * dt); c.x += dx / dist * st; c.y += dy / dist * st; continue; }
    c.x = c.tx; c.y = c.ty;
    const ni = (c.ri + 1) % c.route.length, [nx, ny] = c.route[ni], nd = [nx - c.x, ny - c.y];
    let go = true;
    const j = m.juncs.get(ny * m.w + nx);
    if (j && !m.juncs.has(c.y * m.w + c.x) && lightState(j, nd[0] ? 'ew' : 'ns') !== 'green') go = false;
    else {
      const blocking = o => (at(o, nx, ny) || (o.tx === nx && o.ty === ny));
      if (m.cars.some(o => o !== c && blocking(o) && !(o.d[0] === -nd[0] && o.d[1] === -nd[1]))) go = false;
      if (at(m.p, nx, ny) || m.peds.some(o => !o.inside && at(o, nx, ny)) || m.strays.some(o => at(o, nx, ny))) go = false;
      if (!go) { c.wait += dt; if (c.wait > 6) go = true; }  // never gridlock forever
    }
    if (!go) continue;
    c.wait = 0; c.ri = ni; c.d = nd; c.tx = nx; c.ty = ny;
  }
}
// cars drive on the right: shift them to their side of the road
const laneOff = d => d[0] > 0 ? [0, 7] : d[0] < 0 ? [0, -7] : d[1] > 0 ? [-7, 0] : [7, 0];
function drawLife(g, f) {
  const m = MAP, items = [];
  for (const j of m.juncs.values()) {  // signal heads on two corners of each junction
    items.push({ y: j.y - 0.4, draw: () => g.drawImage(IMG[`map/light_${lightState(j, 'ns')}`], j.x * MT - 10, j.y * MT - 22, 12, 28) });
    items.push({ y: j.y + 0.9, draw: () => g.drawImage(IMG[`map/light_${lightState(j, 'ew')}`], j.x * MT + MT - 2, j.y * MT + MT - 22, 12, 28) });
  }
  for (const ped of m.peds) {
    if ((S.weather.kind === 'rain' && ped.look % 2) || (S.weather.kind === 'snow' && ped.look % 3 === 0)) continue;  // stayed home
    const pf = ped.walkT > 0 && ped.pause <= 0 ? Math.floor(ped.walkT * 7) % 2 : 0;
    if (ped.dog) {
      const dg = ped.dog;
      items.push({ y: dg.y, draw: () => {
        g.strokeStyle = '#3a2a20'; g.lineWidth = 1;
        if (!ped.inside) { g.beginPath(); g.moveTo(ped.x * MT + 18, ped.y * MT + 14); g.lineTo(dg.x * MT + 16, dg.y * MT + 20); g.stroke(); }
        g.drawImage(IMG[`map/dog_${dg.look}_${dg.d[0] < 0 ? 'left' : 'right'}_${dg.moving ? f : 0}`], dg.x * MT + 5, dg.y * MT + 8, 22, 22);
      } });
    }
    if (!ped.inside && !ped.hurt) items.push({ y: ped.y, draw: () => g.drawImage(IMG[`map/ped_${ped.look}_${DIR_NAME(ped.d)}_${pf}`], Math.round(ped.x * MT), Math.round(ped.y * MT) - 4, 32, 32) });
  }
  for (const d of m.strays) {
    const moving = d.pause <= 0 && (d.tx !== d.x || d.ty !== d.y);
    items.push({ y: d.y, draw: () => g.drawImage(IMG[`map/dog_${d.look}_${d.d[0] < 0 ? 'left' : 'right'}_${moving ? f : 0}`], d.x * MT + 5, d.y * MT + 8, 22, 22) });
  }
  for (const c of m.cars) {
    const [ox, oy] = laneOff(c.d);
    items.push({ y: c.y, draw: () => g.drawImage(IMG[`map/traffic_${c.col}_${DIR_NAME(c.d)}`], c.x * MT + 3 + ox, c.y * MT + 3 + oy, 26, 26) });
  }
  for (const c of m.cops) {
    const [ox, oy] = laneOff(c.d);
    items.push({ y: c.y, draw: () => g.drawImage(IMG[`map/cop_${c.d[0] ? 'h' : 'v'}_${f}`], c.x * MT + 2 + ox, c.y * MT + 2 + oy, 28, 28) });
  }
  const p = m.p, pf = p.walkT > 0 ? Math.floor(p.walkT * 8) % 2 : 0;
  // the player is drawn at 90% size, feet on the same spot; in the car it sits in its lane
  if (driving()) {
    const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[p.dir], [ox, oy] = laneOff(d);
    items.push({ y: p.y + 0.01, draw: () => g.drawImage(IMG[`map/mycar_${p.dir}`], p.x * MT + 2 + ox, p.y * MT + 2 + oy, 28, 28) });
  } else if (!m.fall) items.push({ y: p.y + 0.01, draw: () => {
    const k = bigScale(), jh = jumpHeight(p) * k, px = Math.round(p.x * MT), py = Math.round(p.y * MT);
    if (jh) {  // the shadow stays on the ground and shrinks as you rise
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(px + 16, py + 24, Math.max(2, 7 * k - jh * 0.3), 2.5 * k, 0, 0, Math.PI * 2); g.fill();
    }
    const img = IMG[(typeof playerSpriteKey === 'function' && playerSpriteKey(p)) || `map/player_${fitNow()}_${p.dir}_${jh ? 0 : pf}`], spin = jumpSpin(p);  // dev.js: the Collector's smoking poses
    // biggie: the body (below the neck) is drawn k times bigger, the head stays normal size on top.
    // The sprite is 32px: rows 0-11 are the head, rows 12-31 the body, feet at row 28.
    const HEAD = 12, bodyW = 32 * k, bodyH = (32 - HEAD) * k;
    const bodyTop = py + 24 - (28 - HEAD) * k - jh, headTop = bodyTop - HEAD + (k > 1 ? 2 : 0);
    const midX = px + 16, midY = (headTop + bodyTop + bodyH) / 2;
    g.save();
    if (spin) { g.translate(midX, midY); g.rotate(spin * Math.PI * 2); g.translate(-midX, -midY); }  // the maid does a full 360 in the air
    g.drawImage(img, 0, HEAD, 32, 32 - HEAD, midX - bodyW / 2, bodyTop, bodyW, bodyH);
    g.drawImage(img, 0, 0, 32, HEAD, px, headTop, 32, HEAD);  // pixel-exact, already 10% smaller in the art
    g.restore();
  } });
  drawStranger(g, items);
  drawInteriorLife(g, items, f);
  drawVoid(g, items);
  const sky = drawBirds(g, items);
  items.sort((a, b) => a.y - b.y).forEach(i => i.draw());
  sky();
}

// ------------------------------------------------------------------ birds
// Ground birds peck around plazas, parks and beaches and scatter when anything comes close;
// flocks fly over now and then with their shadows sliding across the ground.
function spawnBirds(m, r) {
  const W = m.w, spots = { plaza: [], park: [], sand: [] };
  for (let y = 0; y < m.h; y++) for (let x = 0; x < W; x++) {
    if (m.blocked.has(y * W + x)) continue;
    const t = m.grid[y][x];
    if (t === 'plaza' || t === 'walk') spots.plaza.push([x, y]);
    else if (t === 'path' || t === 'grass') spots.park.push([x, y]);
    else if (t === 'sand' || t === 'pier') spots.sand.push([x, y]);
  }
  m.birdSpots = [...spots.plaza, ...spots.park, ...spots.sand];
  m.birds = []; m.flocks = []; m.flockT = 4 + r() * 6;
  const groups = 3 + cityIdx() * 2;
  for (let g = 0; g < groups; g++) {
    const beach = spots.sand.length && g % 3 === 0;
    const pool = beach ? spots.sand : g % 2 ? spots.park : spots.plaza;
    if (!pool.length) continue;
    const [x, y] = pool[Math.floor(r() * pool.length)];
    const kind = beach ? 'gull' : r() < 0.6 ? 'pigeon' : 'sparrow';
    for (let i = 0; i < 3 + Math.floor(r() * 3); i++) {
      const bx = x + (r() - 0.5) * 1.6, by = y + (r() - 0.5) * 1.2;
      m.birds.push({ kind, x: bx, y: by, gx: bx, gy: by, alt: 0, state: 'ground', flip: r() < 0.5, peck: 0, hopT: r() * 2, vx: 0, vy: 0, t: 0 });
    }
  }
}
function birdTick(dt) {
  const m = MAP;
  const threats = [m.p, ...m.peds.filter(q => !q.inside), ...m.peds.filter(q => q.dog).map(q => q.dog), ...m.strays, ...m.cars, ...m.cops];
  for (const b of m.birds) {
    b.t += dt;
    if (b.state === 'ground') {
      // something too close: take off away from it
      const th = threats.find(o => Math.hypot(o.x - b.x, o.y - b.y) < 1.4);
      if (th) {
        if (th === m.p) S.stats.birds++;
        const dx = b.x - th.x || Math.random() - 0.5, dy = b.y - th.y || -0.5, n = Math.hypot(dx, dy) || 1;
        b.state = 'fly'; b.t = 0; b.vx = dx / n * 4 + (Math.random() - 0.5); b.vy = dy / n * 4 - 1.5; b.flip = b.vx > 0;
        b.flyFor = 1.5 + Math.random() * 2;
        continue;
      }
      b.hopT -= dt;
      if (b.hopT <= 0) {  // little hop, then peck for a bit
        b.hopT = 0.6 + Math.random() * 2.2;
        b.gx = b.x + (Math.random() - 0.5) * 0.7; b.gy = b.y + (Math.random() - 0.5) * 0.5;
        b.flip = b.gx > b.x;
      }
      b.x += (b.gx - b.x) * Math.min(1, dt * 6); b.y += (b.gy - b.y) * Math.min(1, dt * 6);
      b.peck = Math.random() < dt * 3 ? 1 - b.peck : b.peck;
    } else if (b.state === 'fly') {
      b.alt = Math.min(2.6, b.alt + dt * 3);
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.t > b.flyFor) {  // pick somewhere new to land
        const [lx, ly] = m.birdSpots[Math.floor(Math.random() * m.birdSpots.length)];
        const tx = lx + Math.random() * 0.8, ty = ly + Math.random() * 0.6;
        b.state = 'land'; b.gx = tx; b.gy = ty;
      }
    } else {  // gliding in to land
      const dx = b.gx - b.x, dy = b.gy - b.y, d = Math.hypot(dx, dy), sp = 5;
      b.flip = dx > 0;
      if (d > 0.05) { b.x += dx / d * Math.min(d, sp * dt); b.y += dy / d * Math.min(d, sp * dt); }
      b.alt = Math.max(0, Math.min(b.alt, d * 0.6));
      if (d <= 0.05) { b.state = 'ground'; b.alt = 0; b.hopT = 1 + Math.random() * 2; }
    }
  }
  // flocks crossing the sky in a V
  m.flockT -= dt;
  if (m.flockT <= 0) {
    m.flockT = 10 + Math.random() * 14;
    const fromLeft = Math.random() < 0.5, y0 = 2 + Math.random() * (m.h - 4), n = 5 + Math.floor(Math.random() * 5);
    const vx = (fromLeft ? 1 : -1) * (3.5 + Math.random()), vy = (Math.random() - 0.5) * 0.8;
    const kind = MAP.birdSpots.length && CITY_WATER[S.city]?.lake && Math.random() < 0.5 ? 'gull' : 'pigeon';
    const members = [];
    for (let i = 0; i < n; i++) {
      const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
      members.push({ ox: -row * 0.7 * Math.sign(vx), oy: side * row * 0.5, ph: Math.random() * 6 });
    }
    m.flocks.push({ x: fromLeft ? -3 : m.w + 3, y: y0, vx, vy, kind, members });
  }
  for (const f of m.flocks) { f.x += f.vx * dt; f.y += f.vy * dt; }
  m.flocks = m.flocks.filter(f => f.x > -8 && f.x < m.w + 8);
}
function drawBirds(g, items) {
  const m = MAP, T = mapAnim;
  for (const b of m.birds) {
    if (b.state === 'ground') {
      items.push({ y: b.y, draw: () => {
        const img = IMG[`map/bird_${b.kind}_stand_${b.peck}`];
        g.save(); g.translate(b.x * MT + 16, b.y * MT + 18); if (b.flip) g.scale(-1, 1);
        g.drawImage(img, -10, -10, 20, 20); g.restore();
      } });
    }
  }
  // birds in the air go on top of everything, with a shadow on the ground
  return () => {
    const fly = (kind, x, y, alt, flip, ph) => {
      g.fillStyle = '#0003';
      g.beginPath(); g.ellipse(x * MT + 16, y * MT + 20, 6, 2.5, 0, 0, Math.PI * 2); g.fill();
      const img = IMG[`map/bird_${kind}_fly_${Math.floor(T * 9 + ph) % 2}`];
      g.save(); g.translate(x * MT + 16, y * MT + 16 - alt * MT); if (flip) g.scale(-1, 1);
      g.drawImage(img, -12, -10, 24, 20); g.restore();
    };
    for (const b of m.birds) if (b.state !== 'ground') fly(b.kind, b.x, b.y, b.alt, b.flip, b.x);
    for (const f of m.flocks) for (const mb of f.members) fly(f.kind, f.x + mb.ox, f.y + mb.oy, 3.2, f.vx > 0, mb.ph);
  };
}

// ------------------------------------------------------------------ location panel
function openLoc(loc) {
  MAP.open = loc;
  keysDown.clear();
  if (!S.stats.visited[loc]) S.stats.visited[loc] = true;
  jobsOnVisit(loc);
  $('locPanel').hidden = false;
  renderLoc();
  if (loc === 'hideout') { closeLoc(); switchTab('hideout'); }
}
function closeLoc() {
  if (!MAP || !MAP.open) return;
  MAP.game = null; GAME = null;
  const b = MAP.blocks.find(q => q.loc === MAP.open);
  MAP.open = null; MAP.p.dir = 'down';
  if (b) { MAP.p.x = MAP.p.tx = b.entry[0]; MAP.p.y = MAP.p.ty = b.entry[1]; }
  $('locPanel').hidden = true;
}
const btn = (act, label, ok = true, cls = '') => `<button class="btn ${cls}" data-act="${act}" ${ok ? '' : 'disabled'}>${label}</button>`;
const cdTxt = k => cdLeft(k) ? ` (${Math.ceil(cdLeft(k))}s)` : '';

function jobBoardHtml(src) {
  const jobs = board(src);
  let h = `<h4>${JOB_SRC[src].title}</h4>`;
  if (!jobs.length) h += `<div class="ld">No more jobs. New ones in ${Math.ceil(S.jobs.next[`${S.city}:${src}`] - S.time)}s.</div>`;
  for (const j of jobs) {
    h += `<div class="job"><div>${j.title}</div><div class="ld">Pays ${fmt(j.reward)} · ${Math.round(j.time / 60 * 10) / 10} min${j.shady ? ' · +heat' : ''}</div>` +
      btn(`job:${src}:${j.id}`, 'Take job', S.jobs.active.length < 2, 'small gold') + `</div>`;
  }
  return h;
}
function serviceHtml(loc) {
  const c = CITY[S.city], ci = cityIdx();
  switch (loc) {
    case 'store': {
      const pp = Math.round(35 * feeMul('paper_crate')), ip = Math.round(70 * feeMul('ink_barrel'));
      return `<h4>Counter</h4><div class="row">${btn('buy:paper', `Buy 50 ${icon('paper', 'i')} for ${fmt(pp)}`, S.cash >= pp && room('paper', 1))}</div>` +
        `<div class="row">${btn('buy:ink', `Buy 50 ${icon('ink', 'i')} for ${fmt(ip)}`, S.cash >= ip && room('ink', 1))}</div>`;
    }
    case 'gas':
      return `<h4>Counter</h4><div class="ld">Scratch tickets: 1 in 100 wins $2,500.</div>` +
        `<div class="row">${btn('scratch', `Scratch ticket $20${cdTxt('scratch')}`, S.cash >= 20 && !cdLeft('scratch'))}</div>`;
    case 'alley': {
      const cost = niceRound(300 * c.price);
      return jobBoardHtml('alley') + `<h4>Trunk sale</h4><div class="ld">200 paper + 200 ink that fell off a truck. Draws a little heat.</div>` +
        `<div class="row">${btn('hot', `Buy for ${fmt(cost)}${cdTxt('hot')}`, S.cash >= cost && !cdLeft('hot'))}</div>`;
    }
    case 'bank': {
      const cap = [5000, 25000, 150000, 1000000, 5000000][ci];
      if (S.loan) return `<h4>Your loan</h4><div class="ld">You owe ${fmt(S.loan)}. 25% of all income pays it off automatically.</div>` +
        `<div class="row">${btn('repay', `Repay ${fmt(Math.min(S.cash, S.loan))}`, S.cash >= 1)}</div>`;
      return `<h4>Loans</h4><div class="ld">Borrow now, pay back 120%. 25% of your income goes to the loan until it's paid.</div>` +
        `<div class="row">${btn('loan', `Borrow ${fmt(cap)}`)}</div>`;
    }
    case 'police': {
      const cost = bribeCost();
      return `<h4>Desk sergeant</h4><div class="ld">${c.name} heat: ${Math.floor(cs().heat)}%. A bribe cuts it by 50 points.</div>` +
        `<div class="row">${btn('bribe', `Bribe ${fmt(cost)}${cdTxt('bribe')}`, S.cash >= cost && cs().heat >= 1 && !cdLeft('bribe'))}</div>`;
    }
    case 'casino': {
      const win = has('vip') ? 50 : 45;
      return `<h4>Blackjack table</h4><div class="ld">Win ${win}% of the time and double your bet.</div><div class="row">` +
        [100, 1000, 10000, 100000, 1000000].filter((v, i) => i <= ci + 1).map(v => btn(`bet:${v}`, `Bet ${fmtK(v)}`, S.cash >= v && !cdLeft('bet'), 'small')).join('') +
        `</div>${cdLeft('bet') ? `<div class="ld">Shuffling… ${Math.ceil(cdLeft('bet'))}s</div>` : ''}`;
    }
    case 'diner':
      return jobBoardHtml('diner') + crewHtml() + `<h4>Gossip</h4><div class="ld">The waitress hears everything.</div><div class="row">${btn('rumor', 'Buy a rumor ($50)', S.cash >= 50)}</div>`;
    case 'laundro': {
      const n = washSize(), ps = washPrice('stack'), pp = washPrice('pstack');
      return `<h4>Wash stacks</h4><div class="ld">Up to ${n} stacks per load. Pays ${Math.round(washRate() * 100)}% of street price, no heat.</div>` +
        `<div class="row">${btn('wash:stack', `Wash ${icon('stack', 'i')} ${fmt(ps)} each${cdTxt('wash')}`, S.inv.stack >= 1 && !cdLeft('wash'))}</div>` +
        `<div class="row">${btn('wash:pstack', `Wash ${icon('pstack', 'i')} ${fmt(pp)} each${cdTxt('wash')}`, S.inv.pstack >= 1 && !cdLeft('wash'))}</div>`;
    }
    case 'bus':
      return `<h4>Tickets</h4><div class="row">${btn('roadmap', 'Open the road map ▸', true, 'gold')}</div>` + citiesHtml();
    case 'mill': {
      const cost = Math.round(250 * feeMul('paper_pallet'));
      return `<h4>Loading dock</h4><div class="ld">Paper by the pallet, straight off the line.</div>` +
        `<div class="row">${btn('millbuy', `Buy 500 ${icon('paper', 'i')} for ${fmt(cost)}`, S.cash >= cost && room('paper', 1))}</div>`;
    }
    case 'tattoo':
      return jobBoardHtml('tattoo');
    case 'junkyard':
      return `<h4>Scrap heap</h4><div class="ld">Dig around. People throw away the strangest things.</div>` +
        `<div class="row">${btn('dig', `Dig for loot${cdTxt('dig')}`, !cdLeft('dig'))}</div>`;
    case 'chopshop': {
      const cost = niceRound(bribeCost() * 0.6);
      return `<h4>Swap cars</h4><div class="ld">Ditch the ride the cops saw. ${c.name} heat −25.</div>` +
        `<div class="row">${btn('ditch', `Swap for ${fmt(cost)}${cdTxt('ditch')}`, S.cash >= cost && cs().heat >= 1 && !cdLeft('ditch'))}</div>`;
    }
    case 'motel': {
      const cost = layLowCost();
      return `<h4>Front desk</h4><div class="ld">Lay low for a while. Heat −30 in every city.</div>` +
        `<div class="row">${btn('laylow', `Rent a room ${fmt(cost)}${cdTxt('laylow')}`, S.cash >= cost && !cdLeft('laylow'))}</div>`;
    }
    case 'docks':
      return bulkHtml('ship', 'Ship overseas', `Up to ${shipSize()} stacks per boat at 90% of street price. Barely any heat.`);
    case 'nightclub':
      return bulkHtml('club', 'Run it through the club', `Wash up to ${clubSize()} stacks a night at 80% of street price. No heat.`);
    case 'airstrip':
      return bulkHtml('fly', 'Cargo flight', `Fly up to ${flySize()} stacks to the cartel at 115% of street price. Draws heat.`);
    case 'barber': {
      const cost = niceRound(80 * (1 + ci));
      return wardrobeHtml() + `<h4>The chair</h4><div class="ld">A fresh cut and a shave. You look like a law-abiding citizen: ${c.name} heat −15.</div>` +
        `<div class="row">${btn('cut', `Get a cut ${fmt(cost)}${cdTxt('cut')}`, S.cash >= cost && !cdLeft('cut'))}</div>`;
    }
    case 'pizza': {
      const cost = niceRound(150 * (1 + ci) ** 1.5);
      return `<h4>Party size</h4><div class="ld">Pizza for the whole crew: every machine you own works 20% faster for 2 minutes.${buffOn('pizza') ? ' <b>(Active)</b>' : ''}</div>` +
        `<div class="row">${btn('pizza', `Order pizzas ${fmt(cost)}${cdTxt('pizza')}`, S.cash >= cost && !cdLeft('pizza'))}</div>`;
    }
    case 'arcade':
      return `<h4>Claw machine</h4><div class="ld">$20 a try. Prizes: cash, premium stacks, or a lucky charm for the casino.</div>` +
        `<div class="row">${btn('claw', `Play the claw ($20)${cdTxt('claw')}`, S.cash >= 20 && !cdLeft('claw'))}</div>`;
    case 'bar': {
      const cost = niceRound(300 * (1 + ci) ** 1.5);
      return `<h4>Behind the bar</h4><div class="ld">Buy a round for the house: your contacts pay 10% more for 2 minutes.${buffOn('round') ? ' <b>(Active)</b>' : ''}</div>` +
        `<div class="row">${btn('round', `Buy a round ${fmt(cost)}${cdTxt('round')}`, S.cash >= cost && !cdLeft('round'))}</div>` +
        `<div class="row">${btn('rumor', has('regular') ? 'Ask the bartender (free)' : 'Ask the bartender ($50)', has('regular') || S.cash >= 50)}</div>`;
    }
    case 'gym':
      return `<h4>Workout</h4><div class="ld">Leg day. Walk 25% faster for 3 minutes.${buffOn('gym') ? ' <b>(Active)</b>' : ''}</div>` +
        `<div class="row">${btn('gym', 'Work out ($30)', S.cash >= 30)}</div>`;
    case 'hotel': {
      const cost = niceRound(5000 * (1 + ci));
      return `<h4>Front desk</h4><div class="ld">Check into a suite under a fake name and lie low: ${c.name} heat −60.</div>` +
        `<div class="row">${btn('suite', `Book a suite ${fmt(cost)}${cdTxt('suite')}`, S.cash >= cost && !cdLeft('suite'))}</div>`;
    }
    case 'library':
      return `<h4>Reading room</h4><div class="ld">The librarian points you to the "special" section.</div>` +
        `<div class="row">${btn('study', `Read up (free)${cdTxt('study')}`, !cdLeft('study'))}</div>`;
    case 'techstore':
      return `<h4>Burners</h4><div class="ld">Swap every phone you own. Heat −10 in every city.</div>` +
        `<div class="row">${btn('burner', `Burner phones $2,000${cdTxt('burnerphone')}`, S.cash >= 2000 && !cdLeft('burnerphone'))}</div>`;
    case 'gallery':
      return `<h4>Acquisitions</h4><div class="ld">"Buy" a painting for cash, sell it back at auction. Washes up to 150 stacks at 85%, no heat.</div>` +
        ['stack', 'pstack'].map(k => `<div class="row">${btn(`art:${k}`, `${icon(k, 'i')} ${fmt(Math.round(unitPrice(k) * 0.85))} each${cdTxt('art')}`, S.inv[k] >= 1 && !cdLeft('art'))}</div>`).join('');
    case 'cardealer':
      return `<h4>Showroom</h4><div class="ld">Take something fast for a spin: your car goes twice as fast for 60 seconds.${has('car') ? '' : ' (You need a car first.)'}</div>` +
        `<div class="row">${btn('testdrive', `Test drive (free)${cdTxt('testdrive')}`, has('car') && !cdLeft('testdrive'))}</div>`;
    case 'country': {
      const cost = 1000000;
      return `<h4>Charity gala</h4><div class="ld">Rub elbows with the right people. All heat in every city drops to 0.</div>` +
        `<div class="row">${btn('gala', `Host a gala ${fmtK(cost)}${cdTxt('gala')}`, S.cash >= cost && !cdLeft('gala'))}</div>`;
    }
    default:
      return '';
  }
}
function renderLoc() {
  if (!MAP || !MAP.open) return;
  if (MAP.game) return renderGame();
  const loc = LOC[MAP.open], ci = cityIdx();
  let h = `<div class="lh"><img src="assets/map/bld_${loc.id}.png" alt=""><div><div class="ln">${loc.name}</div><div class="ld">${CITY[S.city].name} · ${loc.desc}</div></div></div>`;
  h += serviceHtml(loc.id);
  const deals = DEALS.filter(d => d.loc === loc.id);
  if (deals.length) {
    h += `<h4>Deals</h4>`;
    for (const d of deals) {
      const own = has(d.id), avail = ci >= d.city;
      h += `<div class="deal ${own ? 'own' : avail ? '' : 'locked'}"><div><div class="dn">${d.name}</div><div class="ld">${d.desc}</div></div>` +
        (own ? `<span class="ok">OWNED</span>` : avail ? btn(`deal:${d.id}`, fmtK(d.cost), S.cash >= d.cost, 'small gold')
          : `<span class="ld">${icon('lock', 'i')} ${CITIES[d.city].name}+</span>`) + `</div>`;
    }
  }
  h += `<div class="row end"><button class="btn" data-act="leave">Leave (Esc)</button></div>`;
  setHTML($('locPanel'), h);
}

// services
function bulkHtml(key, title, desc) {
  return `<h4>${title}</h4><div class="ld">${desc}</div>` +
    ['stack', 'pstack'].map(k => `<div class="row">${btn(`${key}:${k}`, `${icon(k, 'i')} ${fmt(Math.round(unitPrice(k) * BULK[key].rate))} each${cdTxt(key)}`, S.inv[k] >= 1 && !cdLeft(key))}</div>`).join('');
}
const shipSize = () => Math.round(60 * (has('container') ? 3 : 1) * (has('harborkey') ? 1.5 : 1));
const clubSize = () => 80 * (has('vipclub') ? 2 : 1);
const flySize = () => 300 * (has('jet') ? 2 : 1);
const layLowCost = () => niceRound(2000 * (1 + cityIdx()) ** 2);
// bulk sales at the docks, nightclub and airstrip
const BULK = {
  ship: { rate: 0.9, size: shipSize, heat: 0.05, cd: 90, stat: 'shipped', msg: n => `A boat carries ${n} stacks across the lake.` },
  club: { rate: 0.8, size: clubSize, heat: 0, cd: 60, stat: 'washed', msg: n => `${n} stacks became "bar revenue".` },
  fly: { rate: 1.15, size: flySize, heat: 0.08, cd: 180, stat: 'flights', msg: n => `Wheels up! ${n} stacks are flying south.` },
};
function bulkSell(key, kind) {
  const B = BULK[key], n = Math.min(Math.floor(S.inv[kind]), B.size());
  if (n < 1 || cdLeft(key)) return;
  const got = Math.round(n * unitPrice(kind) * B.rate);
  S.inv[kind] -= n; S.cash += loanCut(got); S.earned += got; S.stats.sold += n;
  S.stats[B.stat] += key === 'fly' ? 1 : n;
  cs().heat += n * B.heat * CITY[S.city].heat;
  S.cd[key] = S.time + B.cd * (key === 'ship' && has('harborkey') ? 0.5 : 1);
  toast(`${B.msg(n)} +${fmt(got)}`, 'good');
  if (cs().heat >= 100) raid();
}
function bribeCost() { return niceRound((100 + cs().heat * 20) * (1 + cityIdx()) ** 1.8); }
const washSize = () => 10 * (1 + cityIdx()) * (has('bigwash') ? 3 : 1);
const washRate = () => (has('soap') ? 0.75 : 0.55) + (has('tokens') ? 0.1 : 0);
const washPrice = kind => Math.round(unitPrice(kind) * washRate());
function doAct(act) {
  const [a, b, c2] = act.split(':'), c = CITY[S.city];
  if (a === 'leave') return closeLoc();
  if (a === 'crew') { crewAct(b, c2); renderLoc(); renderTop(); return; }
  if (a === 'fit') { fitAct(b, c2); renderLoc(); renderTop(); return; }
  if (a === 'void') { voidAct(b); renderTop(); return; }
  if (a === 'deal') {
    const d = DEAL[b];
    if (has(b) || S.cash < d.cost || cityIdx() < d.city) return;
    S.cash -= d.cost; S.upg[b] = true;
    toast(`Deal: ${d.name}!`, 'good'); save();
  } else if (a === 'job') acceptJob(b, +c2);
  else if (a === 'buy') {
    const cost = Math.round((b === 'paper' ? 35 : 70) * feeMul(b === 'paper' ? 'paper_crate' : 'ink_barrel'));
    if (S.cash < cost) return;
    S.cash -= cost; S.inv[b] = Math.min(cap(b), S.inv[b] + 50);
  } else if (a === 'scratch') {
    if (S.cash < 20 || cdLeft('scratch')) return;
    S.cash -= 20; S.cd.scratch = S.time + 3;
    const r = Math.random(), win = r < 0.01 ? 2500 : r < 0.08 ? 100 : r < 0.3 ? 20 : 0;
    S.cash += win;
    toast(win ? `Scratch ticket winner: ${fmt(win)}!` : 'No luck. Try again?', win ? 'good' : '');
  } else if (a === 'hot') {
    const cost = niceRound(300 * c.price);
    if (S.cash < cost || cdLeft('hot')) return;
    S.cash -= cost; S.cd.hot = S.time + 120;
    S.inv.paper = Math.min(cap('paper'), S.inv.paper + 200); S.inv.ink = Math.min(cap('ink'), S.inv.ink + 200);
    cs().heat += 4 * c.heat;
    toast('The trunk slams shut. Supplies delivered to your stash.', 'good');
  } else if (a === 'loan') {
    if (S.loan) return;
    const amt = [5000, 25000, 150000, 1000000, 5000000][cityIdx()];
    S.cash += amt; S.loan = Math.round(amt * 1.2);
    toast(`The bank lent you ${fmt(amt)}. You owe ${fmt(S.loan)}.`, 'good');
  } else if (a === 'repay') {
    const amt = Math.min(S.cash, S.loan);
    S.cash -= amt; S.loan -= amt;
    toast(S.loan ? `Paid ${fmt(amt)}. Still owe ${fmt(S.loan)}.` : 'Loan fully repaid!', 'good');
  } else if (a === 'bribe') {
    const cost = bribeCost();
    if (S.cash < cost || cdLeft('bribe')) return;
    S.cash -= cost; cs().heat = Math.max(0, cs().heat - 50); S.cd.bribe = S.time + 60; S.stats.bribes++;
    toast('The sergeant pockets the envelope. Heat −50.', 'good');
  } else if (a === 'bet') {
    const v = +b;
    if (S.cash < v || cdLeft('bet')) return;
    S.cd.bet = S.time + 3; S.stats.gambles++;
    if (Math.random() < (has('vip') ? 0.5 : 0.45) + (has('lucky') ? 0.05 : 0)) { S.cash += v; S.stats.betsWon++; toast(`Blackjack! You won ${fmt(v)}.`, 'good'); }
    else { S.cash -= v; S.stats.betsLost++; toast(`Bust. You lost ${fmt(v)}.`, 'bad'); }
  } else if (a === 'rumor') {
    const free = MAP.open === 'bar' && has('regular');
    if (!free && S.cash < 50) return;
    if (!free) S.cash -= 50;
    const hired = BUYERS.filter(q => S.buyers[q.id].hired);
    const best = hired.sort((x, y) => S.buyers[y.id].mult - S.buyers[x.id].mult)[0];
    const tips = [`"${best.name} is paying ${Math.round(S.buyers[best.id].mult * 100)}% right now. Go see them."`,
      `"Patrol cars never stop on the sidewalks, hon. Stick to them."`,
      `"Heard the Dark Alley boys pay extra, but the cops notice."`,
      `"They say there's a man in a hat out near the edge of town. Nobody ever sees his face."`,
      `"The ${CITIES[Math.min(4, cityIdx() + 1)].name} shops sell better stuff than ours."`];
    toast(pick([tips[0], tips[0], ...tips.slice(1)]), 'good');
  } else if (a === 'wash') {
    if (cdLeft('wash')) return;
    const n = Math.min(Math.floor(S.inv[b]), washSize());
    if (n < 1) return;
    const got = n * washPrice(b);
    S.inv[b] -= n; S.cash += loanCut(got); S.earned += got; S.stats.washed += n; S.cd.wash = S.time + 45;
    toast(`Washed ${n} stacks for ${fmt(got)}. Squeaky clean.`, 'good');
  } else if (a === 'cut') {
    const cost = niceRound(80 * (1 + cityIdx()));
    if (S.cash < cost || cdLeft('cut')) return;
    S.cash -= cost; cs().heat = Math.max(0, cs().heat - 15); S.cd.cut = S.time + 120;
    toast('Looking sharp. Nobody would suspect you. Heat −15.', 'good');
  } else if (a === 'pizza') {
    const cost = niceRound(150 * (1 + cityIdx()) ** 1.5);
    if (S.cash < cost || cdLeft('pizza')) return;
    S.cash -= cost; addBuff('pizza', 120); S.cd.pizza = S.time + 180;
    toast('Pizza party! Every machine works 20% faster for 2 minutes.', 'good');
  } else if (a === 'claw') {
    if (S.cash < 20 || cdLeft('claw')) return;
    S.cash -= 20; S.cd.claw = S.time + 3;
    const r = Math.random();
    if (r < 0.6) toast('The claw drops it. Of course it does.', '');
    else if (r < 0.85) { const v = niceRound(50 * 2 ** (maxTier() - 1)); S.cash += v; toast(`A plush bear with ${fmt(v)} stuffed inside!`, 'good'); }
    else if (r < 0.95) { S.inv.pstack += 3; toast('A prize capsule... with 3 premium stacks inside?!', 'good'); }
    else { addBuff('lucky', 180); toast('A lucky rabbit foot! Casino luck up for 3 minutes.', 'good'); }
  } else if (a === 'round') {
    const cost = niceRound(300 * (1 + cityIdx()) ** 1.5);
    if (S.cash < cost || cdLeft('round')) return;
    S.cash -= cost; addBuff('round', 120); S.cd.round = S.time + 240;
    toast('Drinks on you! Contacts pay 10% more for 2 minutes.', 'good');
  } else if (a === 'gym') {
    if (S.cash < 30) return;
    S.cash -= 30; addBuff('gym', 180);
    toast('Leg day done. You walk 25% faster for 3 minutes.', 'good');
  } else if (a === 'suite') {
    const cost = niceRound(5000 * (1 + cityIdx()));
    if (S.cash < cost || cdLeft('suite')) return;
    S.cash -= cost; cs().heat = Math.max(0, cs().heat - 60); S.cd.suite = S.time + 180;
    toast('You disappear into a suite for a few days. Heat −60.', 'good');
  } else if (a === 'study') {
    if (cdLeft('study')) return;
    S.cd.study = S.time + 30;
    toast(pick(['"Premium bills need UV strips. UV Stampers make them."', '"A vault keeps 300 stacks safe from any raid."', '"The Offset Press prints and colors in one go."',
      '"Money counters prefer premium bills when they have them."', '"Bigger properties mean more power and storage."', '"Fog, parades and a good haircut all keep the cops off you."']), 'good');
  } else if (a === 'burner') {
    if (S.cash < 2000 || cdLeft('burnerphone')) return;
    S.cash -= 2000; S.cd.burnerphone = S.time + 120;
    for (const ct of Object.values(S.cities)) ct.heat = Math.max(0, ct.heat - 10);
    toast('New phones, new numbers. Heat −10 everywhere.', 'good');
  } else if (a === 'art') {
    if (cdLeft('art')) return;
    const n = Math.min(Math.floor(S.inv[b]), 150);
    if (n < 1) return;
    const got = Math.round(n * unitPrice(b) * 0.85);
    S.inv[b] -= n; S.cash += loanCut(got); S.earned += got; S.stats.washed += n; S.cd.art = S.time + 300;
    toast(`Sold "Untitled No. ${randInt(4, 99)}" at auction. ${n} stacks washed: +${fmt(got)}`, 'good');
  } else if (a === 'testdrive') {
    if (!has('car') || cdLeft('testdrive')) return;
    addBuff('testdrive', 60); S.cd.testdrive = S.time + 300;
    toast('The salesman tosses you the keys. Your car is twice as fast for 60 seconds.', 'good');
  } else if (BULK[a]) bulkSell(a, b);
  else if (a === 'millbuy') {
    const cost = Math.round(250 * feeMul('paper_pallet'));
    if (S.cash < cost) return;
    S.cash -= cost; S.inv.paper = Math.min(cap('paper'), S.inv.paper + 500);
  } else if (a === 'dig') {
    if (cdLeft('dig')) return;
    S.cd.dig = S.time + 60; S.stats.digs++;
    const r = Math.random(), scale = 3 ** (maxTier() - 1);
    const v = niceRound((r < 0.1 ? 3000 : r < 0.5 ? 400 : 80) * scale * (0.6 + Math.random() * 0.8));
    S.cash += v;
    toast(r < 0.1 ? `Jackpot! A safe full of cash: ${fmt(v)}!` : `You found ${fmt(v)} in an old glovebox.`, 'good');
  } else if (a === 'ditch') {
    const cost = niceRound(bribeCost() * 0.6);
    if (S.cash < cost || cdLeft('ditch')) return;
    S.cash -= cost; cs().heat = Math.max(0, cs().heat - 25); S.cd.ditch = S.time + 45;
    toast('New car, new plates. Heat −25.', 'good');
  } else if (a === 'laylow') {
    const cost = layLowCost();
    if (S.cash < cost || cdLeft('laylow')) return;
    S.cash -= cost; S.cd.laylow = S.time + 120;
    for (const ct of Object.values(S.cities)) ct.heat = Math.max(0, ct.heat - 30);
    toast('You lie low for a few days. Heat −30 everywhere.', 'good');
  } else if (a === 'gala') {
    if (S.cash < 1000000 || cdLeft('gala')) return;
    S.cash -= 1000000; S.cd.gala = S.time + 300;
    for (const ct of Object.values(S.cities)) ct.heat = 0;
    toast('The senator loved your speech. All heat is gone.', 'good');
  } else if (a === 'roadmap') { openRoadMap(); return; }
  else if (a === 'travel' || a === 'move') {
    if (a === 'travel') switchCity(b); else buyCity(b);
    return;
  }
  renderLoc(); renderTop(); renderTracker();
}
document.addEventListener('pointerdown', e => {
  const t = e.target.closest('[data-act]');
  if (!t || t.disabled || e.button !== 0) return;
  doAct(t.dataset.act);
});

// ------------------------------------------------------------------ quests tab & tracker
function renderTracker() {
  const q = MAIN[S.quest];
  let h;
  if (!q) h = `<div class="qt">EMPIRE COMPLETE</div><div class="qd">You finished every quest. Legend.</div>`;
  else {
    const cur = Math.min(q.cur(), q.max);
    h = `<div class="qt">QUEST ${S.quest + 1}/${MAIN.length} · ${q.title}</div><div class="qd">${q.desc}</div>` +
      `<div class="qbar"><div style="width:${cur / q.max * 100}%"></div></div>` +
      `<div class="qd">${q.max > 1 ? (q.max >= 1000 ? fmtK(cur) + ' / ' + fmtK(q.max) : `${cur} / ${q.max}`) : ''} <span class="rw">Reward ${fmtK(q.reward)}</span></div>`;
  }
  if (S.jobs.active.length) h += `<div class="qd jobs">${S.jobs.active.length} side job${S.jobs.active.length > 1 ? 's' : ''} active</div>`;
  setHTML($('tracker'), h);
}
function renderQuests() {
  let h = `<div class="qcol"><h3 class="grp">Main quests</h3>`;
  MAIN.forEach((q, i) => {
    const st = i < S.quest ? 'done' : i === S.quest ? 'cur' : 'todo';
    const cur = Math.min(q.cur(), q.max);
    h += `<div class="quest ${st}"><div class="qn">${st === 'done' ? '✔ ' : ''}${i + 1}. ${i > S.quest + 2 ? '???' : q.title}</div>` +
      `<div class="ld">${i > S.quest + 2 ? 'Keep playing to reveal.' : q.desc}</div>` +
      (st === 'cur' ? `<div class="qbar"><div style="width:${cur / q.max * 100}%"></div></div>` : '') +
      `<div class="rw">${fmtK(q.reward)}</div></div>`;
  });
  h += `</div><div class="qcol"><h3 class="grp">Side jobs (${S.jobs.active.length}/2)</h3>`;
  if (!S.jobs.active.length) h += `<div class="ld">No active jobs. Visit the <b>Diner</b> or the <b>Dark Alley</b> on the City Map to pick some up.</div>`;
  for (const j of S.jobs.active) {
    h += `<div class="quest cur"><div class="qn">${j.title}</div><div class="ld">${CITY[j.city].name}${j.city !== S.city && j.type !== 'make' ? ' (another city!)' : ''} · ${jobProgress(j)} · ${Math.max(0, Math.ceil(j.expire - S.time))}s left</div>` +
      `<div class="row"><span class="rw">${fmt(j.reward)}</span><span style="flex:1"></span><button class="btn small" data-abandon="${j.id}">Abandon</button></div></div>`;
  }
  const owned = DEALS.filter(d => has(d.id));
  h += `<h3 class="grp">Your deals (${owned.length}/${DEALS.length})</h3>`;
  h += owned.length ? owned.map(d => `<div class="quest done"><div class="qn">${d.name}</div><div class="ld">${d.desc}</div></div>`).join('')
    : `<div class="ld">None yet. Walk around the City Map and visit shops.</div>`;
  if (S.loan) h += `<h3 class="grp">Bank loan</h3><div class="ld">You owe ${fmt(S.loan)}.</div>`;
  h += `</div><div class="qcol">${statsHtml()}</div>`;
  setHTML($('questView'), h);
}
$('questView').addEventListener('click', e => {
  if (e.target.closest('[data-credits]')) return showCredits();
  const t = e.target.closest('[data-abandon]');
  if (!t) return;
  S.jobs.active = S.jobs.active.filter(j => j.id !== +t.dataset.abandon);
  renderQuests(); renderTracker();
});
$('tracker').onclick = () => switchTab('quests');

// the bus station and the city button share one list
function citiesHtml() {
  let h = '';
  CITIES.forEach((c, i) => {
    const ct = S.cities[c.id], cur = c.id === S.city;
    const st = cityStatus(i);
    const n = S.machines.filter(m => m.city === c.id).length;
    h += `<div class="city ${cur ? 'cur' : ''} ${['locked', 'needfac'].includes(st) ? 'locked' : ''}"><div class="cb">` +
      `<div class="cn">${cityName(c)}</div><div class="cd">${c.blurb}</div>` +
      `<div class="cd">Sell prices ×${c.price} · Heat ×${c.heat}` + (ct.owned ? ` · ${n} machines · ${icon('heat', '')}${Math.floor(ct.heat)}%` : '') + `</div></div>` +
      (cur ? `<span class="here">YOU ARE HERE</span>`
        : ct.owned ? `<button class="btn" data-act="travel:${c.id}">Travel</button>`
        : st === 'next' ? `<button class="btn gold" data-act="move:${c.id}" ${S.cash < c.cost ? 'disabled' : ''}>Move in ${fmtK(c.cost)}</button>`
        : st === 'needfac' ? `<span class="cd">${icon('lock', '')} Factory in ${CITIES[i - 1].name}</span>`
        : `<span class="cd">${icon('lock', '')} ${CITIES[i - 1].name} first</span>`) + `</div>`;
  });
  return h;
}

// per-frame hook from game.js
function cityTick(dt) {
  S.time += dt;
  moreTick(dt);
  secretTick();
  creditsTick();
  jumpTick(dt);
  voidTick(dt);
  interiorTick();
  jobsTick(dt);
  checkQuests();
  if (!$('mapView').hidden) mapTick(dt);
}
function cityRender(dt) {
  if (!$('mapView').hidden) drawMap(dt);
}
function cityUi() {
  renderTracker();
  applyFemboyUi();
  renderHud(); renderGoto();
  if (!$('crewView').hidden) renderCrew();
  if (!$('questView').hidden) renderQuests();
  if (MAP && MAP.open && !$('mapView').hidden) renderLoc();
}
