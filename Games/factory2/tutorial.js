'use strict';
// Counterfeit Tycoon 2 — the guided tutorial. Loaded last so it can use every other file's globals.
// It starts by itself on a brand-new save, can be replayed from the "Tutorial" button under the
// Build panel, and can be skipped any time (Skip button or Esc). It never blocks the game: the dim
// layer ignores the mouse, only the small card takes clicks. Finishing or skipping stores
// S.tutorialDone in the save (and a localStorage flag), so existing saves never see it pop up.

const TUT_KEY = 'counterfeit-tycoon-2-tutorial';
const TUT_MODALS = '#modal, #offerModal, #importModal, #cityModal, #chatModal, #wardrobe, #battle, #credits';
const TUT_CHAIN = ['paper_crate', 'ink_barrel', 'inkjet', 'color_press', 'cutter', 'counter'];

const tutVisible = el => {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  const vw = document.documentElement.clientWidth || innerWidth, vh = document.documentElement.clientHeight || innerHeight;
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw && el.closest('[hidden]') === null;
};
// scroll the side panels (not the page) so a target is on screen
function tutReveal(el) {
  for (let p = el && el.parentElement; p && p !== document.body; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) {
      const r = el.getBoundingClientRect(), pr = p.getBoundingClientRect(), k = pr.height / p.clientHeight || 1;
      if (r.top < pr.top) p.scrollTop -= (pr.top - r.top) / k + 8;
      else if (r.bottom > pr.bottom) p.scrollTop += (r.bottom - pr.bottom) / k + 8;
      return;
    }
  }
}
const tutPal = id => document.querySelector(`#palette [data-tool="${id}"]`);
const tutHolding = () => (typeof tool !== 'undefined' ? tool : null);
const tutMoved = () => (S.stats ? (S.stats.walked || 0) + (S.stats.driven || 0) : 0);
const tutMissing = () => TUT_CHAIN.filter(id => count(id) < 1);

