// Minimal fetch helper for the Internet Archive ROM browser.
//
// internet-archive.js has always called `window.proxyService`, but
// nothing in this build ever defined it — so every "Browse ROM
// Collection" click failed with "Proxy service not available" before it
// touched the network. This supplies the two methods it calls.
//
// Despite the name there is no third-party proxy here: requests go
// straight to archive.org, which serves `Access-Control-Allow-Origin: *`
// on its download endpoints. The `skipDirect` option that the ROM
// browser passes for directory listings is accepted and ignored — with
// no proxy to fall back to, a direct request is the only route, and a
// clear CORS failure surfaced in the browser's error UI beats the
// unconditional failure this replaced.
//
// The bundled library under roms/ is the offline-proof path; this is
// best-effort on top of it.
(function () {
  'use strict';

  function withTimeout(timeout) {
    if (typeof AbortController === 'undefined' || !timeout) return { signal: undefined };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    return { signal: controller.signal, done: () => clearTimeout(timer) };
  }

  async function request(url, options) {
    const opts = options || {};
    const maxRetries = Number.isInteger(opts.maxRetries) ? opts.maxRetries : 0;
    let lastError;

    // Retries cover transient 5xx / network blips. A CORS rejection fails
    // the same way every time, so this settles quickly in that case too.
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const t = withTimeout(opts.timeout);
      try {
        const res = await fetch(url, {
          headers: opts.headers || {},
          signal: t.signal,
          redirect: 'follow'
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
        return res;
      } catch (err) {
        lastError = err;
      } finally {
        if (t.done) t.done();
      }
    }
    throw lastError || new Error(`Request failed: ${url}`);
  }

  window.proxyService = {
    // Directory listings — the ROM browser parses the HTML it returns.
    async fetchWithProxy(url, options) {
      const res = await request(url, options);
      return res.text();
    },

    // ROM downloads. Returns an ArrayBuffer; the caller wraps it in a
    // File so the libretro core sees the original filename.
    async fetchBinaryWithProxy(url, options) {
      const res = await request(url, options);
      return res.arrayBuffer();
    }
  };
})();
