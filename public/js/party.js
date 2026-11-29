// Party's en publieke lobby via peer-to-peer (WebRTC met PeerJS).
// De host draait de spel-server in zijn eigen browser; vrienden verbinden rechtstreeks met de host.
// Alleen om elkaar te vinden wordt de gratis openbare PeerJS-server gebruikt.
const PREFIX = 'neonarena-v1-';
const PUBLIC_SLOTS = 6;
const PeerCls = () => window.Peer || window.peerjs?.Peer;
const randCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

// wacht tot een Peer verbonden is met de PeerJS-server, of geef een fout
function openPeer(id) {
  return new Promise((resolve, reject) => {
    const P = PeerCls();
    if (!P) return reject(new Error('peerjs'));
    const peer = id ? new P(id, { debug: 0 }) : new P({ debug: 0 });
    const t = setTimeout(() => { peer.destroy(); reject(new Error('timeout')); }, 12000);
    const onErr = (e) => { clearTimeout(t); peer.off('error', onErr); peer.destroy(); reject(e); };
    peer.on('open', () => { clearTimeout(t); peer.off('error', onErr); peer.on('error', () => {}); resolve(peer); });
    peer.on('error', onErr);
  });
}
// verbind met een host; geeft de verbinding of een fout (bijv. 'peer-unavailable' als die host niet bestaat)
function dial(peer, id) {
  return new Promise((resolve, reject) => {
    const conn = peer.connect(PREFIX + id, { serialization: 'json', reliable: true });
    const t = setTimeout(() => { off(); conn.close(); reject(new Error('timeout')); }, 7000);
    const onErr = (e) => { if (e.type === 'peer-unavailable') { off(); reject(e); } };
    const off = () => { clearTimeout(t); peer.off('error', onErr); };
    peer.on('error', onErr);
    conn.on('open', () => { off(); resolve(conn); });
  });
}

/**
 * hooks: onParty(state)   - partylijst veranderd
 *        onGame(msg)      - spelbericht van de host (alleen als gast)
 *        onStart()        - host drukt op start: ga het spel in
 *        onClosed(reason) - verbinding met de host/party is weg
 */