// Each step: title, text (string or function -> html), target() -> element or null,
// done(base) -> true when the player has done the thing (null = read and press Next),
// enter() runs when the step opens and may return a baseline passed to done().
const TUT_STEPS = [
  {
    title: 'WELCOME, BOSS',
    text: 'You run a counterfeit cash operation out of a rusty van. Print fake bills, band them into <b>cash stacks</b>, ' +
      'sell the stacks to shady buyers, and grow into warehouses, factories and new cities. Keep the cops off your back while you do it.',
    target: () => null,
    enter: () => { switchTab('hideout'); },
  },
  {
    title: 'YOUR HUD',
    text: '<b>Cash</b> pays for machines and supplies. <b>Heat</b> is how much the police are watching. ' +
      '<b>Power</b> shows used / capacity; machines stop if you go over. The icons to the right are your stock of paper, ink, sheets, bills and stacks.',
    target: () => $('top'),
  },
  {
    title: 'PLACE A MACHINE',
    text: () => tutHolding() === 'paper_crate'
      ? 'Good. Now <b>click an empty tile on the van floor</b> to place the Paper Crate. (Right-click or Esc cancels.)'
      : 'Machines are built from the <b>Build</b> palette. Click the <b>Paper Crate</b> to pick it up.',
    target: () => (tutHolding() === 'paper_crate' ? $('canvasWrap') : tutPal('paper_crate')),
    avoid: () => $('cv'),
    enter: () => { switchTab('hideout'); tutReveal(tutPal('paper_crate')); },
    done: () => count('paper_crate') >= 1,
  },
  {
    title: 'THE PRODUCTION CHAIN',
    text: () => {
      const miss = tutMissing();
      return 'Each machine feeds the next through your shared storage:<br>' +
        'Paper + Ink &rarr; <b>Inkjet</b> prints sheets &rarr; <b>Color Press</b> colors them &rarr; <b>Cutter</b> makes 5 bills &rarr; <b>Money Counter</b> bands 10 bills into a stack.<br>' +
        'Place one of each:<div class="tutlist">' + TUT_CHAIN.map(id =>
        `<span class="${count(id) ? 'ok' : ''}">${count(id) ? '&#10003;' : '&#9633;'} ${M[id].name}</span>`).join('') + '</div>' +
        (miss.length ? '' : 'All set!');
    },
    target: () => {
      const miss = tutMissing();
      if (!miss.length) return null;
      return tutHolding() && miss.includes(tutHolding()) ? $('canvasWrap') : tutPal(miss[0]);
    },
    avoid: () => $('cv'),
    enter: () => { switchTab('hideout'); },
    done: () => tutMissing().length === 0,
  },
  {
    title: 'WAIT FOR A STACK',
    text: 'The machines run on their own. Paper Crates and Ink Barrels cost a dollar or two per batch. ' +
      'Watch the stock bar: sheets turn into bills, bills into your first <b>cash stack</b>. Stacks are what buyers want.',
    target: () => $('inv'),
    enter: () => ({ made: (S.stats.made || 0) + (S.stats.pmade || 0) }),
    done: b => (S.stats.made || 0) + (S.stats.pmade || 0) > b.made,
  },
  {
    title: 'GO TO THE MARKET',
    text: 'Stacks only become money when you sell them. Open the <b>Market</b> tab.',
    target: () => $('tab_market'),
    done: () => !$('marketView').hidden,
  },
  {
    title: 'SELL TO A BUYER',
    text: 'Jaylen is your first contact. Press <b>Sell 1</b> (or Sell max) to sell him stacks.',
    target: () => document.querySelector('#buyers [data-sell="kid"][data-kind="stack"]') || $('buyers'),
    enter: () => { if ($('marketView').hidden) switchTab('market'); return { sold: S.stats.sold || 0 }; },
    done: b => (S.stats.sold || 0) > b.sold,
  },
  {
    title: 'MARKET: HOW PRICES WORK',
    text: 'A stack sells for the buyer\u2019s <b>base price</b> &times; their <b>mood</b> (70% to 135%, it drifts up and down on its own) &times; your <b>city bonus</b>.<br>' +
      '&bull; <b>Demand</b> is how many stacks a buyer takes right now. It refills slowly over time.<br>' +
      '&bull; Every stack you sell to the same buyer <b>lowers their price a little</b>. Spread sales across buyers and come back when the price recovers.<br>' +
      '&bull; Sell when a buyer\u2019s price is high, wait when it\u2019s low, unless your stash is full or the heat is rising.',
    target: () => $('buyers'),
    enter: () => { if ($('marketView').hidden) switchTab('market'); },
  },
  {
    title: 'MARKET: BETTER BUYERS',
    text: 'Each new <b>story</b> or <b>property</b> you unlock brings a new contact. Pay their one-time <b>hire</b> fee here to start selling to them.<br>' +
      '&bull; Bigger contacts pay <b>more per stack</b>, take <b>far more</b> at once, and add <b>much less heat</b> per sale than street buyers.<br>' +
      '&bull; <b>Premium stacks</b> (from bills run through a UV Stamper) sell for roughly <b>twice</b> as much as normal stacks.',
    target: () => $('buyers'),
  },
  {
    title: 'MARKET: SELL-OUT OFFERS',
    text: 'After a sale, a buyer sometimes offers to <b>take your whole stash</b> at 80% to 110% of their current price. The bigger your stash, the more likely.<br>' +
      'Take it when it\u2019s <b>100% or more</b>, or when your heat is high or the stash is full. Turn it down if the price is poor and you can wait.',
    target: () => $('buyers'),
  },
  {
    title: 'WATCH THE HEAT',
    text: 'Every sale and every running machine adds <b>heat</b>; it cools down slowly by itself. ' +
      'At <b>100%</b> the police <b>raid</b> you: they seize unprotected stacks, half your loose bills and a cut of your cash.<br>' +
      '&bull; <b>Safes</b> and <b>Vaults</b> keep stacks safe in a raid.<br>&bull; <b>CCTV desks</b> and <b>Informants</b> cool heat faster.<br>' +
      '&bull; The <b>Laundromat</b> in town washes stacks with <b>no heat</b> at a lower price, handy when you\u2019re close to a raid.',
    target: () => $('heatFill').closest('.stat'),
  },
  {
    title: 'UPGRADE: NEW STORIES',
    text: 'Your van can grow a <b>Roof Rack</b>, <b>Tow Trailer</b>, <b>Box Trailer</b> and <b>Semi Trailer</b>; buildings get extra <b>floors</b>. Each story you buy:<br>' +
      '&bull; adds a <b>whole new floor</b> the same size as the property, so you get more room for machines;<br>' +
      '&bull; unlocks the <b>next buyer contact</b> in the Market.<br>' +
      'Stories don\u2019t add power: add <b>generators</b> when the power bar is full. Switch floors with the arrows or keys <b>1-5</b>; machines on every floor keep running and share one storage.',
    target: () => $('left'),
    enter: () => { switchTab('hideout'); },
  },
  {
    title: 'UPGRADE: BIGGER PROPERTIES',
    text: 'Buying the next property (Apartment, Tiny Warehouse, Big Warehouse, Factory):<br>' +
      '&bull; gives a <b>bigger floor</b> plus more <b>power</b> and <b>storage</b>;<br>' +
      '&bull; unlocks the next <b>tier of machines</b> (laser printers, UV stampers, safes, then offset presses, bundlers and more);<br>' +
      '&bull; brings a new buyer contact.<br>' +
      'You keep your old places and everything in them keeps working. Later, the <b>Bus Station</b> in town takes you to new <b>cities</b> that pay up to 1.75&times; more but draw more heat.',
    target: () => $('left'),
  },
  {
    title: 'QUESTS',
    text: 'The <b>quest tracker</b> always shows your next goal and its cash reward. Click it (or the Quests tab) for the full log, side jobs and stats.',
    target: () => $('tracker'),
  },
  {
    title: 'YOUR CREW',
    text: 'Open the <b>Crew</b> tab. Crew members work for a wage: some sell for you, some watch for cops. Hire them once you have steady income.',
    target: () => $('tab_crew'),
    done: () => !$('crewView').hidden,
  },
  {
    title: 'THE CITY MAP',
    text: 'Open the <b>City Map</b> tab. The town is full of shops, deals and side jobs.',
    target: () => $('tab_map'),
    done: () => !$('mapView').hidden,
  },
  {
    title: 'WALK AROUND',
    text: 'Walk with <b>WASD</b> or the <b>arrow keys</b>, or click a place (or pick one in "Go to...") to walk there. ' +
      'Walk into a <b>door</b> to go inside. <b>Dodge the patrol cars!</b> Try it now.',
    target: () => $('mapWrap'),
    enter: () => { if ($('mapView').hidden) switchTab('map'); if (document.activeElement) document.activeElement.blur(); return { moved: tutMoved() }; },
    done: b => tutMoved() > b.moved,
  },
  {
    title: 'HOW TOWN WORKS',
    text: 'Walk into any building to open it. Most places have two parts:<br>' +
      '&bull; <b>Upgrades</b>: one-time buys that last forever and work in <b>every city</b>.<br>' +
      '&bull; <b>Services</b>: things you can use again and again, usually with a short cooldown. Prices go up in bigger cities.<br>' +
      'Bigger cities keep every place from smaller ones <b>and</b> add their own. Some upgrades only show up once you own a bigger city. The next pages list <b>everything</b>, city by city.',
    target: () => $('mapWrap'),
    enter: () => { if ($('mapView').hidden) switchTab('map'); },
  },
  {
    title: 'GARY, IN: SUPPLIES',
    text: 'Your first city. Sell prices &times;1, heat &times;1.<br>' +
      '&bull; <b>Office Supply Store</b>: buy 50 paper or ink by hand. Upgrades: Bulk Paper Contract $1.5K (paper fees &minus;50%), Ink Wholesale $2K (ink fees &minus;50%), Storage Locker $4K (+150 storage).<br>' +
      '&bull; <b>Gas Station</b>: $20 scratch tickets (1 in 100 wins $2,500). Energy Drink $300 (walk +35%), Beater Car $5K (press <b>C</b> by a road, 2&times; speed), Fuel Card $3K (generators +25%).<br>' +
      '&bull; <b>Pawn Shop</b>: Used Moped $1.2K (walk +60%), Pawn Connections $5K (machines &minus;15%).<br>' +
      '&bull; <b>Print Shop</b>: Printer Tune-up $4K (printers and presses +25% speed).',
    target: () => $('mapWrap'),
    enter: () => { if ($('mapView').hidden) switchTab('map'); },
  },
  {
    title: 'GARY: SHADY PLACES',
    text: '&bull; <b>Dark Alley</b>: a job board, plus a trunk sale of 200 paper + 200 ink (a little heat). Corner Lookouts $2.5K (heat cools faster), Fake IDs $8K (raid fines 15% &rarr; 5%).<br>' +
      '&bull; <b>Bank</b>: loans (pay back 120%; 25% of income goes to it until paid). Safe Deposit Box $12K (+40 raid-proof stacks).<br>' +
      '&bull; <b>Police Station</b>: bribe the desk sergeant to cut this city\u2019s heat by 50.<br>' +
      '&bull; <b>Laundromat</b>: wash stacks, 55% of street price, no heat. Bigger Machines $5K (3&times; per load).<br>' +
      '&bull; <b>Casino</b>: blackjack, win 45% of the time and double your bet. <b>Bus Station</b>: travel and buy new cities.',
    target: () => $('mapWrap'),
    enter: () => { if ($('mapView').hidden) switchTab('map'); },
  },
  {
    title: 'GARY: AROUND TOWN',
    text: '&bull; <b>Diner</b>: job board side jobs, hire crew, buy a $50 rumor.<br>' +
      '&bull; <b>Barber Shop</b>: the <b>Wardrobe</b> (change your look), a cut for heat &minus;15. Clean Cut $3K (cops spot you 25% less).<br>' +
      '&bull; <b>Pizzeria</b>: party pizza, every machine +20% speed for 2 min. Pizza Contract $6K (crew wages &minus;25%).<br>' +
      '&bull; <b>Arcade</b>: $20 claw machine (cash, premium stacks or a lucky charm). Token Laundering $8K (washing +10%).<br>' +
      '&bull; <b>Bar</b>: buy a round, contacts pay +10% for 2 min; ask the bartender for tips. Bar Regular $5K (contacts restock 20% faster, free tips).<br>' +
      '&bull; <b>Gym</b>: $30 workout, walk +25% for 3 min. Gym Membership $4K (walk +15% always).',
    target: () => $('mapWrap'),
    enter: () => { if ($('mapView').hidden) switchTab('map'); },
  },
  {
    title: 'SCRANTON, PA',
    text: 'Move in for <b>$3M</b> at the Bus Station once you own a <b>Factory</b> in Gary. Prices &times;1.15, heat &times;1.1. New places:<br>' +
      '&bull; <b>Paper Mill</b>: buy 500 paper at once. Mill Contract $30K (paper crates and pallets 2&times; speed).<br>' +
      '&bull; <b>Hardware Store</b>: Heavy Wiring $20K (+30% base power everywhere), Steel Doors $15K (+30 raid-proof).<br>' +
      '&bull; <b>Tattoo Parlor</b>: a street-crew job board with big pay. Street Crew $35K (heat cools faster).<br>' +
      '&bull; <b>Hotel</b>: book a suite, heat &minus;60. Penthouse Stash $60K (+150 raid-proof).<br>' +
      '&bull; <b>Library</b>: read up for free. Chemistry Books $25K (UV Stampers +30%).<br>' +
      'New upgrades in old places: Diesel Contract $40K (gas), Stolen UV Ink $20K (alley), Friend on the Force $25K (police), Sharpened Blades $10K (print), VIP Card $50K (casino, win 50%), Industrial Soap $15K (laundromat pays 75%).',
    target: () => $('mapWrap'),
    enter: () => { if ($('mapView').hidden) switchTab('map'); },
  },
  {
    title: 'FLINT, MI',
    text: '<b>$8M</b>, needs a Factory in Scranton. Prices &times;1.3, heat &times;1.2. New places:<br>' +
      '&bull; <b>Junkyard</b>: dig for free loot every so often. Rebuilt Engines $90K (generators +30%).<br>' +
      '&bull; <b>Chop Shop</b>: swap cars, heat &minus;25. Getaway Car $60K (car +40%, walk +50%), Fake Plates $120K (getting spotted adds no heat).<br>' +
      '&bull; <b>Motel</b>: lay low, heat &minus;30 in <b>every</b> city. Safehouse Room $200K (+120 raid-proof).<br>' +
      '&bull; <b>Tech Store</b>: $2K burners, heat &minus;10 everywhere. Encrypted Phones $120K (your dealer sells 50% faster).<br>' +
      'New in old places: Paper Mill Direct $60K (all fees &minus;50%), Burner Phones $80K (prices +10%), Private Vault Room $300K (+200 raid-proof), Wholesale Fence $150K (machines &minus;15% more).',
    target: () => $('mapWrap'),
    enter: () => { if ($('mapView').hidden) switchTab('map'); },
  },
  {
    title: 'TOLEDO, OH',
    text: '<b>$20M</b>, needs a Factory in Flint. Prices &times;1.5, heat &times;1.35. New places:<br>' +
      '&bull; <b>Docks</b>: ship stacks overseas at 90%, barely any heat. Container Lease $500K (3&times; per boat).<br>' +
      '&bull; <b>Law Firm</b>: Legal Retainer $750K (raids skip loose bills and sheets), Appeals Team $1.2M (raids take 25% fewer stacks).<br>' +
      '&bull; <b>Nightclub</b>: wash stacks at 80%, no heat. Silent Partner $400K (2&times; per night).<br>' +
      '&bull; <b>Art Gallery</b>: wash up to 150 stacks at 85%, no heat. Collector\u2019s Eye $700K (prices +5%).<br>' +
      'New in old places: Tailored Suits $250K (prices +10%), Tanker Hookup $600K (generators +50%), Chief on the Payroll $900K (heat cools much faster), Pro Maintenance $400K (every machine +20%).',
    target: () => $('mapWrap'),
    enter: () => { if ($('mapView').hidden) switchTab('map'); },
  },
  {
    title: 'TULSA, OK',
    text: '<b>$50M</b>, needs a Factory in Toledo. Prices &times;1.75, heat &times;1.5. The big leagues:<br>' +
      '&bull; <b>Refinery</b>: Oil Contract $3M (generators +100%), Pipeline Tap $5M (+100% base power).<br>' +
      '&bull; <b>Private Airstrip</b>: fly stacks to the cartel at <b>115%</b> (draws heat). Private Jet $4M (2&times; per flight).<br>' +
      '&bull; <b>Country Club</b>: $1M charity gala sets heat to 0 in every city. Golf with the Mayor $6M (prices +15%), Senator\u2019s Favor $10M (heat cools very fast).<br>' +
      '&bull; <b>Car Dealership</b>: free test drive (2&times; car speed for 60s). Sports Car $1.5M (+60%), Armored SUV $3M (no heat from traffic).<br>' +
      'New in old places: Ghost Network $1.5M (raids take 30% not 60%), Offshore Account $2M (no more cash fines).',
    target: () => $('mapWrap'),
    enter: () => { if ($('mapView').hidden) switchTab('map'); },
  },
  {
    title: 'MORE TO FIND',
    text: '&bull; Every city has its own properties, machines, power and <b>heat</b>; cash, stash and contacts are shared. Travel between cities you own at the Bus Station.<br>' +
      '&bull; Each city also has a <b>landmark</b> (Steel Mill, Coal Breaker, Water Tower, Lighthouse, Oil Derrick) and a few <b>secrets</b> nobody will tell you about. Keep exploring!<br>' +
      '&bull; Own every property in all five cities with $10M in the bank to see the <b>ending</b>.',
    target: () => $('mapWrap'),
    enter: () => { if ($('mapView').hidden) switchTab('map'); },
  },
  {
    title: 'SAVING',
    text: 'The game saves itself in this browser. Use <b>Export save</b> to download a backup (also copied to your clipboard) and ' +
      '<b>Import save</b> to load it on another device. Replay this tutorial any time with the <b>Tutorial</b> button.',
    target: () => $('sysBtns'),
    enter: () => { switchTab('hideout'); },
  },
  {
    title: "YOU'RE READY",
    text: 'Keep your machines fed, sell your stacks before the stash fills up, watch the heat, and follow the quest tracker. Go build an empire.',
    target: () => null,
  },
];

