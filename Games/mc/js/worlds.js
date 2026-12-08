'use strict';
// ================= WORLD LIST =================
// Several saved worlds, each under its own localStorage key, with rename, delete, export and import. The single save
// from earlier versions keeps its original key and appears as "My World".
const WORLDS = (() => {
  const INDEX = 'bc_worlds', LEGACY = 'blockcraft2';
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
  const valid = w => !!w && typeof w === 'object' && typeof w.seed === 'number' && Number.isFinite(w.seed) && typeof (w.edits || {}) === 'object';

  function list() {
    let all = read(INDEX);
    if (!Array.isArray(all)) all = [];
    all = all.filter(e => e && typeof e.key === 'string' && localStorage.getItem(e.key) !== null);
    if (localStorage.getItem(LEGACY) !== null && !all.some(e => e.key === LEGACY)) all.push({ key: LEGACY, name: 'My World', played: 1 });
    return all.sort((a, b) => (b.played || 0) - (a.played || 0));
  }
  const store = all => { try { localStorage.setItem(INDEX, JSON.stringify(all)); } catch (e) {} };
  const freshKey = () => LEGACY + ':' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  const cleanName = (name, fallback) => String(name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 32) || fallback;
  const uniqueName = base => {
    const taken = new Set(list().map(e => e.name));
    let name = base, n = 2;
    while (taken.has(name)) name = base + ' ' + n++;
    return name;
  };

  let current = null;   // the entry being played
  function select(entry) { current = entry; saveKey = entry.key; }
  function create(name) { select({ key: freshKey(), name: uniqueName(cleanName(name, 'New World')), played: Date.now() }); }
  // called after every successful save
  function touch() {
    if (!current || current.key !== saveKey) return;
    current.played = Date.now(); current.mode = world.mode;
    const all = list().filter(e => e.key !== current.key);
    all.push(current); store(all);
  }
  function play(entry) {
    select(entry);
    UI.load(() => { loadSave(); startGame(); saveWorld(true); });
  }

  function exportWorld(entry) {
    const data = read(entry.key);
    if (!data) return alert('This world could not be read.');
    const blob = new Blob([JSON.stringify({ format: 'blockcraft-world', version: 1, name: entry.name, data })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = entry.name.replace(/[^\w\- ]+/g, '').trim().replace(/ +/g, '-') + '.blockcraft.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function importText(text) {
    let file; try { file = JSON.parse(text); } catch (e) { return 'That file is not a BlockCraft world.'; }
    if (!file || file.format !== 'blockcraft-world' || !valid(file.data)) return 'That file is not a BlockCraft world.';
    const entry = { key: freshKey(), name: uniqueName(cleanName(file.name, 'Imported World')), played: Date.now(), mode: file.data.mode };
    try { localStorage.setItem(entry.key, JSON.stringify(file.data)); } catch (e) { return 'Not enough browser storage for this world. Delete one and try again.'; }
    const all = list(); all.push(entry); store(all);
    return null;
  }

  function render() {
    const box = document.getElementById('worldlist');
    box.textContent = '';
    const all = list();
    if (!all.length) { const p = document.createElement('div'); p.className = 'wempty'; p.textContent = 'No saved worlds yet.'; box.appendChild(p); return; }
    for (const entry of all) {
      const row = document.createElement('div'); row.className = 'wrow';
      const info = document.createElement('div'); info.className = 'winfo';
      const name = document.createElement('b'); name.textContent = entry.name;
      const meta = document.createElement('span');
      meta.textContent = [entry.mode ? entry.mode[0].toUpperCase() + entry.mode.slice(1) : '', entry.played > 1 ? new Date(entry.played).toLocaleDateString() : ''].filter(Boolean).join(' · ');
      info.append(name, meta);
      row.appendChild(info);
      const button = (label, fn) => { const b = document.createElement('button'); b.className = 'tbtn'; b.textContent = label; b.onclick = fn; row.appendChild(b); };
      button('Play', () => play(entry));
      button('Rename', () => {
        const next = prompt('World name', entry.name);
        if (next === null) return;
        const others = list();
        const found = others.find(e => e.key === entry.key);
        found.name = cleanName(next, entry.name); store(others); render();
      });
      button('Export', () => exportWorld(entry));
      button('Delete', () => {
        if (!confirm('Delete "' + entry.name + '"? This cannot be undone.')) return;
        localStorage.removeItem(entry.key);
        store(list().filter(e => e.key !== entry.key));
        render();
      });
      box.appendChild(row);
    }
  }

  // ---------- menu wiring ----------
  hasSave = () => list().length > 0;
  $('continue').onclick = () => { const e = list()[0]; if (e) play(e); };
  $('newbtn').onclick = () => { showMenu('newworld'); $('seed').value = ''; $('worldname').value = uniqueName('New World'); };
  $('create').onclick = () => {
    const sv = $('seed').value.trim();
    const seed = sv ? (/^-?\d+$/.test(sv) ? parseInt(sv) : [...sv].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261) | 0) : (Math.random() * 1e9) | 0;
    const mode = $('mode').value;
    create($('worldname').value);
    UI.load(() => { newWorld(seed, mode); startGame(); saveWorld(true); });
  };
  $('worldsbtn').onclick = () => { showMenu('worlds'); render(); };
  $('worldsback').onclick = () => showMenu('title');
  $('worldimport').onclick = () => $('worldfile').click();
  $('worldfile').onchange = async () => {
    const f = $('worldfile').files[0];
    $('worldfile').value = '';
    if (!f) return;
    const problem = importText(await f.text());
    if (problem) alert(problem);
    render();
  };
  $('worldname').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); $('create').click(); } else if (e.key === 'Escape') { e.preventDefault(); showMenu('title'); } });
  addEventListener('keydown', e => { if (e.code === 'Escape' && activeMenu() === 'worlds') { e.preventDefault(); showMenu('title'); } });
  if (activeMenu() === 'title') showMenu('title');   // refresh the Continue button

  return { list, create, select, touch, play, render, importText };
})();
