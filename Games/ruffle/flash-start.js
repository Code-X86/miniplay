// Starts the page's Flash game (<body data-swf="game.swf">) full-window, and keeps keyboard focus on it.
(function () {
  'use strict';
  var box = document.getElementById('game');
  var swf = document.body.getAttribute('data-swf');
  if (typeof WebAssembly !== 'object' || !window.RufflePlayer || !window.RufflePlayer.newest) {
    document.getElementById('fallback').hidden = false;
    return;
  }
  var player = window.RufflePlayer.newest().createPlayer();
  player.id = 'player';
  player.tabIndex = 0;
  box.appendChild(player);
  var api = typeof player.ruffle === 'function' ? player.ruffle() : player;
  api.load({ url: swf, allowScriptAccess: false }).catch(function (e) {
    var f = document.getElementById('fallback');
    f.textContent = 'The game could not start: ' + (e && e.message ? e.message : e);
    f.hidden = false;
  });
  // Arrow keys and space must reach the game, not scroll the page around it.
  function focus() { try { player.focus({ preventScroll: true }); } catch (e) { /* not ready */ } }
  window.addEventListener('keydown', function (e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(e.key) !== -1) e.preventDefault();
  }, { passive: false });
  window.addEventListener('focus', focus);
  document.addEventListener('pointerdown', focus);
  setTimeout(focus, 300);
})();
