'use strict';
// Off-thread chunk meshing (Options > Graphics > Optimizations). Loads the block tables (data.js) and the shared meshing
// core (meshcore.js), then turns gathered chunk volumes into vertex arrays. Any failure is reported so the page falls back
// to meshing on the main thread.
self.onmessage = e => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      self.TILE = m.TILE; self.ATLAS_N = m.ATLAS_N; self.CS = m.CS; self.CH = m.CH;
      self.tileUV = t => [(t % self.ATLAS_N) / self.ATLAS_N, 1 - (Math.floor(t / self.ATLAS_N) + 1) / self.ATLAS_N];
      importScripts('data.js' + self.location.search, 'meshcore.js' + self.location.search);
      if (B.length !== m.nB) throw new Error('block table mismatch ' + B.length + ' vs ' + m.nB);
      self.postMessage({ type: 'ready' });
      return;
    }
    if (m.type === 'mesh') {
      const r = meshCore(m.inp), tr = [r.secA.buffer, r.secW.buffer];
      for (const L of [r.o, r.w]) if (L) for (const k of ['p', 'u', 'l', 'm', 'v', 'r', 'i']) if (L[k]) tr.push(L[k].buffer);
      self.postMessage({ type: 'done', id: m.id, r }, tr);
    }
  } catch (err) {
    self.postMessage({ type: 'err', msg: String(err && err.stack || err) });
  }
};
