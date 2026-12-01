'use strict';
// Counterfeit Tycoon 2 — the Collector: a secret man hiding near a corner of every city map.
// Almost invisible until you're right next to him. Talk to him in a chat window.

// his special item in each city (bought only through him; loc 'secret' keeps them out of the shops)
const SECRET_ITEMS = {
  gary: { id: 'lucky', name: 'Lucky Coin', cost: 15000, desc: 'Win 5% more often at the Casino.', pitch: 'A silver dollar that never lands wrong. Well, rarely.' },
  scranton: { id: 'ghostink', name: 'Ghost Ink', cost: 80000, desc: 'Printers, presses and UV Stampers work 25% faster.', pitch: 'Ink from a mint that officially burned down in 1971.' },
  flint: { id: 'scanner', name: 'Police Scanner', cost: 250000, desc: 'Patrol cars can’t spot you while you’re driving.', pitch: 'Tuned to every patrol frequency in the state. You hear them, they don’t see you.' },
  toledo: { id: 'harborkey', name: 'Harbor Key', cost: 900000, desc: 'Docks ship 50% more stacks, twice as often.', pitch: 'Opens a gate at the docks nobody remembers building.' },
  tulsa: { id: 'ledger', name: 'The Ledger', cost: 5000000, desc: 'All sale prices +10%.', pitch: 'Every name. Every debt. People pay more when they know you have it.' },
};
for (const [city, it] of Object.entries(SECRET_ITEMS))
  DEALS.push({ id: it.id, loc: 'secret', city: CITIES.findIndex(c => c.id === city), cost: it.cost, name: it.name, desc: it.desc });
for (const d of DEALS) DEAL[d.id] = d;

const SECRETS = [
  'Fog makes the patrol cars near-sighted. They have to practically bump into you.',
  'On parade day the cops are too busy waving flags to notice anybody.',
  'The accountant at the Diner is honest. Well. Honest enough.',
  'Safes and vaults keep your stacks when the cops come. Everything else walks out the door.',
  'Red lights are just suggestions. Expensive suggestions.',
  'Every city has its own shops. The bigger the town, the better the deals.',
  'Dogs chase birds. Birds scatter. People look. Stay away from the pigeons if you want to stay unseen.',
  'The Dark Alley jobs pay more. They also make the cops remember your face.',
  'A lookout will warn you before a raid. Cheaper than a lawyer.',
  'Tourists empty their wallets fast. When the bus comes, sell everything.',
  'There’s an achievement for finding me. There’s another for finding me everywhere.',
  'I’m in every city, you know. Always near the edge of things.',
];

let chatOpen = false;  // a conversation cutscene is showing
const sec = () => S.secret || (S.secret = { met: 0, cities: {}, named: false, tradeAt: -999, secretsHeard: 0 });

// ------------------------------------------------------------------ where he stands
function strangerSpot() {
  const m = MAP;
  if (m.stranger !== undefined) return m.stranger;
  const r = rng(99 + cityIdx() * 7);
  const corners = [[0, 0], [m.w - 1, 0], [0, m.h - 1], [m.w - 1, m.h - 1]];
  const [cx, cy] = corners[Math.floor(r() * 4)];
  // the grass tile nearest that corner that you can actually walk to, preferably under trees
  const reach = new Set(), q = [[m.p.tx, m.p.ty]];
  reach.add(m.p.ty * m.w + m.p.tx);
  for (let i = 0; i < q.length; i++) for (const [dx, dy] of Object.values(DIRS)) {
    const nx = q[i][0] + dx, ny = q[i][1] + dy, k = ny * m.w + nx;
    if (!reach.has(k) && walkable(nx, ny)) { reach.add(k); q.push([nx, ny]); }
  }
  const trees = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]
    .filter(([a, b]) => (m.deco.get((y + b) * m.w + x + a) || {}).k === 'tree').length;
  let best = null, bestScore = 1e9;
  for (const k of reach) {
    const x = k % m.w, y = Math.floor(k / m.w);
    if (tileAt(x, y) !== 'grass') continue;
    const score = Math.hypot(x - cx, y - cy) - trees(x, y) * 2.5;
    if (score < bestScore) { bestScore = score; best = [x, y]; }
  }
  m.stranger = best ? { x: best[0], y: best[1] } : null;
  return m.stranger;
}
const strangerAt = (x, y) => { const s = MAP && strangerSpot(); return !!s && s.x === x && s.y === y; };
const nearStranger = () => { const s = strangerSpot(), p = MAP.p; return s && Math.abs(s.x - p.tx) + Math.abs(s.y - p.ty) === 1; };

