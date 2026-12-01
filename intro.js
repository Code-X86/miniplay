'use strict';

/* Short opening animation. It plays once per tab session, is skipped for
   deep-linked games and reduced-motion visitors, and any click or key clears it. */
(function () {
  var intro = document.getElementById('intro');
  var root = document.documentElement;
  if (!intro) return;

  var STORE = 'miniplay.intro.v1';
  var finished = false;

  function remember() {
    try { sessionStorage.setItem(STORE, '1'); } catch (error) { /* private mode */ }
  }

  if (root.classList.contains('no-intro')) {
    intro.remove();
    return;
  }

  root.classList.add('intro-lock');

  function finish() {
    if (finished) return;
    finished = true;
    remember();
    root.classList.remove('intro-lock');
    intro.classList.add('is-done');
    window.setTimeout(function () {
      if (intro.parentNode) intro.remove();
    }, 600);
  }

  intro.addEventListener('click', finish);
  intro.addEventListener('touchend', finish, { passive: true });
  window.setTimeout(finish, 1150);

  window.addEventListener('keydown', function (event) {
    if (finished) return;
    if (event.key === 'Escape' || event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      finish();
    }
  });
})();
