// Boot orchestrator for the unified /emulator/ shell.
//
// Reads `?console=` and either:
//   - specializes the static boot card (brand, file-accept, controls
//     help, identity accent CSS variables) for that console, OR
//   - swaps the static boot card out for a console picker so the
//     visitor can choose between NES / Sega / Game Boy / ...
//
// Either view also renders the game library: the ROMs bundled under
// roms/ (roms/library.js) plus anything the visitor has uploaded
// (rom-store.js, persisted in IndexedDB). ROMs can arrive three ways —
// the file picker, a drag-and-drop onto the boot screen, or a click on
// a library card — and all three funnel into `launchEmulator`.
//
// `?game=<manifest path>` boots a bundled ROM straight away, which is
// what the picker view's cards link to and what makes a specific game
// shareable by URL.
(function () {
  'use strict';

  const SHELL_LOADED_AT = Date.now();

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  function applyConsoleIdentity(cfg) {
    // Identity tokens live on :root so brand.css cascades pick them up
    // and the rom-browser shadow DOM inherits them automatically. One
    // source of truth per console — no per-page CSS overrides.
    const root = document.documentElement;
    root.style.setProperty('--accent-bright', cfg.accentHex);
    root.style.setProperty('--accent-bright-soft', hexToRgba(cfg.accentHex, 0.08));
    root.style.setProperty('--accent-bright-ring', hexToRgba(cfg.accentHex, 0.25));
    root.style.setProperty('--accent-gold', cfg.accentGoldHex);
    root.setAttribute('data-emulator-console', cfg.id);
  }

  function hexToRgba(hex, alpha) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex);
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    return `rgba(${(n >> 16) & 0xff}, ${(n >> 8) & 0xff}, ${n & 0xff}, ${alpha})`;
  }

  // Markup shared by both views: an "uploads" grid (hidden until there
  // is something in it) and a "bundled" grid. Both are filled in async
  // by game-library.js after the card is in the DOM.
  function libraryMarkup(bundledHeading) {
    return `
      <section class="lib-section" id="uploadsSection" hidden>
        <h3 class="lib-heading">💾 Your uploads</h3>
        <div class="game-grid" id="uploadsGrid"></div>
      </section>
      <section class="lib-section" id="bundledSection">
        <h3 class="lib-heading">${bundledHeading}</h3>
        <div class="game-grid" id="bundledGrid"></div>
      </section>
    `;
  }

  function renderBootCard(cfg) {
    const brand = document.getElementById('brand');
    const bootCard = document.getElementById('boot-card');
    if (!brand || !bootCard) return;

    brand.innerHTML = `
      <span class="brand-logo">${cfg.emoji}</span>
      <h1>
        ${cfg.title}
        <span class="sub">${cfg.subtitle}</span>
      </h1>
    `;

    const controlsRows = cfg.controls
      .map(
        (c) =>
          `<div class="key-row"><span>${escapeHtml(c.label)}</span><kbd>${escapeHtml(
            c.key
          )}</kbd></div>`
      )
      .join('');

    bootCard.innerHTML = `
      <h2>🕹️ Load a ROM to play</h2>
      <div class="btn-stack">
        <button class="btn btn-primary" id="loadRomBtn" type="button">
          <span>📁</span>
          <span>Upload a ROM (${escapeHtml(cfg.fileExtsLabel)})</span>
        </button>
        <p class="drop-hint">…or drag a ROM file anywhere onto this page.</p>
        <rom-browser console="${cfg.id}"></rom-browser>
      </div>
      ${libraryMarkup(`🎮 ${escapeHtml(cfg.title)} games included`)}
      <details class="controls-info">
        <summary>Keyboard Controls</summary>
        <div class="controls-grid">${controlsRows}</div>
      </details>
    `;

    const romInput = document.getElementById('romFileInput');
    if (romInput) romInput.setAttribute('accept', cfg.fileAccept);

    const loadBtn = document.getElementById('loadRomBtn');
    if (loadBtn && romInput) {
      loadBtn.addEventListener('click', () => romInput.click());
    }

    mountLibrary(cfg.id);
  }

  function renderPicker() {
    const brand = document.getElementById('brand');
    const bootCard = document.getElementById('boot-card');
    if (!brand || !bootCard) return;

    const enabled = window.getEnabledConsoles ? window.getEnabledConsoles() : [];

    // Built from the registry rather than hardcoded, so disabling a
    // console drops it from the strapline too.
    const strapline = enabled
      .map((cfg) => cfg.title)
      .concat('in your browser')
      .join(' · ');

    brand.innerHTML = `
      <span class="brand-logo">🎮</span>
      <h1>
        Retro Game Emulator
        <span class="sub">${escapeHtml(strapline)}</span>
      </h1>
    `;

    const tiles = enabled
      .map((cfg) => {
        return `
          <a class="picker-tile" href="?console=${encodeURIComponent(cfg.id)}" data-console="${
          cfg.id
        }">
            <span class="picker-emoji">${cfg.emoji}</span>
            <span class="picker-title">${escapeHtml(cfg.title)}</span>
            <span class="picker-sub">${escapeHtml(cfg.subtitle)}</span>
          </a>
        `;
      })
      .join('');

    bootCard.innerHTML = `
      <h2>🕹️ Pick a console</h2>
      <div class="picker-grid">${tiles}</div>
      <p class="picker-help">
        Free, browser-based emulators. No install, no ads. Pick a game below,
        or open a console to upload your own ROM.
      </p>
      ${libraryMarkup('🎮 Games included')}
    `;

    // No console is selected here, so cards deep-link into the right
    // console page rather than booting a core in place.
    mountLibrary(null);
  }

  // Fill both grids. `consoleId` null means the picker view, where the
  // grids span every console.
  function mountLibrary(consoleId) {
    const bootCard = document.getElementById('boot-card');
    const bundledSection = document.getElementById('bundledSection');
    const bundledGrid = document.getElementById('bundledGrid');
    const uploadsSection = document.getElementById('uploadsSection');
    const uploadsGrid = document.getElementById('uploadsGrid');
    if (!window.GameLibrary) return;

    if (bundledSection && bundledGrid) {
      const count = window.GameLibrary.renderBundled(bundledGrid, consoleId);
      bundledSection.hidden = count === 0;
    }
    if (uploadsSection && uploadsGrid) {
      window.GameLibrary.renderUploads(uploadsSection, uploadsGrid, consoleId);
    }
    // The card is sized for a single button column by default; widen it
    // once there is a grid inside so cards get two or three per row.
    if (bootCard) bootCard.classList.add('boot-card--wide');
  }

  // Re-read uploads after a new file is stored, so the card the visitor
  // just dropped is there when they exit the game and come back.
  function refreshUploads(consoleId) {
    const uploadsSection = document.getElementById('uploadsSection');
    const uploadsGrid = document.getElementById('uploadsGrid');
    if (uploadsSection && uploadsGrid && window.GameLibrary) {
      window.GameLibrary.renderUploads(uploadsSection, uploadsGrid, consoleId);
    }
  }

  // Common path for the file picker and drag-and-drop: persist, then boot.
  // The save is best-effort — a storage failure must not block the game.
  async function acceptUpload(file, cfg) {
    if (!file) return;
    if (window.RomStore && cfg) {
      await window.RomStore.save(cfg.id, file);
      refreshUploads(cfg.id);
    }
    window.launchEmulator(file, file.name);
  }

  // Drag-and-drop over the boot screen. The document-level dragover
  // handler is what stops the browser from navigating away to the file.
  function wireDragAndDrop(cfg) {
    const boot = document.getElementById('boot');
    if (!boot) return;
    let depth = 0;

    const hide = () => {
      depth = 0;
      boot.classList.remove('drag-active');
    };

    document.addEventListener('dragenter', (e) => {
      e.preventDefault();
      if (boot.classList.contains('hidden')) return;
      depth++;
      boot.classList.add('drag-active');
    });
    document.addEventListener('dragover', (e) => e.preventDefault());
    // dragleave fires for every child element crossed, so count enters
    // and leaves instead of hiding on the first one.
    document.addEventListener('dragleave', (e) => {
      e.preventDefault();
      depth--;
      if (depth <= 0) hide();
    });
    document.addEventListener('drop', (e) => {
      e.preventDefault();
      hide();
      if (boot.classList.contains('hidden')) return;
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      if (!cfg) {
        // On the picker there is no core to boot into. Guessing from the
        // extension would be wrong as often as right for .bin / .zip.
        alert('Pick a console first, then drop your ROM.');
        return;
      }
      acceptUpload(file, cfg);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
    );
  }

  // `?game=` deep link. Only manifest-listed paths resolve, so this can
  // never be pointed at an arbitrary URL, and the record has to belong
  // to the console that's actually booted.
  async function autoLoadFromQuery(cfg) {
    const requested = new URLSearchParams(window.location.search).get('game');
    if (!requested) return false;
    const game = window.findLibraryGame && window.findLibraryGame(requested);
    if (!game || game.console !== cfg.id) return false;
    try {
      const file = await window.GameLibrary.fetchBundledRom(game);
      window.launchEmulator(file, file.name);
      return true;
    } catch (err) {
      console.error('Failed to auto-load', requested, err);
      return false;
    }
  }

  ready(() => {
    const cfg = window.getEmulatorConsole && window.getEmulatorConsole();
    if (cfg) {
      applyConsoleIdentity(cfg);
      renderBootCard(cfg);
    } else {
      renderPicker();
    }

    wireDragAndDrop(cfg);

    const romInput = document.getElementById('romFileInput');
    if (romInput) {
      romInput.addEventListener('change', function () {
        const file = this.files && this.files[0];
        if (!file) return;
        // Reset so re-picking the same file fires `change` again.
        this.value = '';
        acceptUpload(file, cfg);
      });
    }

    if (cfg) autoLoadFromQuery(cfg);
  });

  // Public entry point: handed a File (preferred — keeps the filename
  // intact for the libretro zip sniffer) or an object URL string.
  // Sets the EJS_* globals based on the active console then injects
  // the EmulatorJS loader. Also emits a GA `<console>_rom_loaded`
  // event so we keep visibility into ROM loads after retiring the
  // old custom NES emulator.
  window.launchEmulator = function launchEmulator(romSource, romName) {
    const cfg = window.getEmulatorConsole && window.getEmulatorConsole();
    if (!cfg) {
      console.error('launchEmulator: no active console; bailing.');
      return;
    }

    const bootEl = document.getElementById('boot');
    const gameContainer = document.getElementById('game-container');
    if (bootEl) bootEl.classList.add('hidden');
    if (gameContainer) gameContainer.classList.add('visible');

    window.EJS_player = '#game';
    window.EJS_core = cfg.ejsCore;
    window.EJS_gameUrl = romSource;
    window.EJS_gameName =
      romName || (romSource && typeof romSource === 'object' && romSource.name) || '';
    window.EJS_pathtodata = 'https://cdn.emulatorjs.org/latest/data/';
    window.EJS_startOnLoaded = true;
    // EJS_color wants a string; pull from the computed accent so a
    // future identity tweak only has to touch consoles.js.
    window.EJS_color =
      getComputedStyle(document.documentElement).getPropertyValue('--accent-bright').trim() ||
      cfg.accentHex;
    window.EJS_defaultControls = 1;
    // Exit Emulation: by default EmulatorJS leaves the user staring at an
    // "EmulatorJS has exited" message because a WASM instance can't be
    // unloaded in place. Override the toolbar button to reload back to the
    // current ?console=<id> URL, which re-renders the boot card with the
    // library + upload button so they can pick another game. Drop any
    // `?game=` first, or the reload would boot straight back into the
    // game they just exited.
    window.EJS_Buttons = Object.assign({}, window.EJS_Buttons, {
      exitEmulation: {
        callback: () => {
          const url = new URL(window.location.href);
          url.searchParams.delete('game');
          window.location.replace(url.toString());
        }
      }
    });

    if (window.trackEvent) {
      const labelBase = (window.EJS_gameName || 'unknown').toString().slice(0, 80);
      const timeOnPage = Math.round((Date.now() - SHELL_LOADED_AT) / 1000);
      window.trackEvent(`${cfg.id}_rom_loaded`, 'Emulator', labelBase, timeOnPage);
    }

    const script = document.createElement('script');
    script.src = 'https://cdn.emulatorjs.org/latest/data/loader.js';
    document.body.appendChild(script);
  };
})();
