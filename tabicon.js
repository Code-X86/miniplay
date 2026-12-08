/* Dims the tab icon while the page is hidden or the window is not focused. */
(function () {
  'use strict';

  var link = document.querySelector('link[rel="icon"]');
  if (!link) return;

  var active = link.getAttribute('href');
  var idleDark = active.replace('favicon.svg', 'favicon-idle.svg');
  var idleLight = active.replace('favicon.svg', 'favicon-idle-light.svg');
  // Follows the light or dark appearance of the browser.
  var darkTheme = window.matchMedia('(prefers-color-scheme: dark)');

  function update() {
    // hasFocus() stays true while a game iframe inside the page holds focus.
    var next = !document.hidden && document.hasFocus() ? active : darkTheme.matches ? idleDark : idleLight;
    if (link.getAttribute('href') !== next) link.setAttribute('href', next);
  }

  // A blur is reported before focus has settled on its new target.
  function soon() { setTimeout(update, 0); }

  window.addEventListener('focus', soon);
  window.addEventListener('blur', soon);
  document.addEventListener('visibilitychange', update);
  if (darkTheme.addEventListener) darkTheme.addEventListener('change', update);
  // Leaving the window from inside an iframe sends this page no event.
  setInterval(update, 1000);
  update();
})();