export function createParty(hooks) {
  const P = {
    role: null,      // 'host' | 'guest' | null
    isPublic: false,
    code: '',
    members: [],     // [{ pid, name, outfit, skin, hue, ready, host }]
    inMatch: false,
    map: null,
    peer: null, conn: null, conns: new Map(), local: null, me: null,
  };

  function partyState() {
    return { role: P.role, code: P.code, isPublic: P.isPublic, members: P.members, inMatch: P.inMatch, map: P.map };
  }

  // ------------------------------------------------------------ host
  function hostSetup(peer, local, me) {
    P.peer = peer; P.local = local; P.role = 'host'; P.me = me;
    P.members = [{ pid: 'host', ...me, ready: true, host: true }];
    peer.on('connection', (conn) => {
      conn.on('open', () => {
        if (local.full() || P.conns.size >= 15) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
        const pid = conn.peer;
        P.conns.set(pid, conn);
        local.connect(pid, (m) => { if (conn.open) conn.send(m); });
        conn.on('data', (d) => {
          if (!d || typeof d !== 'object') return;
          if (d.t === 'hello' || d.t === 'plook') {
            const m = P.members.find((x) => x.pid === pid);
            const look = { name: String(d.name || '?').slice(0, 16), outfit: String(d.outfit || 'default'), skin: String(d.skin || 'default'), hue: d.hue | 0 };
            if (m) Object.assign(m, look); else P.members.push({ pid, ...look, ready: false, host: false });
            broadcastParty();
            if (d.t === 'hello' && P.inMatch) conn.send({ t: 'pstart' });
          } else if (d.t === 'pready') {
            const m = P.members.find((x) => x.pid === pid); if (m) m.ready = !!d.ready; broadcastParty();
          } else local.receive(pid, d);
        });
        conn.on('close', () => drop(pid));
        conn.on('error', () => drop(pid));
      });
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch {} });
    broadcastParty();
  }
  function drop(pid) {
    if (!P.conns.has(pid)) return;
    P.conns.delete(pid);
    P.local?.disconnect(pid);
    P.members = P.members.filter((m) => m.pid !== pid);
    broadcastParty();
  }
  function broadcastParty() {
    const msg = { t: 'party', ...partyState() };
    for (const c of P.conns.values()) if (c.open) c.send(msg);
    hooks.onParty(partyState());
  }

  // ------------------------------------------------------------ gast
  function guestSetup(peer, conn, me) {
    P.peer = peer; P.conn = conn; P.role = 'guest'; P.me = me;
    conn.on('data', (d) => {
      if (!d || typeof d !== 'object') return;
      if (d.t === 'party') { Object.assign(P, { code: d.code, members: d.members, inMatch: d.inMatch, map: d.map, isPublic: d.isPublic }); hooks.onParty(partyState()); }
      else if (d.t === 'pstart') hooks.onStart();
      else if (d.t === 'full') { leave(); hooks.onClosed('full'); }
      else hooks.onGame(d);
    });
    conn.on('close', () => { if (P.role === 'guest') { reset(); hooks.onClosed('host'); } });
    conn.send({ t: 'hello', ...me });
  }

  function reset() {
    try { P.conn?.close(); } catch {}
    for (const c of P.conns.values()) try { c.close(); } catch {}
    try { P.peer?.destroy(); } catch {}
    Object.assign(P, { role: null, isPublic: false, code: '', members: [], inMatch: false, peer: null, conn: null, conns: new Map(), local: null });
    hooks.onParty(partyState());
  }
  function leave() { reset(); }

  return {
    get role() { return P.role; },
    get peerId() { return P.peer?.id; },
    get state() { return partyState(); },
    // nieuwe party maken (jij bent host)
    async create(local, me) {
      reset();
      for (let i = 0; i < 5; i++) {
        const code = randCode();
        try { const peer = await openPeer(PREFIX + 'party-' + code); P.code = code; hostSetup(peer, local, me); return code; }
        catch (e) { if (e.type !== 'unavailable-id') throw e; }
      }
      throw new Error('busy');
    },
    // bij een party aansluiten met een code
    async join(code, me) {
      reset();
      const peer = await openPeer();
      try { const conn = await dial(peer, 'party-' + code.toUpperCase()); guestSetup(peer, conn, me); }
      catch (e) { peer.destroy(); throw e; }
    },
    // publieke lobby: zoek een bestaande host, anders word je zelf host
    async joinPublic(local, me, onStatus) {
      reset();
      const peer = await openPeer();
      for (let k = 1; k <= PUBLIC_SLOTS; k++) {
        onStatus?.(k);
        try {
          const conn = await dial(peer, 'pub-' + k);
          const full = await new Promise((res) => {
            const t = setTimeout(() => res(false), 1500);
            conn.once('data', (d) => { if (d && d.t === 'full') { clearTimeout(t); res(true); } else { clearTimeout(t); res(false); conn.emit('data', d); } });
          });
          if (full) { conn.close(); continue; }
          P.isPublic = true;
          guestSetup(peer, conn, me);
          return 'guest';
        } catch (e) {
          if (e.type !== 'peer-unavailable') continue;
          // niemand op deze plek: probeer zelf host te worden
          try {
            const hp = await openPeer(PREFIX + 'pub-' + k);
            peer.destroy();
            P.isPublic = true; P.code = 'PUBLIC-' + k; P.inMatch = true;
            hostSetup(hp, local, me);
            return 'host';
          } catch (e2) { if (e2.type !== 'unavailable-id') throw e2; }
        }
      }
      peer.destroy();
      throw new Error('noslot');
    },
    leave,
    // jouw uiterlijk doorgeven aan de party
    setLook(me) {
      P.me = me;
      if (P.role === 'guest' && P.conn?.open) P.conn.send({ t: 'plook', ...me });
      if (P.role === 'host') { Object.assign(P.members[0], me); broadcastParty(); }
    },
    setReady(r) { if (P.role === 'guest' && P.conn?.open) P.conn.send({ t: 'pready', ready: r }); },
    setMap(map) { P.map = map; if (P.role === 'host') broadcastParty(); },
    // host: iedereen het spel in
    start() { if (P.role !== 'host') return; P.inMatch = true; for (const c of P.conns.values()) if (c.open) c.send({ t: 'pstart' }); broadcastParty(); },
    // gast: spelbericht naar de host
    sendGame(m) { if (P.conn?.open) P.conn.send(m); },
  };
}
