'use strict';

/* Theme toggle for the credits page. Kept separate from app.js because this
   page has no game list. */
(function () {
  var KEY = 'miniplay.theme.v1';
  var root = document.documentElement;
  var toggle = document.getElementById('themeToggle');
  if (!toggle) return;

  function read() {
    try {
      var saved = localStorage.getItem(KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch (error) { /* private mode */ }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }

  function apply(theme) {
    var light = theme === 'light';
    if (light) root.setAttribute('data-theme', 'light');
    else root.removeAttribute('data-theme');
    toggle.setAttribute('aria-pressed', String(light));
    toggle.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
    try { localStorage.setItem(KEY, theme); } catch (error) { /* private mode */ }
  }

  toggle.addEventListener('click', function () {
    apply(root.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
  });
  apply(read());
})();
