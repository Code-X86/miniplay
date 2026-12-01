'use strict';
// =====================================================================
//  NET: transport-agnostic multiplayer layer for Cursed Clash.
//
//  On austin-code.com the game connects by itself to the site's
//  multiplayer server (wss://<site>/api/combat/ws, see Net.start below);
//  opened from a file (or the server is down) it stays offline and every
//  "other player" in the open world is a local bot. Any other transport
//  (WebRTC, ...) works too: give it this shape and call Net.connect(t):
//
//    transport.send(string)            -> deliver to server / peers
//    transport.onmessage = str => {}   -> Net sets this; call it on receive
//    transport.close()
//
//  Messages are JSON {t: type, d: data, from: senderId}. The server sets
//  `from`, so nobody can speak for someone else. Types (see online.js):
//
//    'welcome'        d = {id, admin, players}     (server -> you, first)
//    'state'          d = {name,look,lvl,aura,x,y,dir,moving,kit}   (~15/s in the world)
//    'move'           d = {id,x,y,dir,moving,busy} (someone moved)
//    'hide'           you left the world (menus, a house, a bot fight)
//    'leave'          d = {id}
//    'challenge'      d = {to}  /  {from,name,lvl}  (ask someone to duel)
//    'challenge:reply'd = {to, accept}  /  {from, accept, reason}
//    'challenge:cancel' d = {from}                 (withdrawn / expired)
//    'duel:start'     d = {id, role:'host'|'guest', stage, opp}
//    'duel:input'     d = {id, h, mq}              (guest -> host: controls)
//    'duel:snap'      d = {id, g, p, ev, sfx}      (host -> guest: the fight)
//    'duel:end'       d = {id, winner} | {id, forfeit} | {id, abort}
//    'kick'           d = {to}                     (staff only, dev menu)
//    'kicked' / 'notice'                           (server -> you)
// =====================================================================
const Net = {
  id: 'p-' + Math.random().toString(36).slice(2, 10),
  transport: null,
  handlers: {},
  admin: false,
  kicked: false,
  get online() { return !!this.transport; },
  on(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
  emit(type, d, from) { for (const fn of this.handlers[type] || []) fn(d, from); },
  send(type, d) {
    if (!this.transport) return false;
    this.transport.send(JSON.stringify({ t: type, d, from: this.id }));
    return true;
  },
  connect(transport) {
    this.transport = transport;
    transport.onmessage = str => {
      let m; try { m = JSON.parse(str); } catch (e) { return; }
      if (m && m.from !== this.id) this.emit(m.t, m.d, m.from);
    };
    this.emit('connected', {});
  },
  disconnect() { if (this.transport) this.transport.close(); this.transport = null; this.emit('disconnected', {}); },

  // ---- the site's WebSocket server --------------------------------------------------------
  ws: null,
  retry: 0,
  start() {
    return; // Offline build: no online duels (they need the site's server).
    if (this.ws || this.kicked || typeof WebSocket === 'undefined' || !/^https?:$/.test(location.protocol)) return;
    let ws;
    try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/combat/ws'); } catch (e) { return this.later(); }
    this.ws = ws;
    let t = null;
    ws.onmessage = e => {
      if (typeof e.data !== 'string' || e.data.length > 65536) return;
      if (t) return t.onmessage(e.data);
      // The first message says who we are; then the transport opens.
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      if (!m || m.t !== 'welcome' || !m.d || typeof m.d.id !== 'string') return;
      this.id = m.d.id;
      this.admin = !!m.d.admin;
      this.retry = 0;
      t = {
        send: s => { if (ws.readyState === 1 && ws.bufferedAmount < 512 * 1024) ws.send(s); },
        close: () => ws.close(),
        onmessage: null,
      };
      this.connect(t);
      this.emit('welcome', m.d, 'server');
    };
    ws.onclose = e => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (e.code === 4001) this.kicked = true;
      if (t) { this.transport = null; this.emit('disconnected', { code: e.code }); }
      this.later();
    };
  },
  later() {
    if (this.kicked) return;
    const wait = Math.min(30000, 2000 * Math.pow(1.6, this.retry++));
    setTimeout(() => this.start(), wait + Math.random() * 1000);
  },
};
Net.on('kicked', () => { Net.kicked = true; });
if (typeof addEventListener !== 'undefined') addEventListener('online', () => { Net.retry = 0; Net.start(); });
Net.start();