const TUT = { on: false, i: 0, base: null, pre: false, doneAt: 0, timer: 0, els: null, lastTarget: null };

function tutEls() {
  if (TUT.els) return TUT.els;
  const dim = document.createElement('div'); dim.id = 'tutDim'; dim.hidden = true;
  const spot = document.createElement('div'); spot.id = 'tutSpot'; spot.hidden = true;
  const arrow = document.createElement('div'); arrow.id = 'tutArrow'; arrow.hidden = true; arrow.setAttribute('aria-hidden', 'true');
  const card = document.createElement('div'); card.id = 'tutCard'; card.hidden = true;
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'false'); card.setAttribute('aria-labelledby', 'tutTitle');
  card.innerHTML = '<div class="tuthead"><span id="tutCount"></span><button id="tutSkip" class="btn small" title="Skip tutorial (Esc)">Skip &#10005;</button></div>' +
    '<h3 id="tutTitle"></h3><div id="tutText" aria-live="polite"></div>' +
    '<div class="tutacts"><button id="tutBack" class="btn small">&lsaquo; Back</button><span id="tutWait"></span><button id="tutNext" class="btn small gold">Next &rsaquo;</button></div>';
  document.body.append(dim, spot, arrow, card);
  card.querySelector('#tutSkip').addEventListener('click', () => tutEnd(false));
  card.querySelector('#tutBack').addEventListener('click', () => tutGo(TUT.i - 1));
  card.querySelector('#tutNext').addEventListener('click', () => tutNext());
  TUT.els = { dim, spot, arrow, card, count: card.querySelector('#tutCount'), title: card.querySelector('#tutTitle'),
    text: card.querySelector('#tutText'), next: card.querySelector('#tutNext'), back: card.querySelector('#tutBack'), wait: card.querySelector('#tutWait') };
  return TUT.els;
}

