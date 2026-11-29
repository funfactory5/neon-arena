// Offline-modus: een mini-server die in de browser zelf draait (bijv. op GitHub Pages).
// Praat hetzelfde "berichtentaal" als server.js, maar dan alleen met jou en de bots.
import { makeWorld, newBot, tickBot, DIFF } from './bots.js';

const KILLS_TO_WIN = 25, RESPAWN_MS = 3000, PROTECT_MS = 1500, DMG_BODY = 22, DMG_HEAD = 65;
const ORDER = ['arena', 'haven', 'ruins', 'city', 'valley'];

export async function createLocalServer() {
  const MAPS = await (await fetch('assets/maps.json')).json();
  const worlds = {};
  async function worldOf(id) {
    if (!worlds[id]) {
      const data = await (await fetch(`assets/map_${id}_data.json`)).json();
      worlds[id] = makeWorld(data, MAPS[id].half || 40);
    }
    return worlds[id];
  }
  let currentMap = ORDER[Math.floor(Math.random() * ORDER.length)];
  let world = await worldOf(currentMap);
  const config = { bots: 6, diff: 1 };
  const players = new Map();
  let nextId = 1, matchOver = false, me = null, listener = () => {};
  const emit = (m) => setTimeout(() => listener(JSON.parse(JSON.stringify(m))), 0);
  const allInfo = () => [...players.values()].map((p) => ({ id: p.id, name: p.name, hue: p.hue, skin: p.skin, outfit: p.outfit, kills: p.kills, deaths: p.deaths, hp: p.hp, alive: p.alive, ping: 0, bot: !!p.bot }));

  function pickSpawn() {
    const SP = MAPS[currentMap].spawns;
    let best = SP[0], bd = -1;
    for (const s of SP) {
      let d = Infinity;
      for (const p of players.values()) if (p.alive) d = Math.min(d, (p.pos[0] - s[0]) ** 2 + (p.pos[2] - s[2]) ** 2);
      d += Math.random() * 40;
      if (d > bd) { bd = d; best = s; }
    }
    return [...best];
  }
  function spawn(p) {
    p.hp = 100; p.alive = true;
    let drop = false;
    if (MAPS[currentMap].big && !p.bot) {
      const h = MAPS[currentMap].half * 0.75;
      p.pos = [(Math.random() * 2 - 1) * h, 110, (Math.random() * 2 - 1) * h]; drop = true;
    } else {
      p.pos = pickSpawn();
      if (p.bot) {
        if (!world.free(p.pos[0], p.pos[2])) { const f = world.randomFree(p.pos[0], p.pos[2], 12) || world.randomFree(); if (f) { p.pos[0] = f[0]; p.pos[2] = f[1]; } }
        p.pos[1] = world.height(p.pos[0], p.pos[2]);
      }
    }
    p.protectedUntil = Date.now() + PROTECT_MS;
    if (p.ai) { p.ai.path = null; p.ai.target = null; }
    p.yaw = Math.atan2(p.pos[0], p.pos[2]);
    emit({ t: 'spawn', id: p.id, pos: p.pos, yaw: p.yaw, drop });
  }
  function applyHit(p, v, head) {
    if (!v || !v.alive || v === p || matchOver || Date.now() < v.protectedUntil) return;
    const dmg = head ? DMG_HEAD : DMG_BODY;
    v.hp = Math.max(0, v.hp - dmg);
    emit({ t: 'dmg', target: v.id, by: p.id, hp: v.hp, amount: dmg, head, from: p.pos });
    if (v.hp <= 0) {
      v.alive = false; v.deaths++; v.streak = 0; p.kills++; p.streak++;
      emit({ t: 'kill', killer: p.id, victim: v.id, head, streak: p.streak, scores: allInfo() });
      if (p.bot) p.danceUntil = Date.now() + 2200;
      setTimeout(() => { if (players.has(v.id) && !matchOver) spawn(v); }, RESPAWN_MS);
      if (p.kills >= KILLS_TO_WIN) endMatch(p);
    }
  }
  async function startRound(id) {
    currentMap = id; world = await worldOf(id); matchOver = false;
    for (const p of players.values()) { p.kills = 0; p.deaths = 0; p.streak = 0; }
    emit({ t: 'matchStart', scores: allInfo(), map: currentMap });
    for (const p of players.values()) spawn(p);
  }
  function endMatch(w) {
    matchOver = true;
    const next = ORDER[(ORDER.indexOf(currentMap) + 1) % ORDER.length];
    emit({ t: 'matchEnd', winner: w.id, name: w.name, scores: allInfo(), next, nextName: MAPS[next].name });
    setTimeout(() => startRound(next), 9000);
  }
  function syncBots() {
    const want = me ? config.bots : 0;
    const bots = [...players.values()].filter((p) => p.bot);
    for (let i = bots.length; i < want; i++) {
      const b = newBot(nextId++); players.set(b.id, b);
      emit({ t: 'joined', player: allInfo().find((x) => x.id === b.id) });
      spawn(b);
    }
    for (const b of bots.slice(want)) { players.delete(b.id); emit({ t: 'left', id: b.id }); }
  }
  function botShoot(b, target, hit, head) {
    const o = [b.pos[0] - Math.sin(b.yaw) * 0.6, b.pos[1] + 1.45, b.pos[2] - Math.cos(b.yaw) * 0.6];
    const e = hit ? [target.pos[0], target.pos[1] + (head ? 1.72 : 1.1), target.pos[2]]
      : [target.pos[0] + (Math.random() - 0.5) * 3, target.pos[1] + 0.3 + Math.random() * 2, target.pos[2] + (Math.random() - 0.5) * 3];
    emit({ t: 'shot', id: b.id, o, e });
    if (hit) applyHit(b, target, head);
  }

  let last = Date.now();
  setInterval(() => {
    const now = Date.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!me) return;
    if (!matchOver) for (const p of players.values()) {
      if (!p.bot) continue;
      if (p.danceUntil > now) { p.anim = 16 | (1 << 5); continue; }
      tickBot(p, dt, { world, players, diff: config.diff, now, shoot: botShoot });
    }
    listener({ t: 'snap', p: [...players.values()].map((p) => [p.id, p.pos[0], p.pos[1], p.pos[2], p.yaw, p.pitch, p.anim, p.hp, p.alive ? 1 : 0]) });
  }, 50);
  setInterval(() => { if (me) emit({ t: 'scores', scores: allInfo() }); }, 2000);

  return {
    offline: true,
    onMessage(fn) { listener = fn; },
    info: () => ({ lan: [], players: 0, bots: config.bots, diff: config.diff, diffs: DIFF.map((d) => d.name), map: currentMap,
      mapName: MAPS[currentMap].name, maps: Object.fromEntries(ORDER.map((k) => [k, MAPS[k].name])), offline: true }),
    async config(body) {
      if (body.map && MAPS[body.map] && body.map !== currentMap) { if (me) await startRound(body.map); else { currentMap = body.map; world = await worldOf(body.map); } }
      if (Number.isFinite(body.bots)) config.bots = Math.max(0, Math.min(12, body.bots | 0));
      if (Number.isFinite(body.diff)) config.diff = Math.max(0, Math.min(2, body.diff | 0));
      syncBots();
      return this.info();
    },
    // bericht van de speler (zelfde als via de websocket)
    receive(m) {
      switch (m.t) {
        case 'join':
          me = { id: nextId++, name: String(m.name || 'Speler').slice(0, 16), hue: m.hue | 0, skin: m.skin, outfit: m.outfit,
            pos: [0, 0, 0], yaw: 0, pitch: 0, anim: 0, hp: 100, alive: false, kills: 0, deaths: 0, streak: 0, protectedUntil: 0, joined: true };
          players.set(me.id, me);
          emit({ t: 'welcome', id: me.id, players: allInfo(), killsToWin: KILLS_TO_WIN, map: currentMap });
          spawn(me); syncBots();
          break;
        case 's': if (me.alive && Array.isArray(m.p)) { me.pos = m.p.slice(0, 3).map(Number); me.yaw = +m.y || 0; me.pitch = +m.x || 0; me.anim = m.a | 0; } break;
        case 'hit': applyHit(me, players.get(m.target | 0), !!m.head); break;
        case 'chat': emit({ t: 'chat', name: me.name, hue: me.hue, text: String(m.text).slice(0, 120) }); break;
        case 'skin':
          if (m.skin) me.skin = m.skin; if (m.outfit) me.outfit = m.outfit; if (Number.isFinite(m.hue)) me.hue = m.hue;
          emit({ t: 'scores', scores: allInfo() }); break;
        case 'ping': emit({ t: 'pong', c: m.c }); break;
      }
    },
  };
}