// drawn barely visible; he only really shows up when you're close
function drawStranger(g, items) {
  const s = strangerSpot();
  if (!s) return;
  const d = Math.hypot(MAP.p.x - s.x, MAP.p.y - s.y);
  const alpha = d < 1.6 ? 0.9 : d < 3.5 ? 0.35 + (3.5 - d) * 0.25 : 0.14;
  const f = Math.floor(mapAnim * 1.5) % 2;
  items.push({ y: s.y, draw: () => {
    g.save(); g.globalAlpha = alpha;
    g.drawImage(IMG[`map/stranger_${f}`], s.x * MT + 1, s.y * MT - 4, 30, 30);
    g.restore();
    if (f) {  // the ember is the one thing you might notice from afar
      g.fillStyle = `rgba(255,120,40,${0.25 + alpha * 0.6})`;
      g.fillRect(s.x * MT + 25, s.y * MT + 6, 2, 2);
    }
    if (d < 1.6 && !chatOpen) {
      g.font = '15px VT323, monospace'; g.textAlign = 'center';
      g.fillStyle = '#000b'; g.fillRect(s.x * MT - 10, s.y * MT - 22, 52, 16);
      g.fillStyle = '#b8a8d8'; g.fillText('E: talk', s.x * MT + 16, s.y * MT - 13);
    }
  } });
}

// ------------------------------------------------------------------ the maid outfit: he can't help himself
// Playful teasing while you wear the maid outfit. Each entry is a list of possible replies (each reply is a list of lines).
const inMaid = () => fitNow() === 'maid';
const MAID = {
  firstEver: [['...', 'You can see me?', '...', 'And you came dressed like that.', 'Most people who find me are sweating and shaking. You brought a feather duster.']],
  firstSeen: [
    ['...', '*looks you up and down*', 'Okay. We\u2019re doing this now.', 'New look, huh? Very... professional.'],
    ['*the cigarette nearly falls out of his mouth*', 'I have seen a lot of things in this alley.', 'This is new.'],
  ],
  greet: [
    ['Ah. The maid is back.'], ['Did you walk here in those shoes? Across town?'], ['Here to tidy up the alley? It could use it.'],
    ['The frills are getting bolder, I see.'], ['Shh. Stand in the shadow. The pink is... very visible.'], ['Back again, sweetheart. I mean, partner. Business partner.'],
  ],
  who: [['Names are expensive, sweetheart.', 'But for you? Call me the Collector. I collect favors. And, apparently, maids.'],
    ['You\u2019re asking who I am? Look at you first.', '...Fine. The Collector. Favors, rumors, useful things.']],
  want: [['Want? I just watch.', 'And right now I\u2019m watching the most suspicious maid in the state.'],
    ['I notice things. Like that bow. It\u2019s slightly crooked.', '...There. Now it\u2019s perfect. Where was I? Right. I sell what I notice.']],
  menu: [['So.'], ['Well? Curtsy first, then ask.'], ['Go on, maid.'], ['*waits, trying very hard not to smile*']],
  secret: [['A secret? The cops are looking for a guy in a hoodie.', 'Nobody is looking for a maid. Nobody.', 'Honestly, this outfit might be your best disguise yet.'],
    ['Here\u2019s one: nobody ever suspects the help.', 'You walk into a room with a tray and a smile, you can walk out with anything.'],
    ['You want secrets? I want to know where you got those stockings.', '...Forget I asked. Here\u2019s your secret: fog makes the patrol cars near-sighted.']],
  sellPre: [['For you, I have something special.', 'Try not to spin with excitement.'], ['Oh, you\u2019re shopping? In that?', 'Fine. Here\u2019s what I\u2019ve got.']],
  buy: [['*takes the cash, carefully avoiding the frills*', 'Pleasure doing business, sweetheart.', 'Should I wrap it with a little pink bow? You seem to like those.'],
    ['Paid in full. You\u2019re very polite for a criminal.', 'Must be the uniform.']],
  trade: [['Ten stacks, served on a silver tray, I hope.', 'Envelope\u2019s yours if you\u2019re lucky. Or cute. You\u2019re at least one of those.']],
  envelope: [['*slides the envelope across with a little bow of his own*'], ['*hands it over, then dusts off his coat, mockingly*']],
  exit: [['Don\u2019t trip on the apron on your way out.'], ['Off you go. The dishes won\u2019t wash themselves.'],
    ['Watch your back. And your hem.'], ['You were never here. Although, honestly, nobody would believe me anyway.']],
};
const tease = (key, normal) => inMaid() && MAID[key] ? [...pick(MAID[key])] : normal;
const UWU_QUIPS = ['...Cute. Anyway.', 'I\u2019m going to pretend I understood that.', 'Right. Sure. Whatever you say.', 'Was that a word or a noise?',
  '*sighs* I\u2019ll take that as a yes.', 'UwU yourself.', 'You\u2019re lucky I speak fluent nonsense.', 'I\u2019m writing that down. For blackmail.'];

