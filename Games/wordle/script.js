// Wordle game engine.
//
// Two modes off one board:
//   daily     - everyone gets the same word, derived from the date. The
//               in-progress game is saved, so a reload (or closing the
//               OS window) resumes rather than restarts, and only daily
//               results count towards stats and streaks.
//   unlimited - a fresh random word whenever you finish one. Nothing is
//               recorded; it is practice.
//
// The answer is never written to the console or the DOM until the game
// is over. It is client-side JavaScript so a determined player can
// always dig it out, but it should not be sitting in the log.
(function () {
  'use strict';

  const WORD_LENGTH = 5;
  const MAX_ATTEMPTS = 6;

  // Day 1 of the daily sequence. Local midnight, so the puzzle rolls
  // over at the player's midnight rather than UTC's.
  const EPOCH = new Date(2026, 0, 1);

  const STORAGE = {
    stats: 'wordle.stats',
    daily: 'wordle.daily',
    settings: 'wordle.settings'
  };

  const WORDS = window.WORDLE_WORDS || { answers: [], allowed: new Set() };

  // ---- storage ------------------------------------------------------
  // localStorage throws in some embedded/private contexts. Every read
  // falls back to a default and every write is best-effort: losing
  // stats is annoying, failing to start the game is not acceptable.

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* storage unavailable — play on without persistence */
    }
  }

  function clear(key) {
    try {
      localStorage.removeItem(key);
    } catch (err) {
      /* ignore */
    }
  }

  // ---- settings -----------------------------------------------------

  const settings = Object.assign(
    { unlimited: false, hardMode: false, highContrast: false, lightTheme: false },
    load(STORAGE.settings, {})
  );

  function applySettings() {
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.lightTheme ? 'light' : 'dark');
    root.setAttribute('data-contrast', settings.highContrast ? 'high' : 'normal');
    save(STORAGE.settings, settings);
  }

  // ---- stats --------------------------------------------------------

  const defaultStats = {
    played: 0,
    wins: 0,
    currentStreak: 0,
    maxStreak: 0,
    // Index i = games won on guess i+1.
    dist: [0, 0, 0, 0, 0, 0],
    lastDay: null
  };

  let stats = Object.assign({}, defaultStats, load(STORAGE.stats, {}));
  // A corrupted or older `dist` would break the chart; rebuild it.
  if (!Array.isArray(stats.dist) || stats.dist.length !== MAX_ATTEMPTS) {
    stats.dist = defaultStats.dist.slice();
  }

  // ---- day / answer selection ---------------------------------------

  function midnight(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function dayNumber() {
    const diff = midnight(new Date()) - EPOCH;
    return Math.floor(diff / 86400000);
  }

  function answerForDay(day) {
    // Modulo wraps after ~6.3 years of daily play, restarting the cycle.
    const n = WORDS.answers.length;
    return WORDS.answers[((day % n) + n) % n];
  }

  function randomAnswer() {
    return WORDS.answers[Math.floor(Math.random() * WORDS.answers.length)];
  }

  // ---- game state ---------------------------------------------------

  const state = {
    answer: '',
    day: null,
    guesses: [],
    current: '',
    status: 'playing', // 'playing' | 'won' | 'lost'
    busy: false // true while the reveal animation runs
  };

  const els = {};

  function cacheEls() {
    [
      'board', 'keyboard', 'toaster', 'modeBadge',
      'helpBtn', 'statsBtn', 'settingsBtn',
      'helpModal', 'statsModal', 'settingsModal',
      'statRow', 'dist', 'statsFooter', 'countdown', 'shareBtn',
      'toggleUnlimited', 'toggleHard', 'toggleContrast', 'toggleLight'
    ].forEach((id) => {
      els[id] = document.getElementById(id);
    });
  }

  // ---- board --------------------------------------------------------

  function buildBoard() {
    els.board.innerHTML = '';
    for (let r = 0; r < MAX_ATTEMPTS; r++) {
      const row = document.createElement('div');
      row.className = 'row';
      row.setAttribute('role', 'row');
      for (let c = 0; c < WORD_LENGTH; c++) {
        const tile = document.createElement('div');
        tile.className = 'tile';
        tile.setAttribute('role', 'gridcell');
        row.appendChild(tile);
      }
      els.board.appendChild(row);
    }
  }

  function rowEl(i) {
    return els.board.children[i];
  }

  function tileEl(r, c) {
    return rowEl(r).children[c];
  }

  // Score a guess against the answer. Two passes so repeated letters are
  // not over-marked: greens claim their letter first, then yellows draw
  // from whatever is left.
  function score(guess, answer) {
    const result = new Array(WORD_LENGTH).fill('absent');
    const counts = {};

    for (const ch of answer) counts[ch] = (counts[ch] || 0) + 1;

    for (let i = 0; i < WORD_LENGTH; i++) {
      if (guess[i] === answer[i]) {
        result[i] = 'correct';
        counts[guess[i]]--;
      }
    }

    for (let i = 0; i < WORD_LENGTH; i++) {
      if (result[i] === 'correct') continue;
      const ch = guess[i];
      if (counts[ch] > 0) {
        result[i] = 'present';
        counts[ch]--;
      }
    }

    return result;
  }

  // Paint a row with no animation — used when restoring a saved game.
  function paintRow(r, guess, marks) {
    for (let i = 0; i < WORD_LENGTH; i++) {
      const tile = tileEl(r, i);
      tile.textContent = guess[i];
      tile.classList.add('revealed', marks[i]);
    }
  }

  // Add a class, remove it after `ms`.
  //
  // Deliberately timer-based rather than listening for `animationend`.
  // That event never fires when the animation does not actually run —
  // `prefers-reduced-motion` sets `animation: none`, and background
  // tabs can skip it too — which would leave a tile stuck mid-flip and
  // the reveal promise unresolved, wedging the game against any further
  // guesses. Timers fire either way; the class work is what matters and
  // the animation is decoration on top.
  function flash(el, cls, ms) {
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  }

  // Animation timings, mirrored from styles.css.
  const FLIP_MS = 250; // one half-turn
  const FLIP_STEP = 300; // stagger between adjacent tiles

  // Paint a row with the flip animation, resolving when it finishes so
  // the caller can sequence the win/lose message after it.
  function revealRow(r, guess, marks) {
    return new Promise((resolve) => {
      for (let i = 0; i < WORD_LENGTH; i++) {
        const tile = tileEl(r, i);
        const start = i * FLIP_STEP;
        // Turn the tile edge-on...
        setTimeout(() => flash(tile, 'flip-in', FLIP_MS), start);
        // ...swap the colour while it is hidden, then turn it back.
        setTimeout(() => {
          tile.classList.add('revealed', marks[i]);
          flash(tile, 'flip-out', FLIP_MS);
        }, start + FLIP_MS);
      }
      setTimeout(resolve, (WORD_LENGTH - 1) * FLIP_STEP + FLIP_MS * 2);
    });
  }

  function bounceRow(r) {
    for (let i = 0; i < WORD_LENGTH; i++) {
      setTimeout(() => flash(tileEl(r, i), 'bounce', 900), i * 100);
    }
  }

  // ---- keyboard -----------------------------------------------------

  const KB_ROWS = [
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['SPACER', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'SPACER'],
    ['ENTER', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'BACK']
  ];

  function buildKeyboard() {
    els.keyboard.innerHTML = '';
    KB_ROWS.forEach((keys) => {
      const row = document.createElement('div');
      row.className = 'kb-row';
      keys.forEach((k) => {
        if (k === 'SPACER') {
          const s = document.createElement('div');
          s.className = 'kb-spacer';
          row.appendChild(s);
          return;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'key' + (k === 'ENTER' || k === 'BACK' ? ' wide' : '');
        btn.textContent = k === 'BACK' ? '⌫' : k;
        btn.dataset.key = k;
        btn.setAttribute('aria-label', k === 'BACK' ? 'Backspace' : k);
        row.appendChild(btn);
      });
      els.keyboard.appendChild(row);
    });
  }

  // Only ever upgrade a key's colour: absent < present < correct. A
  // letter shown green in guess 1 must not drop to grey in guess 3.
  const RANK = { absent: 1, present: 2, correct: 3 };

  function paintKeyboard() {
    const best = {};
    state.guesses.forEach((guess) => {
      const marks = score(guess, state.answer);
      for (let i = 0; i < WORD_LENGTH; i++) {
        const ch = guess[i];
        if (!best[ch] || RANK[marks[i]] > RANK[best[ch]]) best[ch] = marks[i];
      }
    });

    els.keyboard.querySelectorAll('.key').forEach((btn) => {
      const k = btn.dataset.key;
      btn.classList.remove('correct', 'present', 'absent');
      if (best[k]) btn.classList.add(best[k]);
    });
  }

  // ---- toasts -------------------------------------------------------

  function toast(text, duration) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    els.toaster.appendChild(el);
    // Same reasoning as flash(): a transitionend that never fires would
    // leave toasts stacking up forever, so the removal is on a timer.
    setTimeout(() => {
      el.classList.add('fading');
      setTimeout(() => el.remove(), 300);
    }, duration || 1400);
  }

  // ---- input --------------------------------------------------------

  function addLetter(ch) {
    if (state.status !== 'playing' || state.busy) return;
    if (state.current.length >= WORD_LENGTH) return;
    const tile = tileEl(state.guesses.length, state.current.length);
    tile.textContent = ch;
    tile.classList.add('filled');
    state.current += ch;
  }

  function removeLetter() {
    if (state.status !== 'playing' || state.busy) return;
    if (!state.current.length) return;
    state.current = state.current.slice(0, -1);
    const tile = tileEl(state.guesses.length, state.current.length);
    tile.textContent = '';
    tile.classList.remove('filled');
  }

  function rejectRow(message) {
    flash(rowEl(state.guesses.length), 'shake', 550);
    toast(message);
  }

  // Hard mode: every green must stay put and every yellow must reappear
  // somewhere. Checked against the accumulated hints from all prior
  // guesses, not just the last one.
  function hardModeError(guess) {
    const required = {}; // letter -> how many times it must appear
    const fixed = {}; // position -> letter

    state.guesses.forEach((prev) => {
      const marks = score(prev, state.answer);
      const seen = {};
      for (let i = 0; i < WORD_LENGTH; i++) {
        if (marks[i] === 'correct') {
          fixed[i] = prev[i];
          seen[prev[i]] = (seen[prev[i]] || 0) + 1;
        } else if (marks[i] === 'present') {
          seen[prev[i]] = (seen[prev[i]] || 0) + 1;
        }
      }
      Object.keys(seen).forEach((ch) => {
        required[ch] = Math.max(required[ch] || 0, seen[ch]);
      });
    });

    const ordinals = ['1st', '2nd', '3rd', '4th', '5th'];
    for (const pos of Object.keys(fixed)) {
      if (guess[pos] !== fixed[pos]) {
        return `${ordinals[pos]} letter must be ${fixed[pos].toUpperCase()}`;
      }
    }

    const have = {};
    for (const ch of guess) have[ch] = (have[ch] || 0) + 1;
    for (const ch of Object.keys(required)) {
      if ((have[ch] || 0) < required[ch]) {
        return `Guess must contain ${ch.toUpperCase()}`;
      }
    }

    return null;
  }

  async function submitGuess() {
    if (state.status !== 'playing' || state.busy) return;

    const guess = state.current;
    if (guess.length < WORD_LENGTH) {
      rejectRow('Not enough letters');
      return;
    }
    if (!WORDS.allowed.has(guess)) {
      rejectRow('Not in word list');
      return;
    }
    if (settings.hardMode) {
      const err = hardModeError(guess);
      if (err) {
        rejectRow(err);
        return;
      }
    }

    const rowIndex = state.guesses.length;
    const marks = score(guess, state.answer);

    state.busy = true;
    state.guesses.push(guess);
    state.current = '';

    await revealRow(rowIndex, guess, marks);
    paintKeyboard();

    if (guess === state.answer) {
      state.status = 'won';
    } else if (state.guesses.length >= MAX_ATTEMPTS) {
      state.status = 'lost';
    }

    state.busy = false;
    persistGame();

    if (state.status === 'won') {
      const praise = ['Genius', 'Magnificent', 'Impressive', 'Splendid', 'Great', 'Phew'];
      toast(praise[rowIndex]);
      bounceRow(rowIndex);
      finishGame();
    } else if (state.status === 'lost') {
      toast(state.answer.toUpperCase(), 3000);
      finishGame();
    }
  }

  function finishGame() {
    if (!settings.unlimited) {
      recordResult();
      // Let the bounce/toast play before the stats sheet covers it.
      setTimeout(() => openModal(els.statsModal), 2200);
    } else {
      // Practice mode just deals a new word.
      setTimeout(newUnlimitedGame, 2400);
    }
  }

  // ---- persistence --------------------------------------------------

  function persistGame() {
    if (settings.unlimited) return;
    save(STORAGE.daily, {
      day: state.day,
      guesses: state.guesses,
      status: state.status
    });
  }

  function recordResult() {
    // One result per day. Without this guard, reopening a finished
    // puzzle would inflate the counts.
    if (stats.lastDay === state.day) return;

    stats.played++;
    if (state.status === 'won') {
      stats.wins++;
      stats.dist[state.guesses.length - 1]++;
      // The streak continues only if yesterday was also played.
      stats.currentStreak = stats.lastDay === state.day - 1 ? stats.currentStreak + 1 : 1;
      stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);
    } else {
      stats.currentStreak = 0;
    }
    stats.lastDay = state.day;
    save(STORAGE.stats, stats);
  }

  // ---- stats UI -----------------------------------------------------

  function renderStats() {
    const winPct = stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;
    const cells = [
      { value: stats.played, label: 'Played' },
      { value: winPct, label: 'Win %' },
      { value: stats.currentStreak, label: 'Current streak' },
      { value: stats.maxStreak, label: 'Max streak' }
    ];
    els.statRow.innerHTML = cells
      .map(
        (c) =>
          `<div class="stat"><div class="stat-value">${c.value}</div>` +
          `<div class="stat-label">${c.label}</div></div>`
      )
      .join('');

    const max = Math.max(1, ...stats.dist);
    // Highlight the bar for the game just won, so the sheet shows where
    // this result landed.
    const currentRow =
      !settings.unlimited && state.status === 'won' ? state.guesses.length : -1;

    els.dist.innerHTML = stats.dist
      .map((count, i) => {
        const pct = Math.max(7, Math.round((count / max) * 100));
        const cls = i + 1 === currentRow ? 'dist-bar current' : 'dist-bar';
        return (
          `<div class="dist-row"><span class="dist-label">${i + 1}</span>` +
          `<div class="${cls}" style="width:${pct}%">${count}</div></div>`
        );
      })
      .join('');

    const finished = state.status !== 'playing';
    els.statsFooter.hidden = settings.unlimited || !finished;
    if (!els.statsFooter.hidden) startCountdown();
  }

  let countdownTimer = null;

  function startCountdown() {
    stopCountdown();
    const tick = () => {
      const now = new Date();
      const next = midnight(now);
      next.setDate(next.getDate() + 1);
      let left = Math.max(0, Math.floor((next - now) / 1000));
      const h = String(Math.floor(left / 3600)).padStart(2, '0');
      const m = String(Math.floor((left % 3600) / 60)).padStart(2, '0');
      const s = String(left % 60).padStart(2, '0');
      els.countdown.textContent = `${h}:${m}:${s}`;
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  }

  function stopCountdown() {
    if (countdownTimer) clearInterval(countdownTimer);
    countdownTimer = null;
  }

  // ---- share --------------------------------------------------------

  function shareText() {
    const glyphs = settings.highContrast
      ? { correct: '🟧', present: '🟦', absent: '⬛' }
      : { correct: '🟩', present: '🟨', absent: '⬛' };

    const rows = state.guesses
      .map((g) =>
        score(g, state.answer)
          .map((m) => glyphs[m])
          .join('')
      )
      .join('\n');

    const tries = state.status === 'won' ? state.guesses.length : 'X';
    const hard = settings.hardMode ? '*' : '';
    return `Wordle ${state.day} ${tries}/${MAX_ATTEMPTS}${hard}\n\n${rows}`;
  }

  // Last resort: drop the text into a selectable box under the button
  // so it can be copied by hand. Running inside the OS iframe, both the
  // async clipboard and execCommand can be refused, and "Could not
  // copy" with no text to copy is a dead end.
  function showShareFallback(text) {
    let box = document.getElementById('shareFallback');
    if (!box) {
      box = document.createElement('textarea');
      box.id = 'shareFallback';
      box.className = 'share-fallback';
      box.setAttribute('readonly', '');
      box.setAttribute('aria-label', 'Your result — copy this text');
      els.statsFooter.insertAdjacentElement('afterend', box);
    }
    box.value = text;
    box.hidden = false;
    box.focus();
    box.select();
    toast('Copy your result below', 2200);
  }

  async function shareResult() {
    const text = shareText();

    // Native share sheet where the platform has one.
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        // A dismissed sheet is not a failure — do not fall through to
        // the clipboard and claim we copied something.
        if (err && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      toast('Copied to clipboard');
      return;
    } catch (err) {
      /* clipboard blocked (no permission, or not a secure context) */
    }

    // execCommand is deprecated but still works in some contexts the
    // async clipboard API refuses.
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) {
        toast('Copied to clipboard');
        return;
      }
    } catch (err) {
      /* fall through */
    }

    showShareFallback(text);
  }

  // ---- modals -------------------------------------------------------

  function openModal(modal) {
    if (modal === els.statsModal) renderStats();
    modal.hidden = false;
  }

  function closeModal(modal) {
    modal.hidden = true;
    if (modal === els.statsModal) stopCountdown();
  }

  function closeAllModals() {
    [els.helpModal, els.statsModal, els.settingsModal].forEach(closeModal);
  }

  // ---- game setup ---------------------------------------------------

  function startDailyGame() {
    state.day = dayNumber();
    state.answer = answerForDay(state.day);
    state.guesses = [];
    state.current = '';
    state.status = 'playing';

    const saved = load(STORAGE.daily, null);
    if (saved && saved.day === state.day && Array.isArray(saved.guesses)) {
      // Drop anything that is no longer a legal guess, so a word-list
      // change can never wedge a saved game.
      state.guesses = saved.guesses
        .filter((g) => typeof g === 'string' && WORDS.allowed.has(g))
        .slice(0, MAX_ATTEMPTS);
      state.status = saved.status === 'won' || saved.status === 'lost' ? saved.status : 'playing';
    } else if (saved) {
      clear(STORAGE.daily);
    }

    buildBoard();
    state.guesses.forEach((g, i) => paintRow(i, g, score(g, state.answer)));
    paintKeyboard();

    els.modeBadge.textContent = `Daily #${state.day}`;

    // Reopen the results for an already-finished puzzle rather than
    // leaving a dead board with no explanation.
    if (state.status !== 'playing') setTimeout(() => openModal(els.statsModal), 300);
  }

  function newUnlimitedGame() {
    state.day = null;
    state.answer = randomAnswer();
    state.guesses = [];
    state.current = '';
    state.status = 'playing';
    buildBoard();
    paintKeyboard();
    els.modeBadge.textContent = 'Unlimited';
  }

  function startGame() {
    closeAllModals();
    if (settings.unlimited) newUnlimitedGame();
    else startDailyGame();
  }

  // ---- wiring -------------------------------------------------------

  function handleKey(key) {
    if (key === 'ENTER') submitGuess();
    else if (key === 'BACK') removeLetter();
    else if (/^[a-z]$/.test(key)) addLetter(key);
  }

  function bindSwitch(btn, get, set, canChange) {
    const sync = () => btn.setAttribute('aria-checked', String(!!get()));
    btn.addEventListener('click', () => {
      if (canChange && !canChange()) return;
      set(!get());
      sync();
    });
    sync();
    return sync;
  }

  function init() {
    cacheEls();
    applySettings();
    buildKeyboard();
    startGame();

    // On-screen keyboard.
    els.keyboard.addEventListener('click', (e) => {
      const btn = e.target.closest('.key');
      if (btn) handleKey(btn.dataset.key);
    });

    // Physical keyboard.
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Escape') {
        closeAllModals();
        return;
      }
      // Typing behind an open modal would be invisible, so swallow it.
      const modalOpen = [els.helpModal, els.statsModal, els.settingsModal].some((m) => !m.hidden);
      if (modalOpen) return;

      if (e.key === 'Enter') handleKey('ENTER');
      else if (e.key === 'Backspace') handleKey('BACK');
      else if (/^[a-zA-Z]$/.test(e.key)) handleKey(e.key.toLowerCase());
      else return;

      e.preventDefault();
    });

    els.helpBtn.addEventListener('click', () => openModal(els.helpModal));
    els.statsBtn.addEventListener('click', () => openModal(els.statsModal));
    els.settingsBtn.addEventListener('click', () => openModal(els.settingsModal));
    els.shareBtn.addEventListener('click', shareResult);

    // Backdrop click and the ✕ both close.
    [els.helpModal, els.statsModal, els.settingsModal].forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal || e.target.closest('[data-close]')) closeModal(modal);
      });
    });

    const syncHard = bindSwitch(
      els.toggleHard,
      () => settings.hardMode,
      (v) => {
        settings.hardMode = v;
        applySettings();
      },
      () => {
        // Turning hard mode ON mid-game would retroactively invalidate
        // guesses already made. Turning it off is always allowed.
        if (!settings.hardMode && state.guesses.length && state.status === 'playing') {
          toast('Hard mode can only be changed at the start');
          return false;
        }
        return true;
      }
    );

    bindSwitch(
      els.toggleUnlimited,
      () => settings.unlimited,
      (v) => {
        settings.unlimited = v;
        applySettings();
        startGame();
        syncHard();
      }
    );

    bindSwitch(
      els.toggleContrast,
      () => settings.highContrast,
      (v) => {
        settings.highContrast = v;
        applySettings();
      }
    );

    bindSwitch(
      els.toggleLight,
      () => settings.lightTheme,
      (v) => {
        settings.lightTheme = v;
        applySettings();
      }
    );

    // First-time visitors get the rules rather than a blank grid.
    if (!load(STORAGE.stats, null) && !load(STORAGE.daily, null)) {
      openModal(els.helpModal);
    }

    // Left open across local midnight: roll to the new puzzle.
    setInterval(() => {
      if (!settings.unlimited && state.day !== null && dayNumber() !== state.day) startGame();
    }, 60000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
