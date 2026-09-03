// Renders the two game grids on the boot card: ROMs bundled under
// roms/ (from roms/library.js) and ROMs the visitor has uploaded
// (from rom-store.js). Both grids produce the same card, and clicking
// either one ends up in window.launchEmulator with a real File.
//
// Light DOM on purpose — the cards inherit emulator.css and the
// per-console accent that launch.js sets on :root, so a console swap
// re-tints the library for free.
(function () {
  'use strict';

  function escapeHtml(s) {
    return String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
    );
  }

  function formatSize(bytes) {
    if (!bytes) return '';
    const kb = bytes / 1024;
    return kb < 1024 ? `${Math.round(kb)} KB` : `${(kb / 1024).toFixed(1)} MB`;
  }

  function consoleTitle(id) {
    const cfg = (window.EMULATOR_CONSOLES || {})[id];
    return cfg ? cfg.title : id;
  }

  // Turn a manifest record into a File. Bundled ROMs ship uncompressed,
  // so this is a plain fetch of a same-origin path that findLibraryGame
  // has already validated against the manifest.
  async function fetchBundledRom(game) {
    const res = await fetch(game.file, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    const blob = await res.blob();
    const filename = game.file.split('/').pop();
    return new File([blob], filename, { type: 'application/octet-stream' });
  }

  function cardMarkup(opts) {
    const badge = opts.badge
      ? `<span class="game-card-badge">${escapeHtml(opts.badge)}</span>`
      : '';
    const meta = opts.meta ? `<span class="game-card-meta">${escapeHtml(opts.meta)}</span>` : '';
    const remove = opts.removable
      ? `<button class="game-card-remove" type="button" title="Remove from library"
           aria-label="Remove ${escapeHtml(opts.title)} from library">✕</button>`
      : '';
    return `
      <span class="game-card-emoji" aria-hidden="true">${opts.emoji || '🎮'}</span>
      <span class="game-card-body">
        <span class="game-card-title">${escapeHtml(opts.title)}</span>
        <span class="game-card-sub">${escapeHtml(opts.sub || '')}</span>
        <span class="game-card-foot">${badge}${meta}</span>
      </span>
      ${remove}
    `;
  }

  function makeCard(opts) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'game-card';
    card.innerHTML = cardMarkup(opts);
    card.addEventListener('click', (e) => {
      // The ✕ lives inside the card so it can sit in the corner; don't
      // let it double as "play this game".
      if (e.target.closest('.game-card-remove')) {
        e.preventDefault();
        e.stopPropagation();
        opts.onRemove && opts.onRemove(card);
        return;
      }
      opts.onPlay(card);
    });
    return card;
  }

  function setCardBusy(card, label) {
    card.classList.add('is-loading');
    card.disabled = true;
    const sub = card.querySelector('.game-card-sub');
    if (sub) sub.textContent = label;
  }

  // ---- bundled library ---------------------------------------------

  function renderBundled(container, consoleId) {
    const games = (window.getLibraryGames && window.getLibraryGames(consoleId)) || [];
    container.innerHTML = '';
    if (!games.length) return 0;

    games.forEach((game) => {
      const card = makeCard({
        emoji: game.emoji,
        title: game.title,
        sub: game.blurb,
        // On the picker view (no active console) the console is the useful
        // badge; inside a console the author is.
        badge: consoleId ? game.by : consoleTitle(game.console),
        meta: consoleId ? '' : game.by,
        onPlay: async (el) => {
          // From the picker there is no core selected yet, so hand the
          // choice to the console page via a deep link the manifest can
          // validate on the way back in.
          if (!consoleId) {
            window.location.search = `?console=${encodeURIComponent(
              game.console
            )}&game=${encodeURIComponent(game.file)}`;
            return;
          }
          setCardBusy(el, 'Loading…');
          try {
            const file = await fetchBundledRom(game);
            window.launchEmulator(file, file.name);
          } catch (err) {
            console.error('Failed to load bundled ROM', game.file, err);
            el.classList.remove('is-loading');
            el.disabled = false;
            const sub = el.querySelector('.game-card-sub');
            if (sub) sub.textContent = 'Failed to load — try again.';
          }
        }
      });
      container.appendChild(card);
    });
    return games.length;
  }

  // ---- uploaded library --------------------------------------------

  async function renderUploads(section, container, consoleId) {
    const records = window.RomStore ? await window.RomStore.list(consoleId) : [];
    container.innerHTML = '';
    // No uploads yet means no header either — an empty "Your uploads"
    // heading is just noise above the upload button.
    section.hidden = records.length === 0;
    if (!records.length) return 0;

    records.forEach((record) => {
      const card = makeCard({
        emoji: '💾',
        title: record.name.replace(/\.[^.]+$/, ''),
        sub: 'Uploaded by you',
        badge: consoleId ? '' : consoleTitle(record.console),
        meta: formatSize(record.size),
        removable: true,
        onPlay: (el) => {
          setCardBusy(el, 'Loading…');
          const file = window.RomStore.toFile(record);
          window.launchEmulator(file, file.name);
        },
        onRemove: async () => {
          await window.RomStore.remove(record.id);
          renderUploads(section, container, consoleId);
        }
      });
      container.appendChild(card);
    });
    return records.length;
  }

  window.GameLibrary = {
    renderBundled,
    renderUploads,
    fetchBundledRom
  };
})();