// ------------------------------------------------------------------ cutscene conversation
// Pokémon-style: the Collector stands on the right, you (from behind) on the left. Whoever is
// talking steps forward and lights up; lines type out in the dialogue box and you click to go on.
let dlg = null;  // { lines, who, then, i, shown, timer }
function chatName() { return sec().named ? 'The Collector' : '???'; }
function openChat() {
  if (chatOpen) return;
  chatOpen = true; keysDown.clear();
  if (MAP) MAP.path = [];
  const s = sec(), first = s.met === 0, firstHere = !s.cities[S.city];
  s.met++; s.cities[S.city] = true;
  $('chatChoices').hidden = true; $('chatChoices').innerHTML = '';
  $('dlgText').textContent = ''; $('dlgName').textContent = ''; $('dlgNext').hidden = true;
  const sc = $('chatModal');
  // you, in whatever you're wearing; the princess faces forward
  $('csMe').src = `assets/ui/player_front_${fitNow()}.png`;  // you face the camera, whatever you're wearing
  uwuReacted = false;
  sc.hidden = false;
  sc.classList.remove('intro'); void sc.offsetWidth; sc.classList.add('intro');  // replay the entrance
  setSpeaker(null);
  const start = () => {
    const introChoices = () => choices([['Who are you?', 'who'], ['What do you want?', 'want'], ['(Back away slowly)', 'exit']]);
    if (fitNow() === 'collector') {  // you're wearing him
      const lines = s.sawSelf ? [pick(['You again. Me again.', 'Still wearing my coat, I see.', 'Two of us in one alley. People will talk.'])]
        : ['...', 'Is that... my coat?', 'My hat. My cigarette. My whole... situation.', 'Hm. It looks better on me.', 'Keep it. I have eleven.'];
      s.sawSelf = true;
      return say(lines, first ? introChoices : menu);
    }
    if (inMaid()) {  // he has opinions about the outfit
      const firstLook = !s.sawMaid; s.sawMaid = true;
      if (first) return say(pick(MAID.firstEver), introChoices);
      return say(firstLook ? pick(MAID.firstSeen) : pick(MAID.greet), menu);
    }
    if (first) say(['...', 'You can see me?', 'Most people walk right past. Their eyes just... slide off.'], introChoices);
    else if (firstHere) say([`${CITY[S.city].name}. Figured you'd turn up here eventually.`, 'I told you. Always near the edge of things.'], menu);
    else say([pick(['Back again.', 'You’re getting good at finding me.', 'Shh. Keep your voice down.', 'Didn’t think you’d come back.'])], menu);
  };
  setTimeout(() => { sc.classList.remove('intro'); if (chatOpen) start(); }, 1100);  // let the entrance play first
}
function closeChat() {
  chatOpen = false;
  if (dlg && dlg.timer) clearInterval(dlg.timer);
  dlg = null;
  $('chatModal').hidden = true;
}
function setSpeaker(who) {
  $('csThem').classList.toggle('speaking', who === 'them'); $('csThem').classList.toggle('quiet', who === 'me');
  $('csMe').classList.toggle('speaking', who === 'me'); $('csMe').classList.toggle('quiet', who === 'them');
}
// show lines one at a time in the dialogue box; click (or Space/Enter/E) to finish typing or continue
function speak(who, lines, then) {
  $('chatChoices').hidden = true;
  dlg = { who, lines: [...lines], then, i: 0 };
  showLine();
}
function showLine() {
  const d = dlg;
  if (!d) return;
  if (d.timer) clearInterval(d.timer);
  const line = d.lines[d.i];
  setSpeaker(d.who);
  $('dlgName').textContent = d.who === 'them' ? chatName() : 'You';
  $('dlgName').className = d.who;
  $('dlgNext').hidden = true;
  const box = $('dlgText');
  box.textContent = '';
  d.shown = 0;
  d.timer = setInterval(() => {
    d.shown++;
    box.textContent = line.slice(0, d.shown);
    if (d.shown >= line.length) { clearInterval(d.timer); d.timer = null; $('dlgNext').hidden = false; }
  }, 26);
}
function advance() {
  const d = dlg;
  if (!d || !chatOpen) return;
  if (d.timer) {  // still typing: finish the line
    clearInterval(d.timer); d.timer = null;
    $('dlgText').textContent = d.lines[d.i]; $('dlgNext').hidden = false;
    return;
  }
  d.i++;
  if (d.i < d.lines.length) return showLine();
  dlg = null;
  if (d.then) d.then();
}
const say = (lines, then) => speak('them', lines, then);
function choices(list) {
  $('dlgNext').hidden = true;
  const box = $('chatChoices');
  box.innerHTML = list.map(([label, id, off]) => `<button data-chat="${id}" ${off ? 'disabled' : ''}>${label}</button>`).join('');
  box.hidden = false;
  const first = box.querySelector('button:not([disabled])');
  if (first) first.focus();
}
function menu() {
  const it = SECRET_ITEMS[S.city], s = sec();
  const tradeWait = Math.max(0, Math.ceil(300 - (S.time - s.tradeAt)));
  setSpeaker('them');
  choices([
    ['Got any secrets?', 'secret'],
    [has(it.id) ? `(Already have the ${it.name})` : 'What are you selling?', 'sell', has(it.id)],
    [tradeWait ? `Trade (in ${tradeWait}s)` : 'Want to trade?', 'trade', !!tradeWait],
    ['I should go.', 'exit'],
  ]);
}
// you say your line first, then he answers. In the maid outfit, every word you say comes out as UwU!
let uwuReacted = false;
function chatPick(id, label) {
  $('chatChoices').hidden = true;
  let spoken = label.replace(/^\((.*)\)$/, '*$1*').replace(/ \(.*\)$/, '');
  const uwu = fitNow() === 'maid';
  if (uwu) spoken = spoken.split(/\s+/).filter(Boolean).map(() => 'UwU!').join(' ');
  speak('me', [spoken], () => {
    if (uwu && (!uwuReacted || Math.random() < 0.4)) {  // he reacts the first time, then every so often
      const firstTime = !uwuReacted;
      uwuReacted = true;
      return say(firstTime ? ['...', pick(UWU_QUIPS)] : [pick(UWU_QUIPS)], () => respond(id));
    }
    respond(id);
  });
}
function respond(id) {
  const s = sec(), it = SECRET_ITEMS[S.city];
  switch (id) {
    case 'who':
      s.named = true;
      return say(tease('who', ['Names are expensive, friend.', 'But you can call me the Collector. I collect... favors. Rumors. Useful things.']), () => choices([['What do you want?', 'want'], ['Okay...', 'menu']]));
    case 'want':
      return say(tease('want', ['Want? Nothing. I watch. I notice things.', 'And sometimes I sell what I notice.']), menu);
    case 'menu':
      return say(tease('menu', [pick(['So.', 'Well?', 'Go on.'])]), menu);
    case 'secret':
      s.secretsHeard++;
      return say(inMaid() && Math.random() < 0.6 ? tease('secret') : [SECRETS[(s.secretsHeard * 5 + cityIdx()) % SECRETS.length]], menu);
    case 'sell':
      return say([...tease('sellPre', [`In ${CITY[S.city].name}, I've got one thing worth your money.`]), `The ${it.name}. ${it.pitch}`, `${it.desc} Yours for ${fmt(it.cost)}.`],
        () => choices([[`Buy it (${fmtK(it.cost)})`, 'buy', S.cash < it.cost], ['Too rich for me.', 'menu']]));
    case 'buy':
      if (S.cash < it.cost || has(it.id)) return say(['Come back when your pockets are heavier.'], menu);
      S.cash -= it.cost; S.upg[it.id] = true; save();
      toast(`Secret deal: ${it.name}!`, 'good');
      return say(tease('buy', ['*takes the cash without counting it*', 'Pleasure.', 'You never got this from me. You never saw me.']), menu);
    case 'trade':
      if (S.inv.stack + S.inv.pstack < 10) return say(['Ten stacks. Plain or premium. Come back when you have them.'], menu);
      return say(tease('trade', ['Give me ten stacks. I give you an envelope.', 'What’s inside depends on how lucky you are.']), () => choices([['Deal. (10 stacks)', 'envelope'], ['No thanks.', 'menu']]));
    case 'envelope': {
      let n = 10;
      const fromP = Math.min(S.inv.pstack, n); S.inv.pstack -= fromP; n -= fromP; S.inv.stack -= n;
      s.tradeAt = S.time;
      const roll = Math.random();
      let line;
      if (roll < 0.5) { const v = Math.round(10 * unitPrice('stack') * 2.5); S.cash += v; line = `Cash. ${fmt(v)} of it. Clean bills, too.`; }
      else if (roll < 0.8) { S.inv.pstack += 15; line = 'Fifteen premium stacks. Nicer than what you gave me.'; }
      else { for (const ct of Object.values(S.cities)) ct.heat = 0; line = 'A name and a phone number. Make the call... there. Every cop in every city just lost your file.'; }
      save();
      return say([...tease('envelope', ['*slides an envelope across*']), line], menu);
    }
    case 'exit':
      return say(tease('exit', [pick(['You were never here.', 'Watch your back.', 'Don’t tell anybody about me.'])]), () => {
        $('chatModal').classList.add('outro');
        setTimeout(() => { $('chatModal').classList.remove('outro'); closeChat(); }, 700);
      });
  }
}
$('chatChoices').addEventListener('click', e => {
  const b = e.target.closest('[data-chat]');
  if (b && !b.disabled) { e.stopPropagation(); chatPick(b.dataset.chat, b.textContent); }
});
$('chatClose').onclick = e => { e.stopPropagation(); closeChat(); };
$('chatModal').addEventListener('click', e => { if (!e.target.closest('#chatChoices, #chatClose')) advance(); });
window.addEventListener('keydown', e => {
  if (chatOpen) {
    if (e.key === 'Escape') { closeChat(); e.stopPropagation(); return; }
    if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') && $('chatChoices').hidden) { e.preventDefault(); advance(); return; }
    if (!$('chatChoices').hidden && (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'KeyW' || e.code === 'KeyS')) {
      const bs = [...$('chatChoices').querySelectorAll('button:not([disabled])')];
      const i = bs.indexOf(document.activeElement), d = e.code === 'ArrowUp' || e.code === 'KeyW' ? -1 : 1;
      (bs[(i + d + bs.length) % bs.length] || bs[0]).focus(); e.preventDefault();
    }
    return;
  }
  if ($('mapView').hidden || e.target.closest('textarea, input, select')) return;
  if (e.code === 'KeyE' && MAP && !MAP.open && nearStranger()) openChat();
});
// clicking him: walk next to him, then talk
mcv.addEventListener('mousedown', e => {
  if (e.button !== 0 || !MAP || MAP.open || chatOpen) return;
  const t = mapTileFromEvent(e);
  if (!strangerAt(t.x, t.y)) return;
  const s = strangerSpot();
  const next = Object.values(DIRS).map(([dx, dy]) => [s.x + dx, s.y + dy]).filter(([x, y]) => moveOk(x, y));
  let best = null;
  for (const [x, y] of next) { const p = bfs(MAP.p.tx, MAP.p.ty, x, y); if (p.length || (x === MAP.p.tx && y === MAP.p.ty)) if (!best || p.length < best.length) best = p; }
  if (best) { MAP.path = best; MAP.talkAfter = true; }
});
function secretTick() {
  if (!MAP || chatOpen || !MAP.talkAfter) return;
  if (!MAP.path.length && MAP.p.x === MAP.p.tx && MAP.p.y === MAP.p.ty) { MAP.talkAfter = false; if (nearStranger()) openChat(); }
}

// secret achievements
ACH.push(
  ['stranger', 'Seeing Things', 'Find the man nobody sees.', () => sec().met >= 1],
  ['collector', 'Friend of the Collector', 'Find him in all 5 cities.', () => Object.keys(sec().cities).length >= 5],
);
