'use strict';

/* Blackjack: six-deck shoe, animated deal, dealer draw, split and double.
   No external assets or network requests. */
(function () {
  var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var SUITS = ['C', 'D', 'H', 'S'];
  var SUIT_NAMES = { C: 'clubs', D: 'diamonds', H: 'hearts', S: 'spades' };
  var STORE_BANK = 'miniplay.blackjack.bankroll.v1';
  var STORE_SOUND = 'miniplay.blackjack.sound.v1';
  var DEAL_MS = 300;
  var FLIP_MS = 680;
  var DRAW_MS = 520;

  var $ = function (id) { return document.getElementById(id); };
  var dealerCardsEl = $('dealerCards');
  var dealerTotalEl = $('dealerTotal');
  var playerHandsEl = $('playerHands');
  var playerTotalEl = $('playerTotal');
  var bankrollEl = $('bankroll');
  var betEl = $('betAmount');
  var statusEl = $('status');
  var resultEl = $('result');
  var resultLabelEl = $('resultLabel');
  var resultDetailEl = $('resultDetail');
  var betControls = $('betControls');
  var actionControls = $('actionControls');
  var nextControls = $('nextControls');
  var chipButtons = Array.prototype.slice.call(document.querySelectorAll('.chip'));
  var hitButton = $('hit');
  var standButton = $('stand');
  var doubleButton = $('double');
  var splitButton = $('split');
  var dealButton = $('deal');
  var clearButton = $('clearBet');
  var resetButton = $('resetBank');
  var nextButton = $('nextRound');
  var soundButton = $('soundToggle');

  var shoe = [];
  var dealer = [];
  var dealerHoleEl = null;
  var hands = [];
  var handEls = [];
  var activeHand = 0;
  var phase = 'betting';
  var bet = 0;
  var lastBet = 0;
  var roundStartBankroll = 0;
  var busy = false;
  var bankroll = loadBankroll();
  var soundOn = loadSound();
  var audio = null;
  var cardCache = null;
  var cardCachePromise = null;
  var CARD_CACHE_URL = 'cards/cards.json?v=20261202c';

  function sleep(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
  }

  function money(value) {
    var abs = Math.abs(value);
    var hasCents = Math.round(abs * 100) % 100 !== 0;
    return (value < 0 ? '-$' : '$') + abs.toLocaleString('en-US', {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: 2,
    });
  }

  function loadBankroll() {
    try {
      var raw = window.localStorage.getItem(STORE_BANK);
      if (raw !== null) {
        var saved = Number(raw);
        if (Number.isFinite(saved) && saved >= 0) return Math.round(saved * 100) / 100;
      }
    } catch (error) { /* private mode */ }
    return 500;
  }

  function saveBankroll() {
    try { window.localStorage.setItem(STORE_BANK, String(bankroll)); } catch (error) { /* private mode */ }
  }

  function loadSound() {
    try { return window.localStorage.getItem(STORE_SOUND) !== 'off'; } catch (error) { return true; }
  }

  function saveSound() {
    try { window.localStorage.setItem(STORE_SOUND, soundOn ? 'on' : 'off'); } catch (error) { /* private mode */ }
  }

  function ensureAudio() {
    if (audio) {
      if (audio.state === 'suspended') audio.resume().catch(function () {});
      return audio;
    }
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try { audio = new Ctx(); } catch (error) { audio = null; }
    return audio;
  }

  function tone(freq, duration, type, volume, delay) {
    if (!soundOn) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    var start = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume || 0.04, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function noise(duration, volume) {
    if (!soundOn) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    var length = Math.floor(ctx.sampleRate * duration);
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    var source = ctx.createBufferSource();
    var filter = ctx.createBiquadFilter();
    var gain = ctx.createGain();
    filter.type = 'bandpass';
    filter.frequency.value = 1600;
    filter.Q.value = 0.7;
    gain.gain.value = volume || 0.03;
    source.buffer = buffer;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  }

  function sfx(kind) {
    if (!soundOn) return;
    if (kind === 'card') { noise(0.07, 0.035); tone(190, 0.04, 'triangle', 0.02); }
    else if (kind === 'flip') { noise(0.09, 0.045); tone(300, 0.07, 'triangle', 0.025); }
    else if (kind === 'chip') { tone(880, 0.05, 'square', 0.018); tone(1320, 0.06, 'square', 0.014, 0.05); }
    else if (kind === 'win') { tone(523, 0.16, 'sine', 0.035); tone(659, 0.16, 'sine', 0.032, 0.11); tone(784, 0.24, 'sine', 0.03, 0.22); }
    else if (kind === 'blackjack') { tone(523, 0.12, 'sine', 0.04); tone(659, 0.12, 'sine', 0.035, 0.09); tone(784, 0.12, 'sine', 0.035, 0.18); tone(1047, 0.3, 'sine', 0.035, 0.27); }
    else if (kind === 'lose') { tone(220, 0.2, 'sawtooth', 0.022); tone(164, 0.3, 'sawtooth', 0.02, 0.12); }
    else if (kind === 'push') { tone(330, 0.14, 'sine', 0.025); tone(330, 0.14, 'sine', 0.02, 0.16); }
    else if (kind === 'click') { tone(440, 0.03, 'square', 0.012); }
  }

  function buildShoe() {
    shoe = [];
    for (var d = 0; d < 6; d += 1) {
      for (var s = 0; s < SUITS.length; s += 1) {
        for (var r = 0; r < RANKS.length; r += 1) {
          shoe.push({ rank: RANKS[r], suit: SUITS[s] });
        }
      }
    }
    for (var i = shoe.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var swap = shoe[i];
      shoe[i] = shoe[j];
      shoe[j] = swap;
    }
  }

  function draw() {
    if (shoe.length < 20) buildShoe();
    return shoe.pop();
  }

  function cardTotal(cards) {
    var total = 0;
    var aces = 0;
    for (var i = 0; i < cards.length; i += 1) {
      var rank = cards[i].rank;
      if (rank === 'A') { aces += 1; total += 11; }
      else if (rank === 'J' || rank === 'Q' || rank === 'K') total += 10;
      else total += Number(rank);
    }
    while (total > 21 && aces > 0) { total -= 10; aces -= 1; }
    return { total: total, soft: aces > 0 };
  }

  function isBlackjack(cards) {
    return cards.length === 2 && cardTotal(cards).total === 21;
  }

  function cardName(card) {
    var rank = card.rank === 'A' ? 'Ace' : card.rank === 'J' ? 'Jack' : card.rank === 'Q' ? 'Queen' : card.rank === 'K' ? 'King' : card.rank;
    return rank + ' of ' + SUIT_NAMES[card.suit];
  }

  /* One JSON bundle holds every card as a WebP data URI. It is fetched once,
     kept in memory and served from the browser HTTP cache on later loads. */
  function loadCardCache() {
    if (cardCache) return Promise.resolve(cardCache);
    if (cardCachePromise) return cardCachePromise;
    cardCachePromise = fetch(CARD_CACHE_URL, { cache: 'force-cache' })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (data) {
        if (data && data.cards) cardCache = data.cards;
        return cardCache;
      })
      .catch(function () { return null; });
    return cardCachePromise;
  }

  function cardImage(card) {
    var key = card.rank + '-' + card.suit;
    return (cardCache && cardCache[key]) || ('cards/' + key + '.png');
  }

  function backImage() {
    return (cardCache && cardCache.BACK) || 'cards/BACK.png';
  }

  function cardElement(card, options) {
    options = options || {};
    var el = document.createElement('div');
    el.className = 'card' + (options.noAnim ? ' no-anim' : '');
    if (options.hole) {
      el.classList.add('flip');
      el.setAttribute('aria-label', 'Face-down card');
      el.innerHTML = '<div class="card-inner">'
        + '<div class="face back"><img src="' + backImage() + '" alt="Face-down card"></div>'
        + '<div class="face front"><img src="' + cardImage(card) + '" alt="' + cardName(card) + '"></div>'
        + '</div>';
    } else {
      var img = document.createElement('img');
      img.src = cardImage(card);
      img.alt = cardName(card);
      img.draggable = false;
      el.appendChild(img);
    }
    return el;
  }

  function totalClasses(el, total, soft) {
    el.classList.toggle('soft', !!soft && total < 21);
    el.classList.toggle('bust', total > 21);
  }

  function renderHands() {
    playerHandsEl.replaceChildren();
    handEls = hands.map(function (hand, index) {
      var block = document.createElement('div');
      block.className = 'hand-block';
      block.dataset.index = String(index);
      var label = document.createElement('span');
      label.className = 'hand-label';
      var holder = document.createElement('div');
      holder.className = 'hand';
      hand.cards.forEach(function (card) {
        holder.appendChild(cardElement(card, { noAnim: true }));
      });
      block.appendChild(label);
      block.appendChild(holder);
      playerHandsEl.appendChild(block);
      return { block: block, label: label, hand: holder };
    });
    updateTotals();
  }

  function updateTotals() {
    hands.forEach(function (hand, index) {
      var entry = handEls[index];
      if (!entry) return;
      var value = cardTotal(hand.cards);
      entry.block.classList.toggle('active', index === activeHand && phase === 'player');
      entry.block.classList.toggle('bust', value.total > 21);
      entry.block.classList.toggle('win', hand.result === 'win' || hand.result === 'blackjack');
      entry.block.classList.toggle('lose', hand.result === 'lose' || hand.result === 'bust');
      entry.block.classList.toggle('push', hand.result === 'push');
      if (hands.length > 1) {
        var suffix = hand.result ? ' · ' + hand.result.toUpperCase() : '';
        entry.label.textContent = 'Hand ' + (index + 1) + ' · ' + value.total + suffix;
      } else {
        entry.label.textContent = '';
      }
    });

    var active = hands[activeHand];
    if (active) {
      var value = cardTotal(active.cards);
      playerTotalEl.textContent = value.total;
      totalClasses(playerTotalEl, value.total, value.soft);
    } else {
      playerTotalEl.textContent = '–';
      totalClasses(playerTotalEl, 0, false);
    }
  }

  function updateDealerTotal(reveal) {
    if (!dealer.length) {
      dealerTotalEl.textContent = '–';
      totalClasses(dealerTotalEl, 0, false);
      return;
    }
    var value = cardTotal(dealer);
    var shown = reveal ? value.total : cardTotal([dealer[0]]).total;
    dealerTotalEl.textContent = reveal ? String(shown) : shown + ' + ?';
    totalClasses(dealerTotalEl, reveal ? value.total : 0, reveal && value.soft);
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function updateBankroll(animate) {
    var previous = Number(bankrollEl.dataset.value || bankroll);
    bankrollEl.dataset.value = String(bankroll);
    saveBankroll();
    if (!animate || previous === bankroll || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      bankrollEl.textContent = money(bankroll);
      if (animate) bumpBankroll();
      return;
    }
    var started = performance.now();
    var duration = 420;
    function tick(now) {
      var progress = Math.min(1, (now - started) / duration);
      var eased = 1 - Math.pow(1 - progress, 3);
      var current = Math.round((previous + (bankroll - previous) * eased) * 100) / 100;
      bankrollEl.textContent = money(current);
      if (progress < 1) window.requestAnimationFrame(tick);
      else { bankrollEl.textContent = money(bankroll); bumpBankroll(); }
    }
    window.requestAnimationFrame(tick);
  }

  function bumpBankroll() {
    bankrollEl.classList.remove('bump');
    void bankrollEl.offsetWidth;
    bankrollEl.classList.add('bump');
  }

  function updateBetUI() {
    betEl.textContent = money(bet);
    chipButtons.forEach(function (chip) {
      var value = Number(chip.dataset.value);
      chip.classList.toggle('disabled', phase !== 'betting' || bet + value > bankroll);
    });
    dealButton.disabled = phase !== 'betting' || bet <= 0 || bet > bankroll;
    clearButton.disabled = bet <= 0 || phase !== 'betting';
    resetButton.hidden = !(phase === 'betting' && bankroll < 5 && bet === 0);
  }

  function updateActions() {
    var hand = hands[activeHand];
    var canAct = phase === 'player' && !busy && hand && !hand.done;
    hitButton.disabled = !canAct;
    standButton.disabled = !canAct;
    doubleButton.disabled = !canAct || hand.cards.length !== 2 || bankroll < hand.bet;
    splitButton.disabled = !canAct || hands.length > 1 || hand.cards.length !== 2
      || hand.cards[0].rank !== hand.cards[1].rank || bankroll < hand.bet;
  }

  function updatePhaseUI() {
    var betting = phase === 'betting';
    betControls.hidden = !betting;
    actionControls.hidden = phase !== 'player';
    nextControls.hidden = phase !== 'over';
    updateBetUI();
    updateActions();
    updateTotals();
  }

  function hideResult() {
    resultEl.hidden = true;
    resultEl.className = 'result';
  }

  function showResult(kind, label, detail) {
    resultEl.className = 'result ' + kind;
    resultLabelEl.textContent = label;
    resultDetailEl.textContent = detail;
    resultEl.hidden = false;
  }

  function setBet(value) {
    bet = Math.max(0, Math.floor(value));
    updateBetUI();
  }

  async function beginRound() {
    if (phase !== 'betting' || busy || bet <= 0 || bet > bankroll) return;
    ensureAudio();
    hideResult();
    phase = 'dealing';
    busy = true;
    lastBet = bet;
    roundStartBankroll = bankroll;
    bankroll -= bet;
    updateBankroll(true);
    updatePhaseUI();
    setStatus('Shuffling…');
    sfx('click');
    await loadCardCache();
    setStatus('Dealing…');

    dealer = [];
    dealerHoleEl = null;
    hands = [{ cards: [], bet: bet, done: false, doubled: false, fromSplit: false, blackjack: false, result: null }];
    activeHand = 0;
    dealerCardsEl.replaceChildren();
    renderHands();
    updateDealerTotal(false);

    dealOpening();
  }

  async function dealOpening() {
    await sleep(120);
    await dealToPlayer(0);
    await sleep(DEAL_MS);
    await dealToDealer(false);
    await sleep(DEAL_MS);
    await dealToPlayer(0);
    await sleep(DEAL_MS);
    await dealToDealer(true);
    await sleep(DEAL_MS);

    var playerNatural = isBlackjack(hands[0].cards);
    hands[0].blackjack = playerNatural;
    var dealerNatural = isBlackjack(dealer);
    updateTotals();
    updateDealerTotal(false);

    if (dealerNatural || playerNatural) {
      phase = 'dealer';
      busy = true;
      updatePhaseUI();
      setStatus('Revealing the dealer’s card…');
      await revealHole();
      settle();
      return;
    }

    phase = 'player';
    busy = false;
    updatePhaseUI();
    setStatus('Your move.');
  }

  async function dealToPlayer(index) {
    var card = draw();
    hands[index].cards.push(card);
    if (handEls[index]) handEls[index].hand.appendChild(cardElement(card));
    sfx('card');
    updateTotals();
    updateActions();
  }

  async function dealToDealer(hole) {
    var card = draw();
    dealer.push(card);
    var el = cardElement(card, { hole: hole });
    dealerCardsEl.appendChild(el);
    if (hole) dealerHoleEl = el;
    sfx('card');
    updateDealerTotal(false);
  }

  async function revealHole() {
    if (!dealerHoleEl) return;
    dealerHoleEl.classList.add('revealed');
    sfx('flip');
    await sleep(FLIP_MS);
    updateDealerTotal(true);
  }

  function canAct() {
    var hand = hands[activeHand];
    return phase === 'player' && !busy && hand && !hand.done;
  }

  async function hit() {
    if (!canAct()) return;
    busy = true;
    updatePhaseUI();
    setStatus('Drawing…');
    var hand = hands[activeHand];
    await dealToPlayer(activeHand);
    await sleep(240);
    var total = cardTotal(hand.cards).total;
    updateTotals();

    if (total > 21) {
      hand.done = true;
      hand.result = 'bust';
      setStatus('Bust.');
      sfx('lose');
      updateTotals();
      await sleep(520);
      await advance();
    } else if (total === 21) {
      hand.done = true;
      await sleep(320);
      await advance();
    } else {
      busy = false;
      updatePhaseUI();
      setStatus(hands.length > 1 ? 'Hand ' + (activeHand + 1) + ': hit or stand.' : 'Hit or stand.');
    }
  }

  async function stand() {
    if (!canAct()) return;
    busy = true;
    updatePhaseUI();
    sfx('click');
    hands[activeHand].done = true;
    await sleep(180);
    await advance();
  }

  async function double() {
    if (!canAct() || hands[activeHand].cards.length !== 2 || bankroll < hands[activeHand].bet) return;
    ensureAudio();
    busy = true;
    var hand = hands[activeHand];
    bankroll -= hand.bet;
    hand.bet *= 2;
    hand.doubled = true;
    bet = totalWager();
    updateBankroll(true);
    updateBetUI();
    updatePhaseUI();
    setStatus('Double down.');
    sfx('chip');
    await dealToPlayer(activeHand);
    await sleep(260);
    hand.done = true;
    if (cardTotal(hand.cards).total > 21) {
      hand.result = 'bust';
      sfx('lose');
    }
    updateTotals();
    await sleep(480);
    await advance();
  }

  async function split() {
    if (!canAct()) return;
    var hand = hands[activeHand];
    if (hands.length > 1 || hand.cards.length !== 2 || hand.cards[0].rank !== hand.cards[1].rank || bankroll < hand.bet) return;
    ensureAudio();
    busy = true;
    sfx('chip');
    var moved = hand.cards.pop();
    var second = { cards: [moved], bet: hand.bet, done: false, doubled: false, fromSplit: true, blackjack: false, result: null };
    hand.fromSplit = true;
    hand.blackjack = false;
    hands.push(second);
    bankroll -= hand.bet;
    bet = totalWager();
    updateBankroll(true);
    updateBetUI();
    renderHands();
    setStatus('Splitting the pair…');
    await sleep(300);
    await dealToPlayer(0);
    await sleep(220);
    await dealToPlayer(1);
    await sleep(260);
    updateTotals();

    if (moved.rank === 'A') {
      hands[0].done = true;
      hands[1].done = true;
      await sleep(360);
      await dealerPlay();
      return;
    }

    hands.forEach(function (item) {
      if (cardTotal(item.cards).total > 21) { item.done = true; item.result = 'bust'; }
    });
    if (hands.every(function (item) { return item.done; })) {
      await sleep(320);
      await dealerPlay();
      return;
    }

    activeHand = hands.findIndex(function (item) { return !item.done; });
    busy = false;
    phase = 'player';
    updatePhaseUI();
    setStatus('Hand ' + (activeHand + 1) + ' to play.');
  }

  function totalWager() {
    return hands.reduce(function (sum, hand) { return sum + hand.bet; }, 0);
  }

  async function advance() {
    var next = hands.findIndex(function (hand) { return !hand.done; });
    if (next !== -1) {
      activeHand = next;
      busy = false;
      phase = 'player';
      updatePhaseUI();
      updateTotals();
      setStatus('Hand ' + (next + 1) + ' to play.');
      return;
    }
    await dealerPlay();
  }

  async function dealerPlay() {
    phase = 'dealer';
    busy = true;
    updatePhaseUI();
    setStatus('Dealer plays…');
    await revealHole();

    var allBust = hands.every(function (hand) { return cardTotal(hand.cards).total > 21; });
    if (!allBust) {
      while (cardTotal(dealer).total < 17) {
        await sleep(DRAW_MS);
        var card = draw();
        dealer.push(card);
        dealerCardsEl.appendChild(cardElement(card));
        sfx('card');
        updateDealerTotal(true);
      }
    }
    await sleep(420);
    settle();
  }

  function settle() {
    var dealerValue = cardTotal(dealer);
    var dealerNatural = dealer.length === 2 && dealerValue.total === 21;
    var blackjackWin = false;

    hands.forEach(function (hand) {
      hand.done = true;
      var value = cardTotal(hand.cards);
      if (value.total > 21) {
        hand.result = 'bust';
        return;
      }
      if (hand.blackjack && !hand.fromSplit) {
        if (dealerNatural) {
          bankroll += hand.bet;
          hand.result = 'push';
        } else {
          bankroll += hand.bet * 2.5;
          hand.result = 'blackjack';
          blackjackWin = true;
        }
        return;
      }
      if (dealerNatural) { hand.result = 'lose'; return; }
      if (dealerValue.total > 21) {
        bankroll += hand.bet * 2;
        hand.result = 'win';
        return;
      }
      if (value.total > dealerValue.total) {
        bankroll += hand.bet * 2;
        hand.result = 'win';
      } else if (value.total === dealerValue.total) {
        bankroll += hand.bet;
        hand.result = 'push';
      } else {
        hand.result = 'lose';
      }
    });

    var delta = bankroll - roundStartBankroll;
    updateBankroll(true);
    updateDealerTotal(true);
    updateTotals();
    phase = 'over';
    busy = false;
    updatePhaseUI();
    refreshHandResults();

    var label;
    var kind;
    if (blackjackWin && hands.length === 1) {
      label = 'BLACKJACK';
      kind = 'win';
      sfx('blackjack');
    } else if (delta > 0) {
      label = 'YOU WIN';
      kind = 'win';
      sfx('win');
    } else if (delta < 0) {
      label = hands.every(function (hand) { return hand.result === 'bust'; }) ? 'BUST' : 'DEALER WINS';
      kind = 'lose';
      sfx('lose');
    } else {
      label = 'PUSH';
      kind = 'push';
      sfx('push');
    }

    var detail;
    if (blackjackWin && hands.length === 1) detail = 'Paid 3 to 2 · net +' + money(delta).replace('+', '');
    else if (delta > 0) detail = 'Net +' + money(delta).replace('+', '');
    else if (delta < 0) detail = 'Net -' + money(-delta).replace('-', '');
    else detail = 'Bet returned';
    showResult(kind, label, detail);
    setStatus('New round?');
  }

  function refreshHandResults() {
    hands.forEach(function (hand, index) {
      var entry = handEls[index];
      if (!entry) return;
      entry.block.classList.toggle('win', hand.result === 'win' || hand.result === 'blackjack');
      entry.block.classList.toggle('lose', hand.result === 'lose' || hand.result === 'bust');
      entry.block.classList.toggle('push', hand.result === 'push');
      if (hands.length > 1) {
        entry.label.textContent = 'Hand ' + (index + 1) + ' · ' + cardTotal(hand.cards).total
          + (hand.result ? ' · ' + hand.result.toUpperCase() : '');
      }
    });
  }

  function nextRound() {
    if (phase !== 'over') return;
    hideResult();
    phase = 'betting';
    busy = false;
    dealer = [];
    dealerHoleEl = null;
    hands = [];
    handEls = [];
    activeHand = 0;
    dealerCardsEl.replaceChildren();
    playerHandsEl.replaceChildren();
    dealerTotalEl.textContent = '–';
    playerTotalEl.textContent = '–';
    totalClasses(dealerTotalEl, 0, false);
    totalClasses(playerTotalEl, 0, false);
    setBet(bankroll >= 5 ? Math.min(lastBet, bankroll) : 0);
    updatePhaseUI();
    if (bankroll < 5) setStatus('Out of chips. Reset to keep playing.');
    else setStatus(bet > 0 ? 'Bet ready. Deal when you are.' : 'Place your bet.');
  }

  function addChip(value, chip) {
    if (phase !== 'betting') return;
    ensureAudio();
    if (bet + value > bankroll) {
      setStatus('Not enough bankroll for that chip.');
      sfx('click');
      return;
    }
    bet += value;
    chip.classList.remove('pop');
    void chip.offsetWidth;
    chip.classList.add('pop');
    sfx('chip');
    updateBetUI();
    setStatus(bet > 0 ? 'Bet ' + money(bet) + '.' : 'Place your bet.');
  }

  chipButtons.forEach(function (chip) {
    chip.addEventListener('click', function () { addChip(Number(chip.dataset.value), chip); });
  });

  dealButton.addEventListener('click', beginRound);
  clearButton.addEventListener('click', function () {
    if (phase !== 'betting') return;
    bet = 0;
    updateBetUI();
    sfx('click');
    setStatus('Place your bet.');
  });
  resetButton.addEventListener('click', function () {
    bankroll = 500;
    updateBankroll(true);
    bet = 0;
    updateBetUI();
    setStatus('Bankroll reset to $500.');
    sfx('chip');
  });
  hitButton.addEventListener('click', hit);
  standButton.addEventListener('click', stand);
  doubleButton.addEventListener('click', double);
  splitButton.addEventListener('click', split);
  nextButton.addEventListener('click', nextRound);
  soundButton.addEventListener('click', function () {
    soundOn = !soundOn;
    saveSound();
    soundButton.setAttribute('aria-pressed', String(!soundOn));
    soundButton.setAttribute('aria-label', soundOn ? 'Mute sound' : 'Enable sound');
    if (soundOn) { ensureAudio(); sfx('chip'); }
  });

  document.addEventListener('keydown', function (event) {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    var key = event.key.toLowerCase();
    if (key === 'h') { event.preventDefault(); hit(); }
    else if (key === 's') { event.preventDefault(); stand(); }
    else if (key === 'd') { event.preventDefault(); double(); }
    else if (key === 'p') { event.preventDefault(); split(); }
    else if (key === 'n') { event.preventDefault(); nextRound(); }
    else if (key === ' ' || key === 'enter') {
      if (phase === 'betting') { event.preventDefault(); beginRound(); }
      else if (phase === 'over') { event.preventDefault(); nextRound(); }
    }
  });

  function init() {
    loadCardCache();
    buildShoe();
    bankrollEl.dataset.value = String(bankroll);
    bankrollEl.textContent = money(bankroll);
    betEl.textContent = money(0);
    soundButton.setAttribute('aria-pressed', String(!soundOn));
    soundButton.setAttribute('aria-label', soundOn ? 'Mute sound' : 'Enable sound');
    phase = 'betting';
    updatePhaseUI();
    setStatus('Place your bet.');
  }

  init();
})();