function tutStart() {
  if (!S) return;
  const e = tutEls();
  TUT.on = true;
  e.card.hidden = false;
  tutGo(0);
  clearInterval(TUT.timer);
  TUT.timer = setInterval(tutTick, 120);
}
function tutGo(i) {
  if (!TUT.on) return;
  if (i >= TUT_STEPS.length) return tutEnd(true);
  TUT.i = Math.max(0, i);
  const st = TUT_STEPS[TUT.i], e = tutEls();
  TUT.base = st.enter ? st.enter() : null;
  // on a replay the player may already have done this; let them read it and press Next
  TUT.pre = !!(st.done && st.done(TUT.base));
  TUT.doneAt = 0;
  e.count.textContent = `TUTORIAL ${TUT.i + 1}/${TUT_STEPS.length}`;
  e.title.textContent = st.title;
  e.back.disabled = TUT.i === 0;
  const last = TUT.i === TUT_STEPS.length - 1;
  e.next.innerHTML = last ? 'Let&#39;s go!' : 'Next &rsaquo;';
  TUT.lastText = null;
  if (st.target) tutReveal(st.target());
  tutTick();
  // reading steps take keyboard focus; action steps leave it with the game (map keys, digit keys)
  if (!st.done || TUT.pre) e.next.focus({ preventScroll: true });
  else if (e.card.contains(document.activeElement)) document.activeElement.blur();
}
function tutNext() { tutGo(TUT.i + 1); }
function tutEnd(finished) {
  TUT.on = false;
  clearInterval(TUT.timer);
  const e = tutEls();
  for (const k of ['dim', 'spot', 'arrow', 'card']) e[k].hidden = true;
  if (S) { S.tutorialDone = true; save(); }
  try { localStorage.setItem(TUT_KEY, 'done'); } catch (err) { }
  if (finished) toast('Tutorial complete. Good luck, boss!', 'good');
  else toast('Tutorial skipped. Replay it any time with the Tutorial button.');
  const b = $('tutBtn'); if (b && document.activeElement && TUT.els.card.contains(document.activeElement)) b.focus({ preventScroll: true });
}

