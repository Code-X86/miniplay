'use strict';

/* Mini Play: renders the catalog in games.js, filters it, and plays games in an
   iframe. No network calls, no accounts. State stays in localStorage. */
(function () {
  var games = Array.isArray(window.MINIPLAY_GAMES) ? window.MINIPLAY_GAMES.slice() : [];
  var config = window.MINIPLAY_CONFIG || {};

  var STORE_FAV = 'miniplay.favorites.v1';
  var STORE_THEME = 'miniplay.theme.v1';
  var CATEGORY_LABELS = {
    action: 'Action', arcade: 'Arcade', board: 'Board', card: 'Card',
    idle: 'Idle', music: 'Music', platformer: 'Platformer', puzzle: 'Puzzle',
    racing: 'Racing', sandbox: 'Sandbox', sports: 'Sports', strategy: 'Strategy', tool: 'Tools',
  };
  var CATEGORY_ORDER = ['action', 'arcade', 'platformer', 'puzzle', 'strategy', 'card', 'board', 'racing', 'sports', 'idle', 'sandbox', 'tool'];

  // Games made by MiniPlay, by catalog id.
  var MINIPLAY_MADE = new Set([
    'airframe', 'backrooms', 'blockcraft', 'breakout', 'mem-chimp', 'color-recall', 'counterfeit-tycoon', 'counterfeit-tycoon-2', 'cursed-clash',
    'grid-recall', 'mem-numbers', 'mem-pairs', 'plinko', 'pong', 'roulette-clicker', 'mem-sequence', 'shardwalk', 'snake', 'space-invaders',
    'space-waves', 'tic-tac-toe', 'tower-defense',
  ]);

  // Games that can be played by touch, by catalog id. Phones are offered only these.
  var TOUCH_GAMES = new Set([
    '2048', 'airframe', 'backrooms', '404-rally', 'bejeweled', 'blackjack', 'boxel-rebound', 'breakout', 'chess', 'chrome-dino', 'color-recall',
    'connect-four', 'cookie-clicker', 'counterfeit-tycoon', 'counterfeit-tycoon-2', 'doom', 'flappy-bird', 'freecell', 'go',
    'graveyard-shift', 'grid-recall', 'hearts', 'hexgl', 'hextris', 'hole-io', 'librecorsa', 'mahjong-solitaire',
    'mem-chimp', 'mem-numbers', 'mem-pairs', 'mem-sequence', 'mem-words', 'minesweeper', 'missile-command', 'mp3-player',
    'nonogram', 'pacman', 'pacman-3d', 'paint', 'paper-io', 'particle-clicker', 'periodic-speller', 'plants-vs-zombies',
    'plinko', 'poker', 'pong', 'pyramid-solitaire', 'roulette-clicker', 'sgt-puzzles', 'skifree', 'solitaire', 'spades', 'stolen-sword', 'sudoku',
    'tic-tac-toe', 'tower-defense', 'typing-test', 'wordle',
  ]);

  // The class is set in the page head so the phone layout applies before first paint.
  var phone = document.documentElement.classList.contains('is-phone');
  var needsComputer = [];
  if (phone) {
    needsComputer = games.filter(function (game) { return !TOUCH_GAMES.has(game.id); });
    games = games.filter(function (game) { return TOUCH_GAMES.has(game.id); });
  }

  var grid = document.getElementById('grid');
  var count = document.getElementById('count');
  var empty = document.getElementById('empty');
  var search = document.getElementById('search');
  var categories = document.getElementById('categories');
  var viewAll = document.getElementById('viewAll');
  var viewMade = document.getElementById('viewMade');
  var viewFavorites = document.getElementById('viewFavorites');
  var themeToggle = document.getElementById('themeToggle');
  var player = document.getElementById('player');
  var playerTitle = document.getElementById('playerTitle');
  var stage = document.getElementById('stage');
  var closeButton = document.getElementById('closeButton');
  var reloadButton = document.getElementById('reloadButton');
  var newTabButton = document.getElementById('newTabButton');
  var fullButton = document.getElementById('fullButton');

  var heavyBase = resolveHeavyBase();
  var favorites = loadFavorites();
  var view = 'all';
  var category = 'all';
  var currentGame = null;
  var lastFocus = null;
  var frame = null;

  function resolveHeavyBase() {
    var value = typeof config.heavyBase === 'string' ? config.heavyBase.trim() : '';
    if (!value) {
      var host = location.hostname;
      var local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
      value = local ? '/miniplay-heavy/' : 'https://code-x86.github.io/mini-play-heavy/';
    }
    if (value.charAt(value.length - 1) !== '/') value += '/';
    return value;
  }

  function loadFavorites() {
    try {
      var list = JSON.parse(localStorage.getItem(STORE_FAV) || '[]');
      if (!Array.isArray(list)) return new Set();
      var ids = new Set(games.map(function (game) { return game.id; }));
      return new Set(list.filter(function (id) { return ids.has(id); }));
    } catch (error) {
      return new Set();
    }
  }

  function saveFavorites() {
    try { localStorage.setItem(STORE_FAV, JSON.stringify(Array.from(favorites))); } catch (error) { /* private mode */ }
  }

  function urlFor(game) {
    var base = (game.heavy ? heavyBase : '') + (game.type === 'app' ? 'Apps/' : 'Games/') + game.dir + '/' + game.entry;
    if (game.cacheBust) base += (base.indexOf('?') === -1 ? '?' : '&') + game.cacheBust;
    return base;
  }

  function previewFor(game) {
    if (!game.preview) return null;
    return (game.heavy ? heavyBase : '') + game.preview;
  }

  function normalized(value) {
    return String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function categoriesFor(game) {
    return (game.categories || []).map(function (item) { return CATEGORY_LABELS[item] || item; }).join(' / ');
  }

  function firstLetters(title) {
    var words = String(title).replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  function icon(path, fill) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    if (fill) {
      svg.setAttribute('fill', 'currentColor');
    } else {
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.8');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
    }
    var shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    shape.setAttribute('d', path);
    svg.appendChild(shape);
    return svg;
  }

  var STAR = 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z';
  var PLAY = 'M8 5v14l11-7z';

  function buildCard(game) {
    var card = document.createElement('article');
    card.className = 'card';
    card.dataset.id = game.id;
    card.dataset.cats = (game.categories || []).join(' ');
    card.dataset.search = normalized([game.title, game.detail, (game.categories || []).join(' ')].join(' '));
    card.style.setProperty('--accent', game.accent || '#b8ff3d');

    var preview = document.createElement('button');
    preview.type = 'button';
    preview.className = 'preview';
    preview.setAttribute('aria-label', 'Play ' + game.title);
    preview.addEventListener('click', function () { openGame(game); });

    var monogram = document.createElement('span');
    monogram.className = 'monogram';
    monogram.textContent = firstLetters(game.title);
    preview.appendChild(monogram);

    var imageUrl = previewFor(game);
    if (imageUrl) {
      var image = document.createElement('img');
      image.src = imageUrl;
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.addEventListener('error', function () {
        image.remove();
        monogram.hidden = false;
      });
      monogram.hidden = true;
      preview.appendChild(image);
    }

    var hint = document.createElement('span');
    hint.className = 'play-hint';
    hint.appendChild(icon(PLAY, true));
    preview.appendChild(hint);

    var badge = null;
    if (game.type === 'app') {
      badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = 'App';
    } else if (MINIPLAY_MADE.has(game.id)) {
      badge = document.createElement('span');
      badge.className = 'badge badge-made';
      badge.textContent = 'MiniPlay';
    }

    var favorite = document.createElement('button');
    favorite.type = 'button';
    favorite.className = 'favorite';
    favorite.setAttribute('aria-label', 'Favorite ' + game.title);
    favorite.setAttribute('aria-pressed', String(favorites.has(game.id)));
    favorite.appendChild(icon(STAR));
    favorite.addEventListener('click', function (event) {
      event.stopPropagation();
      if (favorites.has(game.id)) favorites.delete(game.id);
      else favorites.add(game.id);
      favorite.setAttribute('aria-pressed', String(favorites.has(game.id)));
      saveFavorites();
      applyFilters();
    });

    var body = document.createElement('div');
    body.className = 'card-body';

    var title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = game.title;

    var detail = document.createElement('p');
    detail.className = 'card-detail';
    detail.textContent = game.detail || '';

    var meta = document.createElement('div');
    meta.className = 'card-meta';

    var cats = document.createElement('span');
    cats.className = 'card-cats';
    cats.textContent = categoriesFor(game);

    var play = document.createElement('button');
    play.type = 'button';
    play.className = 'card-play';
    play.appendChild(icon(PLAY, true));
    var playLabel = document.createElement('span');
    playLabel.textContent = 'Play';
    play.appendChild(playLabel);
    play.addEventListener('click', function () { openGame(game); });

    meta.appendChild(cats);
    meta.appendChild(play);
    body.appendChild(title);
    body.appendChild(detail);
    body.appendChild(meta);

    card.appendChild(preview);
    if (badge) card.appendChild(badge);
    card.appendChild(favorite);
    card.appendChild(body);
    return card;
  }

  function render() {
    if (!games.length) {
      empty.hidden = false;
      empty.textContent = 'The game list could not be loaded.';
      count.textContent = '';
      return;
    }
    var fragment = document.createDocumentFragment();
    games.forEach(function (game) { fragment.appendChild(buildCard(game)); });
    grid.appendChild(fragment);
    renderCategories();
    applyFilters();

    var wanted = new URLSearchParams(location.search).get('game');
    if (wanted) {
      var game = games.find(function (item) { return item.id === wanted; });
      if (game) openGame(game, false);
      else explainBlocked(wanted);
    }
  }

  // A shared link to a desktop-only game says why it did not open.
  function explainBlocked(id) {
    var game = needsComputer.find(function (item) { return item.id === id; });
    if (!game) return;
    var note = document.createElement('p');
    note.className = 'phone-note';
    note.setAttribute('role', 'status');
    note.textContent = game.title + ' needs a computer. These games work on a phone.';
    grid.parentNode.insertBefore(note, grid);
  }

  function renderCategories() {
    var used = new Set();
    games.forEach(function (game) {
      (game.categories || []).forEach(function (item) { used.add(item); });
    });
    var ordered = CATEGORY_ORDER.filter(function (item) { return used.has(item); });
    Array.from(used).forEach(function (item) {
      if (ordered.indexOf(item) === -1) ordered.push(item);
    });

    var all = document.createElement('button');
    all.type = 'button';
    all.className = 'chip is-active';
    all.dataset.category = 'all';
    all.setAttribute('aria-pressed', 'true');
    all.textContent = 'All';
    all.addEventListener('click', function () { setCategory('all'); });
    categories.appendChild(all);

    ordered.forEach(function (item) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.dataset.category = item;
      button.setAttribute('aria-pressed', 'false');
      button.textContent = CATEGORY_LABELS[item] || item;
      button.addEventListener('click', function () { setCategory(item); });
      categories.appendChild(button);
    });
  }

  function setCategory(next) {
    category = next;
    Array.prototype.forEach.call(categories.querySelectorAll('.chip'), function (chip) {
      var active = (chip.dataset.category || 'all') === category;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
    applyFilters();
  }

  function setView(next) {
    view = next;
    [['all', viewAll], ['made', viewMade], ['favorites', viewFavorites]].forEach(function (item) {
      var active = item[0] === view;
      item[1].classList.toggle('is-active', active);
      item[1].setAttribute('aria-pressed', String(active));
    });
    applyFilters();
  }

  function applyFilters() {
    var term = normalized(search.value);
    var cards = grid.querySelectorAll('.card');
    var shown = 0;
    Array.prototype.forEach.call(cards, function (card) {
      var id = card.dataset.id;
      var game = games.find(function (item) { return item.id === id; });
      if (!game) return;
      var ok = view === 'favorites' ? favorites.has(id) : view === 'made' ? MINIPLAY_MADE.has(id) : true;
      if (ok && category !== 'all') ok = (game.categories || []).indexOf(category) !== -1;
      if (ok && term) ok = card.dataset.search.indexOf(term) !== -1;
      card.hidden = !ok;
      if (ok) shown += 1;
    });

    var total = games.length;
    if (shown === total) count.textContent = total + (total === 1 ? ' game' : ' games');
    else count.textContent = shown + ' of ' + total + (total === 1 ? ' game' : ' games');

    if (shown === 0) {
      empty.hidden = false;
      if (view === 'favorites' && !favorites.size) {
        empty.textContent = 'No favorites yet. Tap the star on a game to keep it here.';
      } else if (term) {
        empty.textContent = 'No games match "' + search.value.trim() + '".';
      } else {
        empty.textContent = 'No games in this category.';
      }
    } else {
      empty.hidden = true;
    }
  }

  function setTheme(theme) {
    var light = theme === 'light';
    if (light) document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    themeToggle.setAttribute('aria-pressed', String(light));
    themeToggle.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
    try { localStorage.setItem(STORE_THEME, theme); } catch (error) { /* private mode */ }
  }

  function initialTheme() {
    try {
      var saved = localStorage.getItem(STORE_THEME);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch (error) { /* private mode */ }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }

  function openGame(game, push) {
    if (!game || !player || !stage) return;
    currentGame = game;
    playerTitle.textContent = game.title;
    stage.classList.remove('is-ready');
    if (frame) frame.remove();

    frame = document.createElement('iframe');
    frame.title = game.title;
    frame.setAttribute('allowfullscreen', '');
    frame.setAttribute('allow', 'fullscreen; autoplay; gamepad; clipboard-write; pointer-lock');
    frame.addEventListener('load', function () { stage.classList.add('is-ready'); });
    frame.src = urlFor(game);
    stage.appendChild(frame);

    lastFocus = document.activeElement;
    player.hidden = false;
    document.body.style.overflow = 'hidden';
    closeButton.focus();

    var query = '?game=' + encodeURIComponent(game.id);
    try {
      if (push === false) history.replaceState({ game: game.id }, '', query);
      else history.replaceState({ game: game.id }, '', query);
    } catch (error) { /* file:// */ }
  }

  function closeGame() {
    if (!player || player.hidden) return;
    if (frame) {
      frame.src = 'about:blank';
      frame.remove();
      frame = null;
    }
    player.hidden = true;
    document.body.style.overflow = '';
    currentGame = null;
    try { history.replaceState({}, '', location.pathname); } catch (error) { /* file:// */ }
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    else search.focus();
  }

  function isFullscreen() {
    return document.fullscreenElement === player || document.webkitFullscreenElement === player;
  }

  function toggleFullscreen() {
    try {
      if (isFullscreen()) {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } else if (player.requestFullscreen) {
        player.requestFullscreen();
      } else if (player.webkitRequestFullscreen) {
        player.webkitRequestFullscreen();
      }
    } catch (error) { /* browser refused */ }
  }

  function trapFocus(event) {
    if (event.key !== 'Tab' || player.hidden) return;
    var focusables = player.querySelectorAll('button, [href], iframe');
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* Events */
  themeToggle.addEventListener('click', function () {
    setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
  });
  viewAll.addEventListener('click', function () { setView('all'); });
  viewMade.addEventListener('click', function () { setView('made'); });
  viewFavorites.addEventListener('click', function () { setView('favorites'); });
  search.addEventListener('input', applyFilters);
  search.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      search.value = '';
      applyFilters();
      search.blur();
    }
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === '/' && player && !player.hidden) return;
    if (event.key === '/' && document.activeElement !== search && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
      event.preventDefault();
      search.focus();
    }
    if (event.key === 'Escape' && player && !player.hidden) {
      if (isFullscreen()) return;
      event.preventDefault();
      closeGame();
    }
    trapFocus(event);
  });
  closeButton.addEventListener('click', closeGame);
  reloadButton.addEventListener('click', function () {
    if (!currentGame) return;
    openGame(currentGame, false);
  });
  newTabButton.addEventListener('click', function () {
    if (!currentGame) return;
    window.open(urlFor(currentGame), '_blank', 'noopener');
  });
  fullButton.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', function () {
    fullButton.querySelector('span').textContent = isFullscreen() ? 'Exit full screen' : 'Full screen';
  });
  document.addEventListener('webkitfullscreenchange', function () {
    fullButton.querySelector('span').textContent = isFullscreen() ? 'Exit full screen' : 'Full screen';
  });

  setTheme(initialTheme());
  if (phone) document.getElementById('libraryTitle').textContent = 'Mobile games';
  render();
})();
