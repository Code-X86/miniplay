'use strict';
// Counterfeit Tycoon 2 — the hotbar: every tool you own in a numbered slot along the bottom of the map.
// Press 1-9 (0 is slot 10) or click a slot to take that tool out; pick the same one again to put it away.
// The mouse wheel over the hotbar cycles through it. Techniques show their recharge as a fill.

const HOTBAR_ICON = { purple: 'map/hp_orb_0', slash: 'map/tech_slash', teleport: 'map/tech_teleport', blue: 'map/tech_blue', red: 'map/tech_red', domain: 'map/tech_domain' };
const hotbarTools = () => (S && S.tools ? TOOL_ORDER.filter(t => S.tools[t]) : []);
function selectSlot(i) {
  const list = hotbarTools();
  if (i < 0 || i >= list.length) return;
  const t = list[i];
  S.tool = toolNow() === t ? null : t;
  hotbarRender(true);
}
function hotbarEl() {
  let el = document.getElementById('hotbar');
  if (el) return el;
  el = document.createElement('div'); el.id = 'hotbar'; el.hidden = true;
  $('mapWrap').appendChild(el);
  el.addEventListener('mousedown', e => { e.stopPropagation(); e.preventDefault(); });  // never walks or casts
  el.addEventListener('click', e => { const b = e.target.closest('[data-slot]'); if (b) selectSlot(Number(b.dataset.slot)); });
  return el;
}
let hotbarSig = '';
function hotbarRender(force) {
  const el = hotbarEl(), list = hotbarTools();
  const show = list.length > 0 && !$('mapView').hidden;
  el.hidden = !show;
  if (!show) return;
  const now = toolNow(), sig = `${list.join()}|${now}`;
  if (force || sig !== hotbarSig) {
    hotbarSig = sig;
    el.innerHTML = `<div class="hname">${now ? TOOLS[now].name : 'Hands'}</div>` + list.map((t, i) =>
      `<button class="hslot${now === t ? ' on' : ''}" data-slot="${i}" title="${TOOLS[t].name} (${i + 1})">` +
      `<span class="hn">${i < 10 ? (i + 1) % 10 : ''}</span><img src="assets/${HOTBAR_ICON[t] || `map/tool_${t}`}.png?v=${ASSET_V}" alt=""><span class="cd"></span></button>`).join('');
  }
  // sit on the bottom edge of the map, centred
  el.classList.toggle('many', list.length > 10);
  el.style.left = `${mcv.offsetLeft + mcv.offsetWidth / 2}px`;
  el.style.top = `${mcv.offsetTop + mcv.offsetHeight - el.offsetHeight - 8}px`;
  // anything with a recharge (Hollow Purple, the techniques) shows it as a fill draining out of the slot
  const cds = el.querySelectorAll('.cd');
  list.forEach((t, i) => {
    const T = TOOLS[t];
    if (!T.cdKey || !cds[i]) return;
    const left = Math.max(0, ((S.cd && S.cd[T.cdKey]) || 0) - S.time);
    cds[i].style.height = `${Math.min(100, left / T.cd * 100)}%`;
  });
}
setInterval(() => { if (S) hotbarRender(false); }, 120);
window.addEventListener('keydown', e => {
  const t = e.target;
  if (!S || $('mapView').hidden || e.repeat || (t && t.closest && t.closest('textarea, input, select'))) return;
  if (talkOpen || battle || (typeof chatOpen !== 'undefined' && chatOpen)) return;
  const m = /^Digit(\d)$/.exec(e.code) || /^Numpad(\d)$/.exec(e.code);
  if (!m) return;
  const n = Number(m[1]);
  selectSlot(n === 0 ? 9 : n - 1);
});
// scroll over the hotbar to cycle through it
document.addEventListener('wheel', e => {
  const el = document.getElementById('hotbar');
  if (!el || el.hidden || !e.target.closest || !e.target.closest('#hotbar')) return;
  e.preventDefault();
  const list = hotbarTools(), i = list.indexOf(toolNow()), n = list.length;
  S.tool = list[((i < 0 ? (e.deltaY > 0 ? -1 : 0) : i) + (e.deltaY > 0 ? 1 : -1) + n) % n];
  hotbarRender(true);
}, { passive: false });