function tutTick() {
  if (!TUT.on || !S) return;
  const st = TUT_STEPS[TUT.i], e = tutEls();
  // step completed by the player: a short beat so they see the check, then move on
  if (st.done && !TUT.pre) {
    if (!TUT.doneAt && st.done(TUT.base)) TUT.doneAt = performance.now();
    if (TUT.doneAt && performance.now() - TUT.doneAt > 700) return tutNext();
  }
  const html = typeof st.text === 'function' ? st.text() : st.text;
  if (html !== TUT.lastText) { TUT.lastText = html; e.text.innerHTML = html; }
  const waiting = st.done && !TUT.pre;
  e.wait.textContent = TUT.doneAt ? '✓ Nice!' : waiting ? 'Do it to continue' : TUT.pre ? '✓ Already done' : '';
  e.wait.className = TUT.doneAt || TUT.pre ? 'ok' : '';
  if (waiting && !TUT.doneAt) { e.next.textContent = 'Skip step ›'; e.next.classList.remove('gold'); }
  else { e.next.classList.add('gold'); if (e.next.textContent === 'Skip step ›') e.next.innerHTML = TUT.i === TUT_STEPS.length - 1 ? 'Let&#39;s go!' : 'Next &rsaquo;'; }
  tutLayout();
}

function tutLayout() {
  const e = tutEls(), st = TUT_STEPS[TUT.i];
  // game dialogs (raids, offers, chats...) live inside the scaled #app; step out of their way
  const blocked = !!document.querySelector(TUT_MODALS.split(', ').map(s => s + ':not([hidden])').join(', '));
  const vw = document.documentElement.clientWidth || innerWidth, vh = document.documentElement.clientHeight || innerHeight;
  let t = st.target ? st.target() : null;
  if (t && t !== TUT.lastTarget && !tutVisible(t)) tutReveal(t);  // e.g. the next palette tile further down
  TUT.lastTarget = t;
  if (!tutVisible(t)) t = null;
  const reading = !st.done || TUT.pre;
  e.card.hidden = blocked;
  e.dim.hidden = blocked || !!t || !reading;  // full dim only when there is nothing to point at
  e.spot.hidden = blocked || !t;
  e.arrow.hidden = blocked || !t;
  if (blocked) return;
  const pad = 6;
  let r = null;
  if (t) {
    const b = t.getBoundingClientRect();
    r = { left: Math.max(2, b.left - pad), top: Math.max(2, b.top - pad), right: Math.min(vw - 2, b.right + pad), bottom: Math.min(vh - 2, b.bottom + pad) };
    Object.assign(e.spot.style, { left: r.left + 'px', top: r.top + 'px', width: (r.right - r.left) + 'px', height: (r.bottom - r.top) + 'px' });
    e.spot.classList.toggle('soft', !reading);
  }
  // the card shrinks with the game (which is laid out at 1280x720 and scaled to the window)
  const k = Math.max(0.72, Math.min(1, typeof uiScale === 'number' ? uiScale : 1));
  const cw = Math.min(380, (vw - 16) / k);
  e.card.style.transform = `scale(${k})`;
  e.card.style.width = cw + 'px';
  e.card.style.maxHeight = (vh - 16) / k + 'px';
  const w = cw * k, h = e.card.offsetHeight * k;
  let x = (vw - w) / 2, y = (vh - h) / 2;
  if (r) {
    // try spots around the target and the screen corners; keep off the target and whatever the
    // player has to click next (e.g. the floor while placing machines)
    const av = st.avoid ? st.avoid() : null, ar = tutVisible(av) ? av.getBoundingClientRect() : null;
    const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, gap = 30;
    const clampX = v => Math.min(vw - w - 8, Math.max(8, v)), clampY = v => Math.min(vh - h - 8, Math.max(8, v));
    const spots = [
      [clampX(cx - w / 2), r.bottom + gap], [clampX(cx - w / 2), r.top - gap - h],
      [r.right + 14, clampY(cy - h / 2)], [r.left - 14 - w, clampY(cy - h / 2)],
      [8, 8], [vw - w - 8, 8], [8, vh - h - 8], [vw - w - 8, vh - h - 8],
    ];
    const over = (sx, sy, q) => q ? Math.max(0, Math.min(sx + w, q.right) - Math.max(sx, q.left)) * Math.max(0, Math.min(sy + h, q.bottom) - Math.max(sy, q.top)) : 0;
    let best = Infinity;
    spots.forEach(([sx, sy], i) => {
      if (sx < 8 || sy < 8 || sx + w > vw - 8 || sy + h > vh - 8) return;
      const score = over(sx, sy, r) * 4 + over(sx, sy, ar) + i;
      if (score < best) { best = score; x = sx; y = sy; }
    });
  }
  e.card.style.left = Math.round(Math.max(8, x)) + 'px';
  e.card.style.top = Math.round(Math.max(8, y)) + 'px';
  if (r) {
    // bouncing arrow on the side of the target that faces open space
    const cx = (r.left + r.right) / 2, up = r.top < 40;
    e.arrow.textContent = up ? '▲' : '▼';
    e.arrow.style.left = Math.round(Math.min(vw - 20, Math.max(4, cx - 12))) + 'px';
    e.arrow.style.top = Math.round(up ? r.bottom + 2 : r.top - 30) + 'px';
    // when the target fills the screen the arrow would just float in the middle: hide it
    if (r.bottom - r.top > vh * 0.6) e.arrow.hidden = true;
  }
}

