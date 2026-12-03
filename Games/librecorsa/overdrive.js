'use strict';

/* Fictional 2x overdrive for LibreCorsa. Press O (or tap the badge) to toggle.
   The physics patch checks window.__LC_OVERDRIVE. */
(function () {
  var active = false;
  var badge;
  var vignette;

  function build() {
    var style = document.createElement('style');
    style.textContent = [
      '#lc-overdrive-badge{position:fixed;left:18px;bottom:74px;z-index:2147483647;display:flex;align-items:center;gap:10px;',
      'padding:9px 13px;border:1px solid rgba(255,255,255,.18);border-radius:999px;background:rgba(8,9,13,.78);',
      'color:#8E96AA;font:700 10px/1.2 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.12em;',
      'text-transform:uppercase;cursor:pointer;user-select:none;backdrop-filter:blur(12px);transition:all .2s ease;',
      'box-shadow:0 8px 24px rgba(0,0,0,.45)}',
      '#lc-overdrive-badge:hover{border-color:rgba(255,42,60,.55);color:#F5F7FA}',
      '#lc-overdrive-badge .dot{width:7px;height:7px;border-radius:50%;background:#3C4454;transition:all .2s ease}',
      '#lc-overdrive-badge.on{border-color:rgba(255,42,60,.72);background:rgba(42,4,8,.9);color:#FF6B78;',
      'box-shadow:0 0 28px rgba(255,42,60,.28),0 8px 24px rgba(0,0,0,.45)}',
      '#lc-overdrive-badge.on .dot{background:#FF2A3C;box-shadow:0 0 10px #FF2A3C}',
      '#lc-overdrive-badge kbd{font:inherit;color:inherit;border:1px solid currentColor;border-radius:4px;padding:1px 4px;opacity:.65}',
      '#lc-overdrive-vignette{position:fixed;inset:0;z-index:2147483646;pointer-events:none;opacity:0;transition:opacity .25s ease;',
      'box-shadow:inset 0 0 140px rgba(255,20,45,.45);background:radial-gradient(ellipse at center,transparent 58%,rgba(255,10,30,.13))}',
      '#lc-overdrive-vignette.on{opacity:1}',
      '@media(max-width:640px){#lc-overdrive-badge{left:10px;bottom:62px;padding:8px 10px;font-size:9px}}'
    ].join('');
    document.head.appendChild(style);

    vignette = document.createElement('div');
    vignette.id = 'lc-overdrive-vignette';
    document.body.appendChild(vignette);

    badge = document.createElement('button');
    badge.id = 'lc-overdrive-badge';
    badge.type = 'button';
    badge.title = 'Toggle 2x overdrive (O)';
    badge.innerHTML = '<span class="dot"></span><span>Overdrive ×2</span><kbd>O</kbd>';
    badge.addEventListener('click', toggle);
    document.body.appendChild(badge);
  }

  function paint() {
    if (!badge) return;
    badge.classList.toggle('on', active);
    vignette.classList.toggle('on', active);
    badge.setAttribute('aria-pressed', String(active));
  }

  function set(value) {
    active = !!value;
    window.__LC_OVERDRIVE = active;
    paint();
  }

  function toggle() {
    set(!active);
  }

  document.addEventListener('keydown', function (event) {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code !== 'KeyO' && event.key !== 'o' && event.key !== 'O') return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    event.preventDefault();
    event.stopPropagation();
    toggle();
  }, true);

  window.__LC_SET_OVERDRIVE = set;

  if (document.body) build();
  else document.addEventListener('DOMContentLoaded', build, { once: true });
})();
