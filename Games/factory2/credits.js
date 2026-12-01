'use strict';
// Counterfeit Tycoon 2 — the end: own every city and every property in them, with $10M in cash, and
// you get a victory speech (different for every fit) followed by a credit roll with the whole cast.

const allDone = () => !!S && CITIES.every(c => S.cities[c.id].owned && PROPS.every(p => S.cities[c.id].props[p.id].owned)) && S.cash >= 1e7;

// ------------------------------------------------------------------ victory speeches, one per fit
// Long, and personal: they pull in your real numbers from this playthrough.
function speechStats() {
  const crew = Object.keys(CREW).filter(k => S.crew[k]).map(k => CREW[k].name.toLowerCase());
  const t = Math.floor(S.time), hh = Math.floor(t / 3600), mm = Math.floor(t / 60) % 60;
  return {
    earned: fmt(S.earned), cash: fmt(S.cash), stacks: (S.stats.made + S.stats.pmade).toLocaleString('en-US'), sold: S.stats.sold.toLocaleString('en-US'),
    raids: S.raids, raidWord: S.raids === 1 ? 'raid' : 'raids', jobs: S.stats.jobs, birds: S.stats.birds, jumps: S.stats.jumps || 0,
    deals: Object.keys(S.upg).length, washed: S.stats.washed, crew: crew.length ? crew.join(', ') : 'nobody, I did it all myself',
    time: hh ? `${hh} hour${hh > 1 ? 's' : ''} and ${mm} minutes` : `${mm} minutes`, fits: Object.keys(S.fitsOwned || {}).length,
  };
}
const SPEECHES = {
  classic: s => ['*taps the mic* Is this thing on?', 'Okay. Wow. There are a lot of you.',
    'Let me take you back to where this started.', 'Gary, Indiana. A rusty van. One paper crate, one ink barrel, and an inkjet printer that jammed every third sheet.',
    'I slept in that van. I printed in that van. One night I ran out of power and had to push the van to a gas station.',
    'My first customer was a kid on a street corner named Jaylen. He paid me twenty-eight dollars for a stack and told me my bills smelled weird.',
    'He was right. They did. The ink was bad.', 'But I kept going. Better ink. Better paper. A color press. A cutter. A money counter.',
    'Then an apartment. Then a warehouse. Then a bigger warehouse.', 'Then a factory, and then I looked at the road map and thought: why stop at Gary?',
    'Scranton. Flint. Toledo. Tulsa.', `Five cities. Every property. Every floor. ${s.stacks} stacks of cash printed by hand. Well, by machine. By my machines.`,
    `${s.earned} earned. ${s.sold} stacks sold. ${s.raids} police ${s.raidWord}, and I walked away from every one of them.`,
    `I did ${s.jobs} side jobs for strangers at a diner. I washed ${s.washed} stacks through a laundromat.`,
    'I want to thank my crew: ' + s.crew + '.', 'I want to thank the guy in the hat in the corner of every map. You know who you are. Actually, nobody knows who you are.',
    `I want to thank the ${s.birds} pigeons I scattered. You were in the way, but you were beautiful.`,
    'And the traffic lights. I did not obey you. But I respected you.', 'People ask me, what\'s the secret?',
    'The secret is low profile. Green hoodie. Never too flashy. Always near the edge of things.',
    'Somewhere in Gary there\'s a cop still looking for a guy in a green hoodie.', 'He\'ll never find me. I have like six of these hoodies now.',
    `It took ${s.time}. Every minute was worth it.`, 'Thank you. Stay low profile. Goodnight, Gary.'],
  red: s => ['*walks out, the red hoodie practically glowing under the spotlight*', 'Yeah. I know. It\'s loud.',
    'When I started this business everybody said: you can\'t wear red. You\'ll stand out. The cops will see you from three blocks away.',
    'And they were right! They saw me from three blocks away!', `I got raided ${s.raids} times. ${s.raids} times!`,
    'Every patrol car in Gary knew this hoodie by name. They had a nickname for me. It was "Red." Not very creative.',
    'But here\'s the thing about red.', 'Red is the color of a stop light, and I ran every single one of them.',
    'Red is the color of the carpet at the casino, where I lost more money than I\'d like to admit.', 'Red is the color of the ink on the balance sheet...',
    '...which I didn\'t have, because I had no balance sheet, because I ran a counterfeit money empire.',
    `But look at it now. Five cities. ${s.earned} earned. ${s.stacks} stacks printed.`, `${s.deals} deals from ${s.deals} different shady people across five states.`,
    'And I never once changed my hoodie. Okay, I washed it. But I never changed it.', `My crew: ${s.crew}. They begged me to wear something darker.`,
    'I said no. Loud and proud.', 'To everybody out there wearing something a little too bright:', 'Don\'t let anybody tell you to blend in.',
    'Blending in is for people who haven\'t made it yet.', 'Thank you! Stay loud!'],
  tracksuit: s => ['*zips the tracksuit all the way up to the chin*', 'Three stripes.', 'Five cities.', `${s.earned}.`,
    'People ask how an athlete ends up running a printing empire.', 'I was never an athlete. I just liked the tracksuit.',
    'But the tracksuit taught me one thing: always be ready to run.', 'When the cops came, I was ready to run. When the heat hit ninety percent, I was ready to run.',
    'When the Collector said "you were never here," I was ready to run. I didn\'t, because he\'s kind of cool. But I was ready.',
    `I walked ${S.stats.walked.toLocaleString('en-US')} tiles across these cities. Every one of them in this tracksuit.`,
    `I jumped ${s.jumps} times. For no reason. Just to stay loose.`, 'I went to the gym in every city. The gym guy knows me by name now.',
    'Leg day, every day. That\'s how you get from Gary to Tulsa. On foot. Mostly. I also had a car.',
    `${s.stacks} stacks printed. ${s.sold} sold. ${s.raids} ${s.raidWord} survived.`, 'It\'s a marathon, not a sprint.', 'Unless the cops are coming. Then it\'s a sprint.',
    `Shout out to my crew: ${s.crew}. Stretch before every shift, people.`, 'Thank you, thank you. Peace. I\'m going for a run.'],
  hawaii: s => ['Aloha, everybody! Aloha!', '*waves with both hands, nearly knocks off the straw hat*',
    'I came to these cities as a tourist. Straw hat, flowered shirt, camera around the neck, sunscreen on the nose.',
    'I asked for directions everywhere. I took pictures of everything. The water tower in Flint. The lighthouse in Toledo. The oil derricks in Tulsa.',
    'Beautiful. Beautiful places. Five stars.', 'And while I was taking pictures...', '...I also bought every single building in all five of them.',
    'Every mill. Every warehouse. Every factory. The whole skyline you\'re looking at behind me? Mine.',
    'The trick is: nobody suspects the tourist.', 'A cop pulls you over, you ask him to take your picture in front of the police station.',
    'He takes the picture. He tells you where the good pizza is. He drives off.', 'Meanwhile, the trunk is full of premium stacks.',
    `${s.earned} earned. ${s.stacks} stacks printed. Souvenirs, mostly.`, `${s.raids} ${s.raidWord}. Every time, I said "sorry, officer, I\'m just visiting."`,
    'Every time, it mostly worked.', `I scattered ${s.birds} pigeons, and I have a photo of every one.`,
    'I tried the casino in every city. I tried the pizza. I tried the arcade claw machine. I lost. The claw is rigged. Everybody knows the claw is rigged.',
    `I want to thank my crew, ${s.crew}, who handled the business while I was busy sightseeing.`, 'I want to thank the bus station, which got me everywhere.',
    'And the Collector, who told me the best tourist spots. They were all alleys. Every single one.',
    'So remember: when you visit a new city, take only pictures.', 'Leave only footprints.', 'And buy all the real estate.', 'Mahalo! Enjoy your stay!'],
  leather: s => ['*slides the shades down, looks at the crowd, slides them back up*', '...', 'Five cities.', 'Every building.', 'Ten million.',
    '...', '*long pause*', 'Some of you are waiting for more.', 'Cool guys don\'t give speeches.', 'But fine.',
    'I started with nothing. A van. A jacket. This jacket.', 'I got the jacket before I got the money. Priorities.',
    `Since then: ${s.earned} earned. ${s.stacks} stacks printed. ${s.raids} ${s.raidWord}.`, 'Didn\'t take the shades off once. Not even at night. Especially not at night.',
    'Walked into walls, sure. Walked into a pigeon once. Walked into a patrol car twice. Worth it.',
    'The Collector asked me once why I wear sunglasses in a dark alley.', 'I said: because the future\'s bright.', 'He didn\'t laugh. He never laughs.',
    `My crew: ${s.crew}. Good people. They also wear sunglasses now. I didn\'t ask them to. They just started.`, 'That\'s leadership.',
    'Anyway.', 'That\'s the speech.', '*turns to walk off, stops*', 'One more thing.', 'The leather jacket was fake.', 'Like the money.', '...Goodnight.'],
  suit: s => ['*adjusts the red tie, straightens the cufflinks, clears throat*', 'Ladies and gentlemen. Members of the board. Shareholders. Crew.',
    'Distinguished guests, and, I\'m told, several members of local law enforcement who are "just here for the buffet."', 'Welcome.',
    'Tonight we celebrate the completion of our five-city expansion plan.', 'What began as a humble mobile printing operation in Gary, Indiana...',
    '...is now the largest paper-based enterprise in the American Midwest.', `This fiscal period we produced ${s.stacks} units of premium paper product.`,
    `We moved ${s.sold} units through our distribution network of twenty-five valued partners.`, `Gross revenue: ${s.earned}.`,
    `Cash on hand: ${s.cash}. Audited by nobody.`, `We laundered ${s.washed} units through our hospitality and textile-care subsidiaries, and one art gallery.`,
    `We experienced ${s.raids} unscheduled regulatory inspections. We have since improved our compliance posture. We bought more safes.`,
    `We completed ${s.jobs} consulting engagements, sourced through a diner.`, `Our human resources department currently consists of: ${s.crew}.`,
    'I would like to thank our legal counsel at the Law Firm in Toledo, whose appeals team has been, frankly, heroic.',
    'I would like to thank our banking partners, offshore and on.', 'And I would like to thank a certain gentleman in a fedora, who wishes to remain uncredited, and is.',
    'We are, and always have been, a legitimate business.', 'Our accountant will confirm this.', '*the accountant nods, sweating*',
    'Looking ahead, our strategy is simple: more cities, more factories, more paper.', 'Thank you. There will be no questions.',
    '*a hand goes up in the back*', 'No questions.'],
  gold: s => ['*the chain catches the spotlight and nearly blinds the entire front row*', 'Sorry. Sorry. Hold on. *adjusts the chain*', 'There we go.',
    'You see this chain?', 'Printed it myself.', 'Just kidding. It\'s real gold. Everything ELSE was printed.',
    'I bought this chain with my very first premium stack. People said, save your money.', 'I said, what money? I MAKE money. Literally. With machines.',
    `Since then? ${s.earned}. ${s.stacks} stacks. Five cities. Every factory.`, 'I had a Dealer running sales for me while I sat in a car dealership.',
    'The Car Dealership in Tulsa. I bought the Sports Car. Then the Armored SUV. Then I went back and just looked at the showroom for a while.',
    `I survived ${s.raids} ${s.raidWord}. Every time the cops came, you know what they took?`, 'Stacks. Sheets. Bills.', 'Never the chain.',
    'Nobody takes the chain.', `I did ${s.jobs} jobs, bought ${s.deals} deals, and at the casino I said "let it ride" more times than I can count.`,
    'The house won most of those. But I\'m still wearing the chain.', `Big shout out to my crew: ${s.crew}. Each of them getting a chain. Smaller than mine.`,
    'To the Collector: you sold me a Ledger with everybody\'s name in it. My name is in there twice. In gold ink.', 'Five cities, ten million, zero regrets.',
    'Stay shiny. Stay golden. And never, ever take off the chain.'],
  princess: s => ['*the crown sparkles under the spotlight*', '*trumpets play. Nobody knows where the trumpets came from*',
    'Hear ye, hear ye! Her Royal Highness has an announcement!', 'Loyal subjects! Commoners! Police officers in the back pretending not to be here!',
    'By royal decree, the cities of Gary, Scranton, Flint, Toledo and Tulsa are now part of the Kingdom.',
    'Every paper mill: royal property. Every warehouse: royal property. Every factory: royal property.', 'The Diner is royal property. The pigeons are royal pigeons.',
    `The royal treasury holds ${s.cash}. Most of it is even real.`, `Over the course of my reign, the royal mint has produced ${s.stacks} stacks of the finest currency in the land.`,
    `The royal economy has earned ${s.earned}, which I have been told is "a lot."`,
    `The crown survived ${s.raids} rebellions by the local constabulary. Each time, they were forgiven. Each time, they did it again.`,
    'Let it be known that the Princess did not always wear a crown.', 'Once, she wore a green hoodie and lived in a van.',
    'But then she walked back and forward, back and forward, left and right, left and right...', '...and destiny called.',
    'My royal court: ' + s.crew + '. Each of you shall be knighted. Probably. I have to find a sword first.',
    'To the mysterious Collector, the royal advisor of the shadows: your service has been noted. You still owe me a bow.',
    'To the Barber, royal stylist: the crown fits perfectly.', `To the ${s.birds} pigeons who fled before me: you were right to flee. I am very powerful.`,
    'Going forward, there will be new royal laws.', 'Law one: every Tuesday is a royal holiday.', 'Law two: all traffic lights shall be pink.',
    'Law three: the claw machine at the Arcade must actually let go of the prize sometimes.', 'Law four: nobody is to ask where the money comes from.',
    'My loyal subjects, you may now bow.', '...The cops too.', '...Especially the cops.', 'Long live the Princess! 👑'],
  maid: s => ['*curtsies, a little too deep, wobbles, nearly falls off the stage*', 'Eep! S-sorry! UwU!', 'H-hello everyone!',
    'I just wanted to say... thank you for having me...', '...as the owner of every single building in five cities. Hehe. 💕',
    'I didn\'t always dress like this, you know?', 'I used to wear a boring green hoodie! Can you believe that?',
    'Then one day I walked into a police station, said a very cute word...', '...and the officers kindly let me change. They still say hi when I walk by!',
    'I started out just tidying up a tiny rusty van. So many paper scraps everywhere!', 'Then I tidied up an apartment. Then a warehouse. Then a factory.',
    'Then the whole state\'s economy. Oopsie!', `Altogether I made ${s.stacks} stacks of money, all folded super neatly, with little bows on them. 💕`,
    `And I earned ${s.earned}! That\'s so many zeroes! I counted them twice to be sure!`,
    `The police came to visit ${s.raids} ${s.raids === 1 ? 'time' : 'times'}, and every time I served them tea. They took the stacks anyway. Rude!`,
    `I jumped ${s.jumps} times and did a full spin every single time!`, 'The Collector says he\'s "going to pretend he understood me." He always understands me. He\'s just shy.',
    `My wonderful crew: ${s.crew}! I made them all matching aprons. They don't wear them. Yet.`,
    'I want to thank the Barber Shop for the wardrobe, the Pizzeria for the pizza parties...',
    '...and the Diner, where I once got really, really big, and the whole city shook when I jumped! Hehe!',
    'I also want to say sorry to the Casino. I spun on the roulette table. I was asked to leave. Twice.',
    'Anyway! If there\'s one thing I learned, it\'s this:', 'Be yourself. Wear what makes you happy.', 'And always, always keep your workplace tidy.',
    'Thank you, master... I mean, audience! UwU!', '*spins*', '*spins again*', '*keeps spinning as the lights go down*'],
};
const BIG_LINE = 'Also, in case nobody noticed: I’m HUGE now. Thanks, Pizzeria.';
const FRONT_ART = Object.fromEntries(FITS.map(f => [f.id, `assets/ui/player_front_${f.id}.png`]));  // every fit has a front view