// Esc skips the tutorial, unless the game has a use for it right now (holding a machine, an open dialog, a place panel)
window.addEventListener('keydown', e => {
  if (!TUT.on || e.key !== 'Escape') return;
  if (tutHolding() || document.querySelector(TUT_MODALS.split(', ').map(s => s + ':not([hidden])').join(', '))) return;
  if (typeof MAP !== 'undefined' && MAP && MAP.open && !$('mapView').hidden) return;
  if (e.target && e.target.closest && e.target.closest('textarea, input, select')) return;
  tutEnd(false);
}, true);
window.addEventListener('resize', () => { if (TUT.on) tutLayout(); });

// the replay button sits with the save buttons
(function tutButton() {
  const b = document.createElement('button');
  b.id = 'tutBtn'; b.className = 'btn small'; b.textContent = 'Tutorial'; b.title = 'Play the tutorial again';
  $('sysBtns').appendChild(b);
  b.addEventListener('click', () => { if (TUT.on) tutGo(0); else tutStart(); });
})();

// auto-start for a brand-new player once the splash has handed over to the game
function tutIsNew() {
  if (!S || S.tutorialDone) return false;
  try { if (localStorage.getItem(TUT_KEY) === 'done') return false; } catch (err) { }
  return S.machines.length === 0 && !S.earned && !(S.quest > 0);
}
const tutGameStart = start;
start = function () {
  tutGameStart();
  setTimeout(() => { if (!TUT.on && tutIsNew()) tutStart(); }, 1400);  // let the splash fade out first
};
