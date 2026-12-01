'use strict';
// LAN multiplayer client. Needs the page to be opened through `node server.js` (browsers can't scan a network by themselves).
// Syncs: other players (avatars + name tags + held item + sneak/hurt/death/eating), block edits (+ break/place effects),
// chat, time of day, paintings, chest/furnace contents, PvP, explosions and skeleton arrows.
// World simulation: the server names one player (the lowest id) the world *authority*. It alone runs mob spawning/AI,
// the weather state machine + lightning and furnace smelting, and streams mob snapshots (10 Hz), weather and furnace
// updates; everyone else (followers) shows interpolated proxy mobs and forwards their hits on them to the authority.
// Dropped items are server-arbitrated: every drop gets an id from the server, pickup is granted to the first 'take'.
const NET = (() => {
  let ws = null, connected = false, applying = false, myId = 0, serverName = '';
  let outEdits = [], flushT = null, sendAcc = 0, listT = null;
  let retryN = 0, retryT = null, knownP = new Map();
  const remote = new Map();
  let authId = 0, shared = false, wasFollower = false, nidN = 0, mobT = 0, wxT = 0, wxSent = '', wxGot = false, furnT = 0, contT = null;
  const furnSig = new Map();
  const curDim = () => (typeof currentDim === 'number' ? currentDim : 0);
  const isMP = () => connected && !!world && !!world.mp;
  // shared = the server speaks the world-simulation protocol (authority, server items). An older server.js doesn't:
  // then everybody simulates locally and items stay local, exactly like before (nothing gets lost in the void).
  const isShared = () => isMP() && shared;
  const isAuth = () => isShared() && authId === myId;
  const isFollower = () => isShared() && authId !== myId;
  const att = (x, y, z, r = 24) => Math.max(0, 1 - Math.hypot(x - player.pos.x, y - player.pos.y, z - player.pos.z) / r);
  const MOB_TYPES = Object.keys(MOBS);
  const r2 = v => Math.round(v * 100) / 100;
  const httpMode = location.protocol === 'http:' || location.protocol === 'https:';
  // Played on the website (Mini Play): there is one server, reached through the site itself.
  // Its address is never shown and there is no LAN scan or direct connect.
  const SITE = location.protocol === 'https:' && /\/miniplay\//i.test(location.pathname);
  let siteServer = 'main';
  const where = (host, port) => (SITE ? 'the Mini Play server' : `${host}:${port}`);

  // ---------- UI panel ----------
  const panel = document.createElement('div');
  panel.id = 'lanpanel';
  panel.style.cssText = 'position:fixed;inset:0;display:none;flex-direction:column;align-items:center;justify-content:safe center;overflow-y:auto;padding:16px;box-sizing:border-box;z-index:60;background:rgba(0,0,0,.6);color:#fff;font-family:inherit;text-align:center';
  panel.innerHTML = `
    <h2 style="font-size:30px;margin:0 0 14px;text-shadow:3px 3px #000">LAN Multiplayer</h2>
    <div id="lanstatus" style="max-width:min(560px,92vw);color:#ddd;font-size:14px;line-height:1.5;margin-bottom:12px;background:rgba(0,0,0,.35);padding:8px 12px;border-radius:4px;text-shadow:1px 1px #000"></div>
    <div id="lanlist" style="width:min(560px,92vw);max-height:46vh;overflow-y:auto;background:rgba(0,0,0,.45);border:2px solid #555;padding:6px;text-align:left"></div>
    <div style="margin-top:12px;display:flex;gap:8px;justify-content:center;align-items:center;flex-wrap:wrap;width:min(560px,92vw)">
      <input id="landirect" placeholder="Direct connect: 192.168.1.20:8080" style="flex:1;min-width:200px;background:#000;color:#fff;border:2px solid #a0a0a0;padding:9px;font:15px 'Courier New',monospace">
      <button class="btn" id="landirectbtn" style="width:auto;padding:9px 22px;margin:0">Join</button>
    </div>
    <div style="margin-top:12px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
      <button class="btn" id="lanrefresh" style="width:auto;min-width:150px;margin:0" title="Look for servers again">&#10227; Refresh</button>
      <button class="btn" id="lanback" style="width:auto;min-width:150px;margin:0">Back</button>
    </div>`;
  document.body.appendChild(panel);
  const $n = id => document.getElementById(id);
  $n('landirect').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') $n('landirectbtn').click(); });
  $n('landirectbtn').onclick = () => {
    const v = $n('landirect').value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!v) return;
    const [host, port] = v.split(':'); join(host, +port || 8080);
  };
  $n('lanback').onclick = () => closePanel();
  $n('lanrefresh').onclick = () => { if (panel.style.display === 'flex' && httpMode) poll(true); };
  if (SITE) { $n('landirect').parentElement.style.display = 'none'; panel.querySelector('h2').textContent = 'Multiplayer'; }
  // title-screen button
  const nb = null; // Offline build: no Multiplayer button (it needs the site's server).
  if (nb) {
    const b = document.createElement('button'); b.className = 'btn'; b.id = 'lanbtn'; b.textContent = SITE ? 'Multiplayer' : 'LAN Multiplayer';
    nb.insertAdjacentElement('afterend', b); b.onclick = openPanel;
  }

  function setStatus(t) { $n('lanstatus').innerHTML = t; }
  function openPanel() {
    panel.style.display = 'flex'; document.getElementById('title').style.visibility = 'hidden';
    if (!httpMode) {
      setStatus('To find games on your network, start the LAN server:<br><b style="color:#ff5">node server.js</b><br>in the game folder, then open the address it prints (e.g. <b>http://localhost:8080</b>). Other PCs open <b>http://YOUR-IP:8080</b>.<br><br>You can still direct-connect to a server below.');
      $n('lanlist').innerHTML = '<div style="color:#888;padding:8px">No discovery while opened as a file.</div>';
      return;
    }
    setStatus('Searching your network for BlockCraft worlds…');
    emptyTries = 0; poll(true);
  }
  function closePanel() { panel.style.display = 'none'; document.getElementById('title').style.visibility = ''; clearTimeout(listT); clearInterval(countT); }
  // Look for servers; nothing found: try again after half a second, then every 5 s (with a countdown).
  // Found some: keep the list fresh every 5 s. The Refresh button looks right away.
  let emptyTries = 0, countT = null, polling = false;
  async function poll(manual) {
    clearTimeout(listT); clearInterval(countT);
    if (polling) return;
    polling = true;
    const btn = $n('lanrefresh'); btn.disabled = true; btn.textContent = '⟳ Looking…';
    let n = 0;
    try { n = await refresh(); } catch (e) { n = 0; }
    polling = false; btn.disabled = false; btn.textContent = '⟳ Refresh';
    if (panel.style.display !== 'flex') return;
    if (manual && n) emptyTries = 0;
    const wait = n ? 5000 : (emptyTries++ === 0 ? 500 : 5000);
    if (!n && wait >= 1000) {
      const base = $n('lanstatus').innerHTML.replace(/<br><span class="lanretry">.*$/, '');
      let left = Math.round(wait / 1000);
      const show = () => { $n('lanstatus').innerHTML = base + `<br><span class="lanretry" style="color:#ff5">Retrying in ${left}…</span>`; };
      show(); countT = setInterval(() => { if (--left > 0) show(); else clearInterval(countT); }, 1000);
    }
    listT = setTimeout(() => poll(false), wait);
  }
  async function refresh() {
    let list = [];
    if (SITE) {
      let s = null;
      try { s = await (await fetch('/api/mc/status', { cache: 'no-store' })).json(); } catch (e) {}
      list = s && Array.isArray(s.servers) ? s.servers.filter(x => x.online).map(x => ({ id: x.id, name: x.name, players: x.players, mode: x.mode + (x.login ? ' · 🔒 free account needed (austin-code.com/account)' : ''), login: !!x.login, self: true })) : [];
      if (!list.length) { setStatus(s ? 'No Mini Play servers are online right now.' : 'Could not reach Mini Play.'); $n('lanlist').innerHTML = '<div style="color:#888;padding:8px">No servers yet…</div>'; return 0; }
    } else
    try { list = await (await fetch('/api/servers', { cache: 'no-store' })).json(); } catch (e) {
      setStatus('Could not reach the LAN server that served this page. Is <b>node server.js</b> still running?'); return 0;
    }
    setStatus(SITE ? `${list.length} Mini Play server${list.length === 1 ? '' : 's'} online. Pick one: everyone on a server shares its world, chat and time.` : `Found ${list.length} world${list.length === 1 ? '' : 's'} on your network. Everyone joined to the same world shares blocks, chat and time.`);
    const box = $n('lanlist'); box.innerHTML = '';
    for (const s of list) {
      const row = document.createElement('div');
      row.className = 'lanrow'; row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px;border-bottom:1px solid rgba(255,255,255,.1)';
      const esc = t => String(t == null ? '' : t).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c]);
      row.innerHTML = `<div><div style="font-size:16px">${esc(s.name)}${s.self === true && !SITE ? ' <span style="color:#5f5">(this server)</span>' : ''}</div>
        <div style="font-size:12px;color:#aaa">${SITE ? '' : esc(s.host) + ':' + esc(s.port | 0) + ' · '}${esc(s.players | 0)} online · ${esc(s.mode)}</div></div>`;
      const b = document.createElement('button'); b.className = 'btn'; b.style.cssText = 'width:auto;padding:8px 16px;margin:0'; b.textContent = 'Join';
      b.onclick = () => { siteServer = String(s.id || 'main'); join(s.self === true ? location.hostname : String(s.host), s.port | 0); };
      row.appendChild(b); box.appendChild(row);
    }
    return list.length;
  }

  // ---------- connection ----------
  function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
  function join(host, port, rejoin) {
    clearTimeout(retryT); if (!rejoin) retryN = 0;
    if (!rejoin) setStatus(`Connecting to ${where(host, port)}…`);
    const old = ws; ws = null; connected = false;
    try { if (old) { old.onclose = old.onmessage = old.onerror = null; old.close(); } } catch (e) {}
    let welcomed = false;
    let sock;
    try { sock = ws = new WebSocket(SITE ? `wss://${location.host}/api/mc/ws?s=${encodeURIComponent(siteServer)}` : `ws://${host}:${port}/ws`); } catch (e) { setStatus(`<span style="color:#f55">Invalid address: ${where(host, port)}</span>`); return; }
    ws.onopen = () => send({ t: 'hello', name: playerName });
    ws.onerror = () => { if (ws !== sock) return; if (!welcomed && !rejoin) setStatus(SITE ? `<span style="color:#f55">Couldn't connect to the Mini Play server.</span> This world needs an account: create one free at <b>austin-code.com/account</b> (username + password or Google, it takes a minute), sign in there, then come back and press Join. Already signed in? The server may be full or restarting; try again in a minute.` : `<span style="color:#f55">Couldn't connect to ${host}:${port}.</span> Check the address and that the server is running (and allowed through the firewall).`); };
    ws.onclose = () => {
      if (ws !== sock) return;
      const was = connected || rejoin; connected = false; ws = null;
      clearRemote();
      // lost the server mid-game: keep playing locally and retry a few times before giving up
      if (was && typeof playing !== 'undefined' && playing && world && world.mp && retryN < 5) {
        retryN++; if (retryN === 1) chat('§cConnection lost, reconnecting...');
        retryT = setTimeout(() => { if (world && world.mp && playing) join(host, port, true); }, 1500 * retryN);
        return;
      }
      if (was && typeof playing !== 'undefined' && playing) {
        saveWorldOff(); stopGame(); showMenu('title');
        if (typeof UIX !== 'undefined') UIX.toast('Disconnected from the LAN world', '✖');
      } else if (!welcomed && panel.style.display === 'flex' && !/Couldn't/.test($n('lanstatus').innerHTML)) setStatus(`<span style="color:#f55">Connection to ${where(host, port)} closed.</span>`);
    };
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'welcome') { welcomed = true; onWelcome(m); } else handle(m);
    };
  }
  function onWelcome(m) {
    offload = !!m.offload; oldIds.clear(); lastSnap = [];
    if (typeof m.motd === 'string' && m.motd) setTimeout(() => chat('§b' + m.motd.slice(0, 120)), 300);
    if (typeof devUnlocked !== 'undefined' && devUnlocked) setTimeout(() => send({ t: 'devmode', code: 'rubberduck' }), 0);
    isMod = !!m.mod; if (typeof m.you === 'string' && m.you && m.you !== playerName) { playerName = m.you; chat('§eA moderator set your name to ' + m.you + '.'); }
    myId = m.id; serverName = m.name; connected = true; retryN = 0; authId = m.auth | 0; shared = 'auth' in m; wxGot = false; furnSig.clear();
    if (world && world.mp && typeof playing !== 'undefined' && playing && world.seed === m.seed) { resync(m); return; }
    closePanel();
    world = { seed: m.seed, mode: m.mode, edits: m.edits || {}, dims: dimsFrom(m.dimEdits), containers: sanitizeConts(m.containers), paintings: Array.isArray(m.paintings) ? m.paintings.filter(okPainting) : [], player: null, time: m.time, mobs: [], items: [], mp: true };
    knownP = new Map(world.paintings.map(d => [pkey(d), d]));
    SEED = world.seed;
    const go = () => {
      if (!connected) { // socket closed while the loading screen was up: don't start a dead MP session
        world = null;
        if (typeof showMenu === 'function') showMenu('title');
        if (typeof UIX !== 'undefined') UIX.toast('Lost connection to the LAN world', '✖');
        return;
      }
      startGame();
      time = m.time;
      wasFollower = isFollower();
      spawnItems(m.items); if (m.wx) onWx(m.wx);
      chat(`§aConnected to ${serverName}`);
      for (const p of m.players || []) upsert(p);
      if (m.players?.length) chat('§7Online: ' + m.players.map(p => p.name).join(', '));
    };
    if (typeof UI !== 'undefined' && UI.load) UI.load(go); else go();
  }
  // reconnected to the same world while still playing: re-apply server state without restarting
  function resync(m) {
    time = m.time;
    const list = [];
    for (const k in m.edits || {}) { const [cx, cz] = k.split(',').map(Number), e = m.edits[k]; for (const i in e) { const n = +i; list.push([cx * 16 + (n & 15), n >> 8, cz * 16 + ((n >> 4) & 15), e[i]]); } }
    applyRemote(list);
    for (const d in m.dimEdits || {}) { const e = m.dimEdits[d], l2 = []; for (const k in e) { const [cx, cz] = k.split(',').map(Number); for (const i in e[k]) { const n = +i; l2.push([cx * 16 + (n & 15), n >> 8, cz * 16 + ((n >> 4) & 15), e[k][i], +d]); } } applyRemote(l2); }
    for (const e of [...droppedItems]) if (e.nid) killItem(e);
    spawnItems(m.items); if (m.wx) onWx(m.wx);
    world.containers = Object.assign(world.containers || {}, sanitizeConts(m.containers));
    world.paintings = Array.isArray(m.paintings) ? m.paintings.filter(okPainting) : [];
    knownP = new Map(world.paintings.map(d => [pkey(d), d]));
    if (typeof DECOR !== 'undefined') DECOR.rebuildAll();
    for (const p of m.players || []) upsert(p);
    chat('§aReconnected to ' + serverName);
  }
  function saveWorldOff() { if (world) world.mp = true; }
  function disconnect() { clearTimeout(retryT); retryN = 99; if (ws) { connected = false; try { ws.close(); } catch (e) {} ws = null; } clearRemote(); }

  function handle(m) {
    switch (m.t) {
      case 'p': upsert(m); break;
      case 'join': chat(`§e${m.name} joined the game`); upsert({ id: m.id, name: m.name }); break;
      case 'leave': chat(`§e${m.name} left the game`); removeRemote(m.id); break;
      case 'chat': chat(`<${m.name}> ${m.text}`); break;
      case 'time': if (m.force || Math.abs(((m.time - time + 1.5) % 1) - 0.5) > 0.004) time = m.time; break;
      case 'askwx': if (isAuth() && typeof setWeather === 'function') setWeather(m.s); break;
      case 'blocks': applyRemote(m.e); break;
      case 'chunk': applyRemote(m.e); break; // a chunk's changes, sent as it comes into range
      case 'far': if (remote.has(m.id)) removeRemote(m.id); break; // walked out of range
      case 'paint': onPaint(m); break;
      case 'cont': onCont(m); break;
      case 'auth': authId = m.id | 0; break; // update() promotes/demotes the local mobs
      case 'mobs': onMobs(m); break;
      case 'mev': onMobEvent(m); break;
      case 'wx': onWx(m); break;
      case 'bolt': if (world && world.mp && Number.isFinite(m.x) && Number.isFinite(m.z)) _spawnBolt(camera.position, m.x, m.z, m.seed | 0, m.gy); break;
      case 'fx': onFx(m); break;
      case 'wmode': if ((m.mode === 'survival' || m.mode === 'creative') && world) { world.mode = m.mode; if (typeof setGameMode === 'function') setGameMode(m.mode); } break;
      case 'mode': case 'snapreq': case 'snapok': case 'snapreject': case 'blockdeny': case 'pos': onGuard(m); break;
      case 'kicked': kickedOut = true; showKickScreen(m.reason, m.mins); break;
      case 'sys': if (typeof m.text === 'string') chat(m.text.slice(0, 200)); break;
      case 'renamed': if (typeof m.name === 'string') { playerName = m.name.slice(0, 16); chat('§eA moderator renamed you to ' + playerName + '.'); } break;
      case 'rename': if (remote.has(m.id)) removeRemote(m.id); break; // comes back with the new name tag on its next move
      case 'tpto': if (playing && [m.x, m.y, m.z].every(Number.isFinite)) { player.pos.set(m.x, m.y, m.z); player.vel.set(0, 0, 0); chat('§eTeleported by ' + String(m.by || 'a moderator').slice(0, 16) + '.'); } break;
      case 'hurt': if (playing && world && world.mp && Number.isFinite(m.dmg)) hurtPlayer(m.dmg, Number.isFinite(m.x) ? m.x : undefined, Number.isFinite(m.z) ? m.z : undefined, m.src); break;
      case 'hitmob': { const mob = isAuth() && mobs.find(o => o.nid === m.nid && !o.remote); if (mob) damageMob(mob, m.dmg, m.x, m.z, true); break; }
      case 'drop': spawnItems([m]); break;
      case 'itemgone': { const e = droppedItems.find(o => o.nid === m.iid); if (e) killItem(e); break; }
      case 'give': onGive(m); break;
    }
  }
  // world edits of another dimension (1 nether, 2 end) live in world.dims[d].edits
  function dimsFrom(de) {
    const out = {}; if (!de || typeof de !== 'object') return out;
    for (const d in de) if (/^[12]$/.test(d) && de[d] && typeof de[d] === 'object') out[d] = { edits: de[d] };
    return out;
  }
  function editTable(dim) { if (!dim) return world.edits; const ds = (world.dims ||= {}); return ((ds[dim] ||= {}).edits ||= {}); }

  // ---------- mobs (authority streams snapshots, followers show proxies) ----------
  // snapshot entry: [nid, typeIndex, x, y, z, yaw, headYaw, headPitch, flags, hp, name?]
  // flags: 1 baby, 2 angry, 4 hurt, 8 swinging, bits 4..7 creeper fuse * 10
  function sendMobs() {
    const list = [];
    for (const m of mobs) {
      if (m.dead || m.remote) continue;
      if (!m.nid) m.nid = (myId % 9000) * 1e5 + (++nidN % 1e5);
      const fl = (m.baby ? 1 : 0) | (m.angry > 0 ? 2 : 0) | (m.hurt > 0.25 ? 4 : 0) | (m.swing > 0 ? 8 : 0) | (Math.min(15, Math.round((m.fuse || 0) * 10)) << 4);
      const e = [m.nid, MOB_TYPES.indexOf(m.type), r2(m.pos.x), r2(m.pos.y), r2(m.pos.z), r2(m.yaw), r2(m.headYaw || 0), r2(m.headPitch || 0), fl, Math.max(0, Math.round(m.hp * 10) / 10)];
      if (m.name) e.push(String(m.name).slice(0, 16));
      list.push(e);
      if (list.length >= 400) break;
    }
    send({ t: 'mobs', m: list, d: curDim() });
  }
  function onMobs(msg) {
    if (!world || !world.mp || !playing || !isFollower() || !Array.isArray(msg.m)) return;
    const list = (msg.d | 0) === curDim() ? msg.m : []; // mobs of another dimension: nothing to show here
    const byNid = new Map(); for (const m of mobs) if (m.nid) byNid.set(m.nid, m);
    const seen = new Set();
    for (const e of list) {
      if (!Array.isArray(e) || e.length < 10) continue;
      const [nid, ti, x, y, z, yaw, hy, hp, fl, hpv, name] = e, type = MOB_TYPES[ti];
      if (!type || ![x, y, z, yaw].every(Number.isFinite)) continue;
      seen.add(nid);
      let m = byNid.get(nid);
      if (m && !m.remote) continue;
      if (!m) {
        m = spawnMob(type, x, y, z, { baby: !!(fl & 1) }); if (!m) continue;
        m.remote = true; m.nid = nid; m.yaw = yaw;
        if (typeof name === 'string' && m.tag) { // villagers keep the authority's name
          m.g.remove(m.tag); if (m.tag.material) { if (m.tag.material.map) m.tag.material.map.dispose(); m.tag.material.dispose(); }
          m.name = name; m.tag = nameTag(name); m.tag.position.y = m.def.h + 0.35; m.g.add(m.tag);
        }
      }
      m.nt = { x, y, z, yaw }; m.nhy = hy; m.nhp = hp;
      if (m.baby && !(fl & 1)) { m.baby = false; m.scl = 1; if (m.L.head) m.L.head.scale.setScalar(1); }
      m.angry = fl & 2 ? 30 : 0;
      if ((fl & 4) && !m.netHurt) { if (m.hurt < 0.3) snd(m.def.hostile ? 250 : 500, 0.15, 0.4 * att(x, y, z)); m.hurt = 0.5; }
      m.netHurt = !!(fl & 4);
      if (fl & 8) m.swing = Math.max(m.swing || 0, 0.2);
      m.fuse = ((fl >> 4) & 15) / 10;
      if (Number.isFinite(hpv)) m.hp = hpv;
    }
    for (const m of [...mobs]) if (m.remote && !seen.has(m.nid)) removeMob(m);
  }
  function onMobEvent(msg) {
    if (!world || !world.mp || msg.k !== 'die') return;
    const m = mobs.find(o => o.nid === msg.nid && o.remote); if (!m) return;
    m.dead = true; m.deathT = 0; m.fallDir = Math.random() < 0.5 ? -1 : 1;
    snd(m.def.hostile ? 250 : 500, 0.15, 0.4 * att(m.pos.x, m.pos.y, m.pos.z));
    mobs.splice(mobs.indexOf(m), 1); dyingMobs.push(m);
  }
  // authority <-> follower switch: the new authority adopts every proxy as a real mob, a demoted one hands them over
  function promote() { for (const m of mobs) if (m.remote) { m.remote = false; if (m.nt) m.pos.set(m.nt.x, m.nt.y, m.nt.z); m.vel.set(0, 0, 0); m.nt = null; m.ai = 0; } furnSig.clear(); wxSent = ''; }
  function demote() { for (const m of mobs) { m.remote = true; m.nt = null; } }
  // a hit on a proxy goes to the authority (which applies damage, knockback, death and drops); a local mob dying is announced
  const _damageMob = damageMob;
  damageMob = function (m, amt, fromX, fromZ, byPlayer) {
    if (m && m.remote) {
      if (m.dead || m.hurt > 0.35) return;
      if (connected) send({ t: 'hitmob', nid: m.nid, dmg: +amt || 0, x: Number.isFinite(fromX) ? fromX : m.pos.x, z: Number.isFinite(fromZ) ? fromZ : m.pos.z });
      m.hurt = 0.5; snd(m.def.hostile ? 250 : 500, 0.15, 0.4); // instant feedback; the authority's snapshot confirms
      return;
    }
    const was = m && m.dead, r = _damageMob.apply(this, arguments);
    if (m && m.dead && !was && m.nid && isAuth()) send({ t: 'mev', k: 'die', nid: m.nid });
    return r;
  };

  // ---------- one-shot effects: explosions, arrows ----------
  let fxApplying = false;
  const _explode = explode;
  explode = function (cx, cy, cz, power = 3) {
    if (isShared() && !fxApplying) send({ t: 'fx', k: 'boom', a: [cx, cy, cz, power, curDim()] });
    return _explode.apply(this, arguments);
  };
  const _shootArrow = shootArrow;
  shootArrow = function () {
    const a = _shootArrow.apply(this, arguments);
    if (a && isShared()) send({ t: 'fx', k: 'arrow', a: [r2(a.pos.x), r2(a.pos.y), r2(a.pos.z), r2(a.vel.x), r2(a.vel.y), r2(a.vel.z), curDim()] });
    return a;
  };
  function onFx(m) {
    if (!playing || !world || !world.mp || !Array.isArray(m.a)) return;
    const a = m.a;
    if (m.k === 'boom' && (a[4] | 0) === curDim()) { // someone else's explosion: their blocks/drops arrive by sync, we show it and take our own damage
      const [cx, cy, cz, power] = a, pw = Math.max(1, Math.min(8, power || 3));
      if (typeof explosionFx === 'function') explosionFx(cx + 0.5, cy + 0.5, cz + 0.5, pw);
      const k = att(cx, cy, cz, 64); if (k > 0) snd(120, 1.2, 1.5 * k);
      const d = new THREE.Vector3(player.pos.x - cx - 0.5, player.pos.y + 0.9 - cy - 0.5, player.pos.z - cz - 0.5), dist = d.length();
      camShake(Math.max(0, 1.2 - dist / (pw * 8)) * pw / 3);
      if (dist < pw * 2) { const f = (pw * 2 - dist) / (pw * 2); d.normalize(); player.hurtCD = 0; hurtPlayer(Math.round(f * pw * 7), undefined, undefined, 'tnt'); player.vel.addScaledVector(d, f * 16); }
      for (const e of droppedItems) { const v = e.pos.clone().sub(new THREE.Vector3(cx + 0.5, cy + 0.5, cz + 0.5)), dd = v.length(); if (dd < pw * 2) e.vel.addScaledVector(v.normalize(), (pw * 2 - dd) / (pw * 2) * 10); }
    } else if (m.k === 'arrow' && a.length >= 6 && (a[6] | 0) === curDim()) ghostArrow(a[0], a[1], a[2], a[3], a[4], a[5]);
  }

  // ---------- weather (authority runs it, followers mirror) ----------
  function sendWx() {
    const W = WEATHER, v = [W.cloudCover, W.rain, W.snow, W.thunder, W.wet, W.snowCover].map(x => Math.round(Math.max(0, Math.min(1, x)) * 1000) / 1000);
    send({ t: 'wx', s: W.state, tm: Math.max(0, Math.min(1e5, W.timer)), fs: !!weatherForceSnow, v });
    wxSent = W.state + (weatherForceSnow ? '*' : '');
  }
  function onWx(m) {
    if (!world || !world.mp || typeof WEATHER === 'undefined' || !WEATHER_TARGETS[m.s] || !Array.isArray(m.v)) return;
    if (isAuth() && wxGot) return;
    const W = WEATHER;
    W.state = m.s; W.timer = +m.tm || 0; weatherForceSnow = !!m.fs;
    const keys = ['cloudCover', 'rain', 'snow', 'thunder', 'wet', 'snowCover'];
    // first update after joining: jump straight to the shared sky; later ones only correct drift (rain/snow also depend on the local biome)
    keys.forEach((k, i) => { const v = +m.v[i]; if (!Number.isFinite(v)) return; if (!wxGot) W[k] = v; else if ((k === 'cloudCover' || k === 'thunder' || k === 'wet' || k === 'snowCover') && Math.abs(W[k] - v) > 0.08) W[k] += (v - W[k]) * 0.5; });
    wxGot = true;
    mirrorWeather();
  }
  const _spawnBolt = spawnBolt;
  spawnBolt = function (cam, bx) {
    const r = _spawnBolt.apply(this, arguments);
    if (bx === undefined && r && isAuth()) send({ t: 'bolt', x: r.x, z: r.z, seed: r.seed, gy: r.gy });
    return r;
  };

  // ---------- furnaces (the authority smelts; followers see its results) ----------
  const _tickFurnaces = tickFurnaces;
  tickFurnaces = function (dt) {
    if (!isShared() || offload) return _tickFurnaces.apply(this, arguments); // offload: this game runs them
    // The server runs every furnace. Between its updates, just move the fire and arrow bars on.
    for (const k in world.containers) {
      const f = world.containers[k]; if (!f || f.type !== 'furnace') continue;
      const [inp, , out] = f.slots, res = inp ? SMELT[inp.id] : undefined;
      const canCook = res !== undefined && (!out || (out.id === res && out.count < maxStack(res)));
      if (f.burn > 0) f.burn = Math.max(0, f.burn - dt);
      if (f.burn > 0 && canCook) f.cook = Math.min(9.95, (f.cook || 0) + dt); else if (f.cook > 0) f.cook = Math.max(0, f.cook - dt * 2);
    }
  };
  function syncFurnaces() {
    if (isShared()) return; // the server owns furnaces
    for (const k in world.containers) {
      const f = world.containers[k]; if (!f || f.type !== 'furnace') continue;
      const sig = JSON.stringify(f.slots) + '|' + Math.floor((f.cook || 0) * 2) + '|' + Math.ceil(Math.max(0, f.burn || 0));
      const had = furnSig.has(k);
      if (furnSig.get(k) !== sig) { furnSig.set(k, sig); if (had) sendCont(k, f); }
    }
  }
  // every click in an open chest/furnace is shared right away, so the authority's smelting and other players never
  // work on stale contents (and our change can't be overwritten by an older furnace update)
  const _openScreen = openScreen;
  openScreen = function (type, cont) {
    const r = _openScreen.apply(this, arguments);
    if (cont && connected && world && world.mp) for (const k in world.containers) if (world.containers[k] === cont) { send({ t: 'contget', k }); break; }
    return r;
  };
  const _clickSlot = clickSlot;
  clickSlot = function () {
    const r = _clickSlot.apply(this, arguments);
    const c = typeof screen !== 'undefined' && screen && screen.cont;
    if (c && isMP() && !contT) contT = setTimeout(() => { contT = null; for (const k in world.containers) if (world.containers[k] === c) { sendCont(k, c); furnSig.delete(k); break; } }, 60);
    return r;
  };

  // ---------- dropped items (server-arbitrated) ----------
  function killItem(e) {
    const i = droppedItems.indexOf(e); if (i < 0) return;
    scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); killBlob(e.blob); droppedItems.splice(i, 1);
  }
  function spawnItems(list) {
    if (!Array.isArray(list) || !world || !world.mp || !playing) return;
    for (const it of list) {
      if (!it || !Number.isInteger(it.iid) || (it.d | 0) !== curDim() || droppedItems.some(o => o.nid === it.iid)) continue;
      const st = it.s && validStack({ id: it.s.id, count: Math.min(64, it.s.count | 0), ...(Number.isFinite(it.s.dur) ? { dur: it.s.dur } : {}) });
      if (!st || ![it.x, it.y, it.z].every(Number.isFinite)) continue;
      const v = Array.isArray(it.v) && it.v.every(Number.isFinite) ? new THREE.Vector3(it.v[0], it.v[1], it.v[2]) : new THREE.Vector3();
      const e = _dropItem(st, it.x, it.y, it.z, false, v); if (!e) continue;
      e.nid = it.iid;
      e.pickupDelay = Number.isFinite(it.pd) ? it.pd : 0;
      if (Number.isFinite(it.age)) e.age = Math.max(0, it.age);
    }
  }
  function takeItem(e) {
    const now = performance.now();
    if (e.pend && now - e.pend < 1500) return; // one request in flight per item
    e.pend = now; send({ t: 'take', iid: e.nid });
  }
  function onGive(m) {
    const e = droppedItems.find(o => o.nid === m.iid); if (e) killItem(e);
    const st = m.s && validStack({ id: m.s.id, count: m.s.count | 0, ...(Number.isFinite(m.s.dur) ? { dur: m.s.dur } : {}) });
    if (!st || !playing) return;
    const left = addItem(st.id, st.count, st.dur); snd(2400, 0.05, 0.2); hudDirty = true;
    if (left > 0) dropItem({ ...st, count: left }, player.pos.x, player.pos.y + 1, player.pos.z); // inventory filled up meanwhile: back on the ground (as a new server item)
  }

  // ---------- block sync ----------
  function applyRemote(list) {
    if (!Array.isArray(list)) return;
    applying = true;
    try {
      const few = list.length <= 4, fx = list.length <= 8 && playing, touched = new Set(), cleared = [];
      for (const e of list) {
        if (!Array.isArray(e) || (e.length !== 4 && e.length !== 5)) continue;
        const [x, y, z, id] = e, dim = e[4] | 0;
        if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || !Number.isInteger(id)) continue;
        if (y < 0 || y >= CH || id < 0 || id > 4095 || (id !== 0 && !B[id])) continue;
        const c = dim === curDim() ? chunks.get(ck(x >> 4, z >> 4)) : null;
        if (!c) { // other dimension / not loaded here yet: store so genChunk applies it later
          const key = (x >> 4) + ',' + (z >> 4); (editTable(dim)[key] ||= {})[(y * CS + (z & 15)) * CS + (x & 15)] = id; continue;
        }
        if (fx) { // someone broke / placed a block near us: debris + sound like our own
          const old = getBlock(x, y, z), k = att(x + 0.5, y + 0.5, z + 0.5);
          if (old && old !== id && !id && B[old] && !B[old].liquid) { burst(x, y, z, old, 12); if (k > 0) snd(blockFreq(old), 0.18, 0.5 * k); }
          else if (id && B[id] && !B[id].liquid && (!old || (B[old] && (B[old].liquid || B[old].replace))) && k > 0) snd(blockFreq(id), 0.1, 0.45 * k);
        }
        if (few) setBlock(x, y, z, id);
        else { const r = setBlock(x, y, z, id, true); if (r) { touched.add(r); if (!id || B[id].liquid) cleared.push(x, y, z); if (typeof waterNotify === 'function') waterNotify(x, y, z, -1, id); } }
      }
      for (const c of touched) {
        computeLights(c); c.dirty = true;
        for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const n = chunks.get(ck(c.cx + dx, c.cz + dz)); if (n) n.dirty = true; }
      }
      popUnsupportedAll(cleared, true);   // the sender pops (and drops) these too; here just keep the world consistent
    } finally { applying = false; }
  }
  const _setBlock = setBlock;
  setBlock = function (x, y, z, id, quiet) {
    const mine = connected && !applying && world && world.mp, before = mine ? getBlock(x, y, z) : 0;
    const r = _setBlock(x, y, z, id, quiet);
    if (r && mine) {
      const dim = curDim(); outEdits.push(dim ? [x, y, z, id, dim] : [x, y, z, id]);
      const k = ekey(x, y, z, dim); if (!oldIds.has(k)) { oldIds.set(k, before); if (oldIds.size > 20000) oldIds.delete(oldIds.keys().next().value); }
      if (!offload && !flushT) flushT = setTimeout(() => { flushT = null; if (outEdits.length) send({ t: 'blocks', e: outEdits }); outEdits = []; }, 40);
    }
    return r;
  };
  // ---------- paintings ----------
  // decor.js calls saveWorld() after every place/remove, so diff world.paintings there (no need to reach into its closures)
  const pkey = d => d.x + ',' + d.y + ',' + d.z + ',' + d.nx + ',' + d.nz;
  const okPainting = d => !!d && [d.x, d.y, d.z, d.nx, d.nz, d.a].every(Number.isInteger) && Math.abs(d.nx) + Math.abs(d.nz) === 1 && (typeof DECOR === 'undefined' || !!DECOR.ART[d.a]);
  function diffPaintings() {
    if (!connected || !world || !world.mp || !world.paintings) return;
    const cur = new Map(world.paintings.map(d => [pkey(d), d]));
    for (const [k, d] of cur) if (!knownP.has(k)) send({ t: 'paint', op: 'add', d: { x: d.x, y: d.y, z: d.z, nx: d.nx, nz: d.nz, a: d.a } });
    for (const [k, d] of knownP) if (!cur.has(k)) send({ t: 'paint', op: 'del', d: { x: d.x, y: d.y, z: d.z, nx: d.nx, nz: d.nz } });
    knownP = cur;
  }
  function onPaint(m) {
    if (!world || !world.mp || typeof DECOR === 'undefined' || !m.d) return;
    world.paintings ||= [];
    const k = pkey(m.d);
    if (m.op === 'add' && okPainting(m.d)) {
      if (world.paintings.some(d => pkey(d) === k)) return;
      const d = { x: m.d.x, y: m.d.y, z: m.d.z, nx: m.d.nx, nz: m.d.nz, a: m.d.a };
      world.paintings.push(d); knownP.set(k, d); DECOR.rebuildAll();
    } else if (m.op === 'del') {
      knownP.delete(k);
      const e = DECOR.list.find(e => pkey(e.data) === k);
      applying = true; try { if (e) DECOR.remove(e, false); } finally { applying = false; }
    }
  }
  // ---------- containers ----------
  const okStack = s => s === null || (!!s && Number.isInteger(s.id) && Number.isInteger(s.count) && s.count > 0 && s.count <= 64);
  function sanitizeConts(cs) {
    const out = {}; if (!cs || typeof cs !== 'object') return out;
    for (const k in cs) { const c = cs[k]; if (/^(?:[ne]:)?-?\d+,-?\d+,-?\d+$/.test(k) && c && (c.type === 'chest' || c.type === 'furnace') && Array.isArray(c.slots) && c.slots.length <= 27 && c.slots.every(okStack)) out[k] = c; }
    return out;
  }
  function sendCont(k, c) {
    if (!connected || !world || !world.mp) return;
    send({ t: 'cont', k, c: c ? { type: c.type, slots: c.slots, ...(c.type === 'furnace' ? { burn: c.burn || 0, burnMax: c.burnMax || 1, cook: c.cook || 0 } : {}) } : null });
  }
  function onCont(m) {
    if (!world || !world.mp || typeof m.k !== 'string') return;
    if (m.c && m.c.type === 'furnace' && Number.isFinite(m.at)) { // catch up on the time the update was on its way
      const late = Math.max(0, Math.min(2, (Date.now() - m.at) / 1000));
      if (m.c.burn > 0) m.c.burn = Math.max(0, m.c.burn - late);
    }
    if (m.c === null) { delete world.containers[m.k]; return; }
    const c = sanitizeConts({ [m.k]: m.c })[m.k]; if (!c) return;
    const cur = world.containers[m.k];
    if (cur && typeof screen !== 'undefined' && screen && screen.cont === cur) { // someone changed the container open here: update in place
      cur.slots.length = 0; cur.slots.push(...c.slots); for (const f of ['burn', 'burnMax', 'cook']) if (f in c) cur[f] = c[f];
      if (typeof refreshScreen === 'function') refreshScreen();
    } else world.containers[m.k] = c;
  }
  const _close = closeScreen;
  closeScreen = function () {
    const c = typeof screen !== 'undefined' && screen && screen.cont;
    const r = _close.apply(this, arguments);
    if (c && world && world.mp) for (const k in world.containers) if (world.containers[k] === c) { sendCont(k, c); break; }
    return r;
  };
  const _dropCont = dropContainer;
  dropContainer = function (x, y, z) {
    const k = typeof contKey === 'function' ? contKey(x, y, z) : x + ',' + y + ',' + z, had = world && world.containers[k];
    const r = _dropCont.apply(this, arguments);
    if (had && !applying) sendCont(k, null);
    return r;
  };
  // blocks changed by someone else can pop a painting here too: they get the drop, not us
  // LAN: every drop (mined blocks, Q, death, mob loot, explosions...) becomes a server item that everyone sees
  const _dropItem = dropItem;
  dropItem = function (st, x, y, z, burst, vel) {
    if (applying) return;
    if (!isShared() || !st || !(st.count > 0) || ![x, y, z].every(Number.isFinite)) return _dropItem.apply(this, arguments);
    const v = vel ? [vel.x, vel.y, vel.z] : burst ? [(Math.random() - 0.5) * 3, 4, (Math.random() - 0.5) * 3] : [0, 0, 0];
    for (let n = st.count; n > 0; n -= 64) // stacks > 64 (e.g. /give) go out in legal pieces
      send({ t: 'drop', s: { id: st.id, count: Math.min(64, n), ...(Number.isFinite(st.dur) ? { dur: st.dur } : {}) }, x, y, z, v: v.map(a => Math.max(-50, Math.min(50, r2(a)))), pd: vel ? 1.5 : 0.4, d: curDim() });
  };
  // multiplayer worlds live on the server: never overwrite the local single-player save with them
  const _saveWorld = saveWorld;
  saveWorld = function (now) { if (world && world.mp) { diffPaintings(); return; } return _saveWorld(now); };
  const _hasSave = hasSave;
  hasSave = function () { return _hasSave(); };
  // chat goes to everyone; commands stay local
  const _submit = submitChat;
  submitChat = function (v) { if (connected && !v.startsWith('/') && !(typeof devAsking !== 'undefined' && devAsking)) { send({ t: 'chat', text: v }); return; } _submit(v); };
  const _stop = stopGame;
  stopGame = function () { const mp = world && world.mp; _stop(); if (mp) { disconnect(); world = null; } };

  // ---------- PvP: hitting another player's avatar (survival only) ----------
  const _attack = attack;
  attack = function () {
    if (isShared() && remote.size && !player.dead) {
      const o = camera.position, dir = lookDir();
      let best = null, bt = 3.5;
      for (const [id, r] of remote) {
        if (!r.has || r.dead || !r.g.visible) continue;
        const min = [r.pos.x - 0.4, r.pos.y, r.pos.z - 0.4], max = [r.pos.x + 0.4, r.pos.y + 1.9, r.pos.z + 0.4], oa = [o.x, o.y, o.z], da = [dir.x, dir.y, dir.z];
        let t0 = 0, t1 = bt, hit = true;
        for (let k = 0; k < 3; k++) { const inv = 1 / (da[k] || 1e-9); let a = (min[k] - oa[k]) * inv, b = (max[k] - oa[k]) * inv; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { hit = false; break; } }
        if (hit && t0 < bt) { bt = t0; best = id; }
      }
      if (best !== null) {
        const bh = raycast(), mh = raycastMobs(o, dir, 3.5);
        if ((!bh || bt < bh.t) && (!mh || bt < mh.t)) {
          attackCD = 0.35; swingT = 1;
          const s = held(), d = s && itemDef(s.id), crit = !player.onGround && player.vel.y < 0;
          send({ t: 'hurt', to: best, dmg: ((d && d.dmg) || 1) * (crit ? 1.5 : 1), x: player.pos.x, z: player.pos.z, pvp: 1 });
          if (d && d.dur) damageHeld();
          player.exhaustion += 0.1;
          return true;
        }
      }
    }
    return _attack.apply(this, arguments);
  };

  // ---------- remote players ----------
  function upsert(m) {
    if (m.id === myId) return;
    let r = remote.get(m.id);
    if (!r) {
      const h = humanoid({ head: 'player_hair', face: 'player_face', hair: 'player_top', body: 'player_shirt', legs: 'player_pants', arms: 'player_skin' });
      if (typeof markShadowCaster === 'function') markShadowCaster(h.g); // casts a shadow in shader mode
      const tag = nameTag(m.name || 'Player'); tag.position.y = 2.3; h.g.add(tag);
      scene.add(h.g);
      r = { g: h.g, L: h.L, name: m.name, pos: new THREE.Vector3(m.x || 0, m.y || -999, m.z || 0), tgt: new THREE.Vector3(), heldId: 0, wantHeld: 0, heldG: null, yaw: 0, tyaw: 0, pitch: 0, walk: 0, swing: 0, has: false };
      remote.set(m.id, r);
    }
    if (m.x !== undefined) {
      r.tgt.set(m.x, m.y, m.z); r.tyaw = m.yaw; r.pitch = m.pitch;
      if (!r.has) { r.pos.copy(r.tgt); r.yaw = r.tyaw; r.has = true; }
      if (m.sw) r.swing = 1;
      r.wantHeld = m.held | 0;
      r.f = m.f | 0; r.dim = m.dim | 0; r.dead = !!(r.f & 4);
    }
  }
  function removeRemote(id) {
    const r = remote.get(id); if (!r) return;
    setHeld(r, 0);
    scene.remove(r.g);
    r.g.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (!o.material) return;
      // entity skins/atlas textures are shared; only the name tag's canvas texture belongs to this player
      for (const mt of new Set(Array.isArray(o.material) ? o.material : [o.material])) { if (o.isSprite && mt.map) mt.map.dispose(); mt.dispose(); }
    });
    remote.delete(id);
  }
  // same as the local third-person avatar (entities.js updateAvatar): the model faces +z, so its right hand is L.armL
  function setHeld(r, hid) {
    if (r.heldId === hid) return;
    if (r.heldG) { r.L.armL.remove(r.heldG); r.heldG.traverse(o => { if (o.material) o.material.dispose(); }); r.heldG = null; }
    r.heldId = hid;
    const valid = hid > 0 && (hid < 256 ? !!B[hid] : typeof itemDef === 'function' && !!itemDef(hid));
    if (!valid || typeof heldItemMesh !== 'function') return;
    try {
      const flat = itemIsFlat(hid), m = heldItemMesh(hid, flat ? 0.27 : 0.2, entMat(atlasTex, { alphaTest: 0.5, vc: true }));
      const hg = new THREE.Group(); hg.add(m); hg.position.set(0, -0.66, 0.04);
      if (flat) hg.rotation.copy(spriteBasis([0, 0.55, 1], [1, 0, 0.35])); else hg.position.z = 0.1;
      if (typeof markHeldCaster === 'function') markHeldCaster(hg);   // held item casts a shadow too
      r.L.armL.add(hg); r.heldG = hg;
    } catch (e) { console.warn(e); }
  }
  function clearRemote() { for (const id of [...remote.keys()]) removeRemote(id); }

  let lastSwing = 0;
  function update(dt) {
    // follower <-> authority (or offline) transitions
    const fol = isFollower();
    if (fol !== wasFollower) { wasFollower = fol; if (fol) demote(); else { promote(); if (connected && playing) chat('§7You are now running the world simulation (mobs, weather, furnaces)'); } }
    if (!connected) return;
    if (isAuth() && playing) {
      if ((mobT -= dt) <= 0) { mobT = 0.1; sendMobs(); }
      const wk = WEATHER.state + (weatherForceSnow ? '*' : '');
      if ((wxT -= dt) <= 0 || wk !== wxSent) { wxT = 2; sendWx(); }
      if ((furnT -= dt) <= 0) { furnT = 0.5; syncFurnaces(); }
    }
    sendAcc += dt;
    if (sendAcc > 0.08 && typeof playing !== 'undefined' && playing) {
      sendAcc = 0;
      const p = player.pos, sw = swingT > 0.9 && performance.now() - lastSwing > 200;
      if (sw) lastSwing = performance.now();
      const f = (player.sneak ? 1 : 0) | (player.hurtFlash > 0 ? 2 : 0) | (player.dead ? 4 : 0) | (typeof eating !== 'undefined' && eating ? 8 : 0) | (player.sprint ? 16 : 0);
      send({ t: 'p', x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +player.yaw.toFixed(3), pitch: +player.pitch.toFixed(3), held: held()?.id || 0, sw, f, dim: curDim() });
    }
    for (const r of remote.values()) {
      if (!r.has || (r.dim | 0) !== curDim()) { r.g.visible = false; continue; }
      r.g.visible = true;
      const before = r.pos.clone();
      r.pos.lerp(r.tgt, Math.min(1, dt * 12));
      let dy = r.tyaw - r.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.yaw += dy * Math.min(1, dt * 12);
      const spd = Math.hypot(r.pos.x - before.x, r.pos.z - before.z) / Math.max(dt, 1e-3);
      (r.vel ||= new THREE.Vector3()).set((r.pos.x - before.x) / Math.max(dt, 1e-3), 0, (r.pos.z - before.z) / Math.max(dt, 1e-3));
      r.walk += spd * dt * 2.2;
      const s = Math.sin(r.walk) * Math.min(1, spd / 4) * 0.9, L = r.L;
      L.legL.rotation.x = s; L.legR.rotation.x = -s; L.armR.rotation.x = -s;
      r.swing = Math.max(0, r.swing - dt * 4);
      setHeld(r, r.wantHeld);
      L.armL.rotation.x = (r.heldId ? -0.3 + s * 0.6 : s) - (r.swing > 0 ? Math.sin(r.swing * Math.PI) * 1.4 : 0);
      L.head.rotation.x = -r.pitch * 0.8;
      const f = r.f | 0, pf = r.pf | 0, k = att(r.pos.x, r.pos.y + 1, r.pos.z);
      if ((f & 2) && !(pf & 2) && k > 0) snd(300, 0.2, 0.6 * k);            // got hurt
      if ((f & 4) && !(pf & 4)) chat(`§c${r.name} died`);
      r.pf = f; r.t = (r.t || 0) + dt;
      if (f & 8) { // eating: hand to mouth, crumbs, munching
        L.armL.rotation.x = -1.35 + Math.sin(r.t * 14) * 0.15; L.head.rotation.x += Math.abs(Math.sin(r.t * 14)) * 0.12;
        if ((r.eatT = (r.eatT || 0) - dt) <= 0) { r.eatT = 0.22; if (k > 0) snd(180 + Math.random() * 60, 0.06, 0.3 * k); const a = r.yaw; burstColor(r.pos.x + Math.sin(a) * 0.3 - 0.5, r.pos.y + 1.1, r.pos.z + Math.cos(a) * 0.3 - 0.5, 0x9a6a3a, 2); }
      }
      r.g.position.copy(r.pos); r.g.rotation.set(0, r.yaw + Math.PI, 0);
      if (f & 1) { r.g.position.y -= 0.15; L.legL.rotation.x *= 0.5; L.legR.rotation.x *= 0.5; } // sneaking
      if (f & 4) { r.g.rotation.z = Math.PI / 2; r.g.position.y += 0.25; }                        // dead: lying on its side
      if (typeof setModelLight === 'function') setModelLight(r.g, lightAt(r.pos.x, r.pos.y + 1, r.pos.z), !!(f & 2) || !!(f & 4));
    }
  }
  let last = performance.now();
  (function loop() { requestAnimationFrame(loop); const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; try { update(dt); } catch (e) { console.warn(e); } })();

  // ---------- moderators: /kick /rename /tp <player> (the server checks who is a moderator) ----------
  let isMod = false, kickedOut = false;
  function findPlayer(name) {
    const n = String(name || '').toLowerCase();
    if (!n) return null;
    if (n === String(playerName).toLowerCase() || n === '@s' || n === 'me') return { id: myId, name: playerName };
    const all = [...remote].map(([id, r]) => ({ id, name: r.name || '' }));
    return all.find(p => p.name.toLowerCase() === n) || all.find(p => p.name.toLowerCase().startsWith(n)) || null;
  }
  function modCmd(usage, fn) {
    return a => {
      if (!connected) return chat('§cJoin the Mini Play world first (Title → Multiplayer).');
      if (!isMod) return chat('§cOnly moderators can do that (staff signed in on the site).');
      if (!a[0]) return chat('§cUsage: ' + usage);
      fn(a);
    };
  }
  if (typeof COMMANDS === 'object') {
    COMMANDS.kick = modCmd('/kick <player> [reason]', a => {
      const p = findPlayer(a[0]); if (!p || p.id === myId) return chat('§cNo player called ' + a[0] + '.');
      send({ t: 'kick', to: p.id, reason: a.slice(1).join(' ') });
    });
    COMMANDS.rename = modCmd('/rename <player> <new name>', a => {
      const p = findPlayer(a[0]); if (!p) return chat('§cNo player called ' + a[0] + '.');
      if (!a[1]) return chat('§cUsage: /rename <player> <new name>');
      send({ t: 'rename', to: p.id, name: a.slice(1).join(' ') });
    });
    // /tp x y z stays the local command; /tp <player> [<player> | x y z] moves other players
    const localTp = COMMANDS.tp;
    COMMANDS.tp = a => {
      if (!a[0] || /^[~\-\d.]/.test(a[0])) return typeof devUnlocked !== 'undefined' && !devUnlocked ? chat('§cThat is a dev command. Type /devmode first.') : localTp(a);
      modCmd('/tp <player> [<player> | x y z]', () => {
        const p = findPlayer(a[0]); if (!p) return chat('§cNo player called ' + a[0] + '.');
        if (a.length >= 4) { const v = a.slice(1, 4).map(Number); if (v.some(isNaN)) return chat('§cUsage: /tp <player> x y z'); send({ t: 'tpto', to: p.id, x: v[0], y: v[1], z: v[2] }); return; }
        if (a[1]) { const d = findPlayer(a[1]); if (!d) return chat('§cNo player called ' + a[1] + '.'); if (p.id === myId) { const r = remote.get(d.id); if (r && r.has) { player.pos.set(r.pos.x, r.pos.y, r.pos.z); player.vel.set(0, 0, 0); return chat('§7Teleported to ' + d.name); } } send({ t: 'tpto', to: p.id, dest: d.id }); return; }
        if (p.id === myId) return chat('§cUsage: /tp <player> [<player> | x y z]');
        send({ t: 'tpto', to: p.id, x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2) }); // to me
      })(a);
    };
    COMMANDS.mod = () => chat(isMod ? '§aYou are a moderator: /kick <player> [reason], /rename <player> <name>, /tp <player> [<player> | x y z], /list' : '§7You are not a moderator.');
  }
  // the kick screen
  function showKickScreen(reason, mins) {
    retryN = 99; clearTimeout(retryT);
    try { if (typeof playing !== 'undefined' && playing) { saveWorldOff(); stopGame(); } } catch (e) {}
    try { document.exitPointerLock(); } catch (e) {}
    let el = document.getElementById('kickscreen');
    if (!el) {
      el = document.createElement('div'); el.id = 'kickscreen';
      el.style.cssText = 'position:fixed;inset:0;z-index:200;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;color:#fff;font-family:inherit;padding:20px;' +
        'background:repeating-linear-gradient(45deg,#2a0d0d 0 18px,#240b0b 18px 36px);box-shadow:inset 0 0 200px #000';
      document.body.appendChild(el);
    }
    el.textContent = '';
    const line = (t, css) => { const d = document.createElement('div'); d.textContent = t; d.style.cssText = css; el.appendChild(d); return d; };
    line('⛔', 'font-size:64px;filter:drop-shadow(4px 4px 0 #000)');
    line((mins | 0) > 0 ? 'You were kicked' : 'Could not join', 'font-size:40px;color:#ff5555;text-shadow:4px 4px 0 #3f0000');
    line('from the Mini Play world', 'font-size:18px;color:#ccc;text-shadow:2px 2px 0 #000');
    const box = line('', 'margin-top:8px;max-width:min(520px,90vw);background:rgba(0,0,0,.55);border:2px solid #7a2a2a;padding:12px 16px;font-size:16px;line-height:1.5');
    const r1 = document.createElement('div'); r1.textContent = 'Reason:'; r1.style.cssText = 'color:#ffaa00;font-size:13px;letter-spacing:2px'; box.appendChild(r1);
    const r2 = document.createElement('div'); r2.textContent = String(reason || 'Kicked by a moderator').slice(0, 120); box.appendChild(r2);
    line((mins | 0) > 0 ? 'You can rejoin in ' + (mins | 0) + ' minute' + ((mins | 0) === 1 ? '' : 's') + '. Single player still works.' : 'Try again in a little while. Single player still works.', 'font-size:13px;color:#aaa');
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Back to title screen'; b.style.marginTop = '10px';
    b.onclick = () => { el.remove(); if (typeof showMenu === 'function') showMenu('title'); };
    el.appendChild(b);
  }

  // Heartbeat: tells the server this game is running (a hidden/frozen tab stops, and loses authority).
  const beat = () => { if (connected) send({ t: 'beat', vis: !document.hidden }); };
  setInterval(beat, 1500);
  document.addEventListener('visibilitychange', beat);
  // In the shared world, time and weather belong to the server / the authority: ask them.
  if (typeof COMMANDS === 'object') {
    const localTime = COMMANDS.time, localWx = COMMANDS.weather;
    COMMANDS.time = a => { localTime(a); if (connected && (a[0] === 'set' || a[0] === 'add')) send({ t: 'settime', time }); };
    COMMANDS.weather = a => { localWx(a); if (connected && isFollower()) { const s = { clear: 'clear', cloudy: 'cloudy', rain: 'rain', thunder: 'thunder', storm: 'thunder', snow: 'snow' }[(a[0] || '').toLowerCase()]; if (s) send({ t: 'askwx', s }); } };
  }


  // ---------- load failsafe (offload) and refused changes ----------
  // Normally the server runs the world. When it is overloaded it says so ('mode'): then this game runs
  // its furnaces and keeps its block changes, and sends them all in a snapshot every 30 s (or when the
  // server asks). Whatever the server refuses is undone here.
  let offload = false, lastSnap = [];
  const oldIds = new Map(); // block before our own change: to undo it if the server refuses
  const ekey = (x, y, z, d) => x + ',' + y + ',' + z + ',' + (d | 0);
  function undo(x, y, z, d) {
    const k = ekey(x, y, z, d); if (!oldIds.has(k)) return;
    const old = oldIds.get(k); oldIds.delete(k);
    if ((d | 0) !== curDim()) return;
    applying = true; try { setBlock(x, y, z, old); } finally { applying = false; }
  }
  function sendSnap() {
    if (!connected || !world || !world.mp || typeof playing === 'undefined' || !playing) return;
    const e = outEdits; outEdits = []; lastSnap = e;
    const f = {}, p = player.pos;
    for (const k in world.containers) {
      const c = world.containers[k]; if (!c || c.type !== 'furnace') continue;
      const [x, , z] = k.replace(/^[ne]:/, '').split(',').map(Number);
      if (Math.abs(x - p.x) <= 160 && Math.abs(z - p.z) <= 160) f[k] = { slots: c.slots, burn: c.burn || 0, burnMax: c.burnMax || 1, cook: c.cook || 0, lit: !!c.lit };
    }
    send({ t: 'snap', x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), dim: curDim(), e, f });
  }
  setInterval(() => { if (offload) sendSnap(); }, 30000);
  function onGuard(m) {
    switch (m.t) {
      case 'mode':
        offload = !!m.offload;
        chat(offload ? '§6The server is busy: your game is helping run the world for now.' : '§aThe server is running the world again.');
        if (!offload && outEdits.length) { send({ t: 'blocks', e: outEdits }); outEdits = []; }
        return true;
      case 'snapreq': sendSnap(); return true;
      case 'snapok': for (const e of lastSnap) oldIds.delete(ekey(e[0], e[1], e[2], e[4])); lastSnap = []; return true;
      case 'snapreject':
        for (const e of [...lastSnap].reverse()) undo(e[0], e[1], e[2], e[4]);
        lastSnap = [];
        if ([m.x, m.y, m.z].every(Number.isFinite)) { player.pos.set(m.x, m.y, m.z); player.vel.set(0, 0, 0); }
        chat('§c' + String(m.reason || 'The server refused your changes.').slice(0, 120));
        return true;
      case 'blockdeny': if (Array.isArray(m.e)) for (const e of m.e.slice(0, 4096)) if (Array.isArray(e)) undo(e[0], e[1], e[2], e[3]); return true;
      case 'pos':
        if ([m.x, m.y, m.z].every(Number.isFinite)) { player.pos.set(m.x, m.y, m.z); player.vel.set(0, 0, 0); }
        if (m.reason) chat('§c' + String(m.reason).slice(0, 120));
        return true;
    }
    return false;
  }
  if (typeof COMMANDS === 'object') COMMANDS.offload = a => {
    if (!connected) return chat('§cJoin the Mini Play world first.');
    send({ t: 'offload', mode: (a[0] || 'auto').toLowerCase() });
  };

  // /list command
  if (typeof COMMANDS === 'object') COMMANDS.list = () => chat(connected ? `§7Online (${remote.size + 1}): ${[playerName, ...[...remote.values()].map(r => r.name)].join(', ')}` : '§7Not connected to a LAN world.');

  return { devmode: () => send({ t: 'devmode', code: 'rubberduck' }), get offload() { return offload; }, join, disconnect, openPanel, remote, takeItem, hurtRemote: (id, dmg, x, z, src) => send({ t: 'hurt', to: id, dmg, x, z, src }),
    get connected() { return connected; }, get shared() { return isShared(); }, get authority() { return isAuth(); }, get follower() { return isFollower(); }, get authId() { return authId; }, get myId() { return myId; } };
})();