// ------------------------------------------------------------------ the overlay
function creditsEl() {
  let el = document.getElementById('credits');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'credits'; el.hidden = true;
  el.innerHTML = `<button id="credSkip" title="Skip">✕</button>
    <div id="credSpeech"><img class="sky" alt=""><div class="spot"></div><img id="credMe" alt=""><div class="podium"></div>
      <div class="dlg"><div id="credName"></div><div id="credText"></div><div id="credNext">▼</div></div></div>
    <div id="credRoll"><div id="credInner"></div></div>
    <div id="credEnd" hidden><div class="theend">THE END</div><div class="sub">...or is it?</div><button class="btn gold" id="credKeep">Keep playing</button></div>
    <div id="credHint">Hold to fast-forward</div>`;
  document.getElementById('app').appendChild(el);
  el.querySelector('#credSkip').onclick = e => { e.stopPropagation(); closeCredits(); };
  el.querySelector('#credKeep').onclick = e => { e.stopPropagation(); closeCredits(); };
  el.querySelector('#credSpeech').addEventListener('click', () => speechNext());
  const roll = el.querySelector('#credRoll');
  roll.addEventListener('pointerdown', () => rollFast(true));
  roll.addEventListener('pointerup', () => rollFast(false));
  roll.addEventListener('pointerleave', () => rollFast(false));
  return el;
}
let cred = null;
function showCredits() {
  const el = creditsEl(), fit = fitNow();
  closeLoc && MAP && MAP.open && closeLoc();
  el.hidden = false;
  el.classList.toggle('femboy', fit === 'maid');
  el.querySelector('#credSpeech').hidden = false;
  el.querySelector('#credRoll').hidden = true;
  el.querySelector('#credEnd').hidden = true;
  el.querySelector('.sky').src = `assets/ui/market_${S.city}.png`;
  const me = el.querySelector('#credMe');
  me.src = FRONT_ART[fit] || `assets/map/player_${fit}_down_0.png`;
  me.className = FRONT_ART[fit] ? 'front' : 'sprite';
  me.classList.toggle('big', !!S.big && !FRONT_ART[fit]);
  const lines = (SPEECHES[fit] || SPEECHES.classic)(speechStats());
  if (S.big) lines.splice(lines.length - 1, 0, BIG_LINE);
  cred = { lines, i: -1, timer: null };
  el.querySelector('#credName').textContent = fit === 'princess' ? 'Her Royal Highness' : fit === 'maid' ? 'The Maid 💕' : 'You';
  speechNext();
}
function speechNext() {
  if (!cred) return;
  const box = document.getElementById('credText');
  if (cred.timer) {  // finish the line that's typing
    clearInterval(cred.timer); cred.timer = null; box.textContent = cred.lines[cred.i]; document.getElementById('credNext').hidden = false;
    const at = cred.i;
    setTimeout(() => { if (cred && cred.i === at && !cred.timer) speechNext(); }, 2500);
    return;
  }
  cred.i++;
  if (cred.i >= cred.lines.length) return startRoll();
  const line = cred.lines[cred.i];
  let n = 0;
  box.textContent = ''; document.getElementById('credNext').hidden = true;
  document.getElementById('credMe').classList.remove('talk'); void document.getElementById('credMe').offsetWidth;
  document.getElementById('credMe').classList.add('talk');
  cred.timer = setInterval(() => {
    box.textContent = line.slice(0, ++n);
    if (n >= line.length) {
      clearInterval(cred.timer); cred.timer = null; document.getElementById('credNext').hidden = false;
      const at = cred.i;
      setTimeout(() => { if (cred && cred.i === at && !cred.timer) speechNext(); }, 1800 + line.length * 18);  // auto-advance
    }
  }, 28);
}
function startRoll() {
  const el = creditsEl(), fit = fitNow();
  el.querySelector('#credSpeech').hidden = true;
  const roll = el.querySelector('#credRoll'), inner = el.querySelector('#credInner');
  const img = (src, cls = '') => `<img class="${cls}" src="${src}" alt="">`;
  const t = Math.floor(S.time), hh = Math.floor(t / 3600), mm = Math.floor(t / 60) % 60;
  const owned = FITS.filter(f => S.fitsOwned[f.id]);
  inner.innerHTML =
    `<div class="ctitle">${fit === 'maid' ? 'FEMBOY' : 'COUNTERFEIT'}<br>TYCOON <b>2</b></div>` +
    `<div class="csub">Print it. Spend it. Run.</div>` +
    `<div class="csec">Your empire</div><div class="cstats">` +
    [['Cities', '5 / 5'], ['Cash', fmt(S.cash)], ['Total earned', fmt(S.earned)], ['Stacks made', S.stats.made + S.stats.pmade],
      ['Stacks sold', S.stats.sold], ['Raids survived', S.raids], ['Deals owned', Object.keys(S.upg).length], ['Achievements', `${Object.keys(S.ach).length} / ${ACH.length}`],
      ['Time played', `${hh}h ${mm}m`]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('') + `</div>` +
    `<div class="csec">Starring</div><div class="star">${img(FRONT_ART[fit] || `assets/map/player_${fit}_down_0.png`, FRONT_ART[fit] ? 'front' : 'sprite')}<div class="role">${FIT[fit].name}${S.big ? ' (biggie size)' : ''}</div><div class="name">You</div></div>` +
    `<div class="csec">The wardrobe</div><div class="cgrid fits">` + owned.map(f => `<div>${img(`assets/map/player_${f.id}_down_0.png`, 'sprite sm')}<div class="role">${f.name}</div></div>`).join('') + `</div>` +
    `<div class="csec">The crew</div><div class="cgrid">` + Object.entries(CREW).map(([id, c]) => `<div>${img(`assets/buyers/crew_${id}.png`, 'por')}<div class="name">${c.name}</div></div>`).join('') + `</div>` +
    `<div class="csec">Your contacts</div><div class="cgrid">` + BUYERS.map(b => `<div>${img(`assets/buyers/${b.id}.png`, 'por')}<div class="name">${b.name}</div><div class="role">${b.role}</div></div>`).join('') + `</div>` +
    `<div class="csec">The man in the shadows</div><div class="star">${img('assets/buyers/stranger.png', 'por big')}<div class="name">The Collector</div><div class="role">He was never here.</div></div>` +
    `<div class="csec">The cities</div><div class="cgrid cities">` + CITIES.map(c => `<div>${img(`assets/map/rm_${c.id}.png`, 'city')}<div class="name">${cityName(c)}</div></div>`).join('') + `</div>` +
    `<div class="csec">Special thanks</div><div class="thanks">Every pigeon that got scattered · the stray dogs · the traffic lights nobody obeyed<br>the barber who asked no questions · the officers at the station (uwu) · the Diner waitress who hears everything</div>` +
    `<div class="csec">Created by</div><div class="big">Austin Miller</div>` +
    `<div class="csec">AI co-developer</div><div class="big">Claude Opus 5.5</div><div class="role">by Anthropic</div>` +
    `<div class="csec">&nbsp;</div><div class="thanks">Thanks for playing.</div><div class="pad"></div>`;
  roll.hidden = false;
  // scroll up at a steady speed from just below the screen until everything has passed; hold to fast-forward
  rollState = { y: roll.clientHeight, last: performance.now(), fast: false };
  inner.style.transform = `translateY(${rollState.y}px)`;
  requestAnimationFrame(rollStep);
}
let rollState = null;
function rollStep(now) {
  const st = rollState, inner = document.getElementById('credInner');
  if (!st || !inner) return;
  const dt = Math.min(0.1, (now - st.last) / 1000); st.last = now;
  st.y -= dt * (st.fast ? 320 : 60);
  inner.style.transform = `translateY(${Math.round(st.y)}px)`;
  if (st.y < -inner.scrollHeight) { rollState = null; document.getElementById('credEnd').hidden = false; return; }
  requestAnimationFrame(rollStep);
}
const rollFast = on => { if (rollState) rollState.fast = on; };
function closeCredits() {
  const el = creditsEl();
  el.hidden = true;
  if (cred && cred.timer) clearInterval(cred.timer);
  cred = null; rollState = null;
}
// check for the ending once per tick
function creditsTick() {
  if (!S.creditsSeen && allDone()) { S.creditsSeen = true; save(); showCredits(); }
}
window.addEventListener('keydown', e => {
  const el = document.getElementById('credits');
  if (!el || el.hidden) return;
  if (e.key === 'Escape') { closeCredits(); e.stopPropagation(); }
  else if (['Space', 'Enter', 'KeyE'].includes(e.code) && !el.querySelector('#credSpeech').hidden) { e.preventDefault(); e.stopPropagation(); speechNext(); }
  else if (e.code === 'Space') { e.preventDefault(); e.stopPropagation(); rollFast(true); }
}, true);
window.addEventListener('keyup', e => { if (e.code === 'Space') rollFast(false); });
