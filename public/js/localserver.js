// Spel-server die in de browser van de host draait (GitHub Pages / party / publieke lobby).
// Praat dezelfde berichtentaal als server.js. Meerdere spelers: elke speler is een "client" met een send-functie.
import { makeWorld, newBot, tickBot, DIFF } from './bots.js';
import { createLoot, hitDamage } from './items.js';

const KILLS_TO_WIN = 25, RESPAWN_MS = 3000, PROTECT_MS = 1500, DMG_BODY = 22, DMG_HEAD = 65, MAX_HUMANS = 16;
const ORDER = ['arena', 'haven', 'ruins', 'city', 'valley'];
const r2 = (v) => Math.round(v * 100) / 100;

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
  const players = new Map(); // id -> speler of bot
  const clients = new Map(); // client-id -> { send, player }
  let nextId = 1, matchOver = false;

  const out = (c, m) => { try { c.send(m); } catch {} };
  const emit = (m, except) => { for (const c of clients.values()) if (c.player && c.player !== except) out(c, m); };
  const humans = () => [...clients.values()].filter((c) => c.player).length;
  const pub = (p) => ({ id: p.id, name: p.name, hue: p.hue, skin: p.skin, outfit: p.outfit, kills: p.kills, deaths: p.deaths, hp: p.hp, alive: p.alive, ping: 0, bot: !!p.bot });
  const allInfo = () => [...players.values()].map(pub);
  const loot = createLoot({ emit: (m) => emit(m), sendTo: (p, m) => p.send?.(m) });
  let lootMap = null;
  const ensureLoot = () => { if (lootMap !== currentMap) { lootMap = currentMap; loot.reset(world); } };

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
    p.hp = 100; p.alive = true; p.sh = 0;
    if (!p.bot) loot.initPlayer(p);
    let drop = false;
    if (MAPS[currentMap].big && !p.bot) {
      const h = MAPS[currentMap].half * 0.75;
      p.pos = [(Math.random() * 2 - 1) * h, 110, (Math.random() * 2 - 1) * h]; drop = true;
      p.dropping = Date.now() + 45000; // tot je landt
    } else {
      p.pos = pickSpawn();
      if (p.bot) {
        // met veel bots: verspreid ze over de hele map in plaats van alleen de spawnpunten
        const f = (players.size > 20 || !world.free(p.pos[0], p.pos[2])) ? world.randomFree(p.pos[0], p.pos[2], players.size > 20 ? world.half : 12) || world.randomFree() : null;
        if (f) { p.pos[0] = f[0]; p.pos[2] = f[1]; }
        p.pos[1] = world.height(p.pos[0], p.pos[2]);
      }
    }
    p.protectedUntil = Date.now() + PROTECT_MS;
    if (p.ai) { p.ai.path = null; p.ai.target = null; }
    p.yaw = Math.atan2(p.pos[0], p.pos[2]);
    emit({ t: 'spawn', id: p.id, pos: p.pos, yaw: p.yaw, drop });
  }
  function applyHit(p, v, head, n = 1) {
    if (!v || !v.alive || v === p || matchOver || Date.now() < v.protectedUntil) return;
    if (p.bot && v.dropping > Date.now()) return;
    const dmg = p.bot ? Math.round((head ? DMG_HEAD : DMG_BODY) * (DIFF[config.diff]?.dmg ?? 1)) : hitDamage(loot.weapon(p), head, n);
    if (!dmg) return;
    loot.hurt(v, dmg);
    emit({ t: 'dmg', target: v.id, by: p.id, hp: v.hp, sh: v.sh, amount: dmg, head, from: p.pos });
    if (v.hp <= 0) {
      loot.onDeath(v);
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
    lootMap = currentMap; loot.reset(world);
    for (const p of players.values()) spawn(p);
  }
  function endMatch(w) {
    matchOver = true;
    const next = ORDER[(ORDER.indexOf(currentMap) + 1) % ORDER.length];
    emit({ t: 'matchEnd', winner: w.id, name: w.name, scores: allInfo(), next, nextName: MAPS[next].name });
    setTimeout(() => startRound(next), 9000);
  }
  function syncBots() {
    const want = humans() > 0 ? config.bots : 0;
    const bots = [...players.values()].filter((p) => p.bot);
    for (let i = bots.length; i < want; i++) {
      const b = newBot(nextId++); players.set(b.id, b);
      emit({ t: 'joined', player: pub(b) });
      spawn(b);
    }
    for (const b of bots.slice(want)) { players.delete(b.id); emit({ t: 'left', id: b.id }); }
  }
  function botShoot(b, target, hit, head) {
    const o = [b.pos[0] - Math.sin(b.yaw) * 0.6, b.pos[1] + 1.45, b.pos[2] - Math.cos(b.yaw) * 0.6].map(r2);
    const e = (hit ? [target.pos[0], target.pos[1] + (head ? 1.72 : 1.1), target.pos[2]]
      : [target.pos[0] + (Math.random() - 0.5) * 3, target.pos[1] + 0.3 + Math.random() * 2, target.pos[2] + (Math.random() - 0.5) * 3]).map(r2);
    emit({ t: 'shot', id: b.id, o, e });
    if (hit) applyHit(b, target, head);
  }

  let last = Date.now(), botTurn = 0;
  setInterval(() => {
    const now = Date.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!humans()) return;
    if (!matchOver) {
      botTurn++;
      loot.tick(now);
      for (const p of players.values()) {
        if (!p.bot) continue;
        if (p.danceUntil > now) { p.anim = 16 | (1 << 5); continue; }
        tickBot(p, dt, { world, players, diff: config.diff, now, shoot: botShoot });
      }
    }
    emit({ t: 'snap', p: [...players.values()].map((p) => [p.id, r2(p.pos[0]), r2(p.pos[1]), r2(p.pos[2]), r2(p.yaw), r2(p.pitch), p.anim, p.hp, p.alive ? 1 : 0, loot.held(p)]) });
  }, 50);
  setInterval(() => { if (humans()) emit({ t: 'scores', scores: allInfo() }); }, 2000);

  return {
    info: () => ({ lan: [], players: humans(), bots: config.bots, diff: config.diff, diffs: DIFF.map((d) => d.name), map: currentMap,
      mapName: MAPS[currentMap].name, maps: Object.fromEntries(ORDER.map((k) => [k, MAPS[k].name])), offline: true }),
    full: () => humans() >= MAX_HUMANS,
    async config(body) {
      if (body.map && MAPS[body.map] && body.map !== currentMap) {
        if (humans()) { emit({ t: 'chat', name: '', key: 'mapChosen', vars: { n: body.by || '?', m: MAPS[body.map].name } }); await startRound(body.map); }
        else { currentMap = body.map; world = await worldOf(body.map); }
      }
      if (Number.isFinite(body.bots)) config.bots = Math.max(0, Math.min(80, body.bots | 0));
      if (Number.isFinite(body.diff)) config.diff = Math.max(0, Math.min(2, body.diff | 0));
      syncBots();
      return this.info();
    },
    // een nieuwe verbinding (jezelf of een vriend via peer-to-peer). send(m) stuurt een bericht naar die speler.
    connect(cid, send) { clients.set(cid, { send, player: null }); },
    disconnect(cid) {
      const c = clients.get(cid); if (!c) return;
      clients.delete(cid);
      if (c.player) {
        players.delete(c.player.id);
        emit({ t: 'left', id: c.player.id });
        emit({ t: 'chat', name: '', key: 'leftMsg', vars: { n: c.player.name } });
      }
      syncBots();
    },
    receive(cid, m) {
      const c = clients.get(cid); if (!c || !m) return;
      const me = c.player;
      switch (m.t) {
        case 'join': {
          if (me) return;
          const p = { id: nextId++, name: String(m.name || 'Speler').replace(/[<>&"'`]/g, '').slice(0, 16) || 'Speler', hue: ((m.hue | 0) % 360 + 360) % 360,
            skin: String(m.skin || 'default').slice(0, 24), outfit: String(m.outfit || 'default').slice(0, 24),
            pos: [0, 0, 0], yaw: 0, pitch: 0, anim: 0, hp: 100, alive: false, kills: 0, deaths: 0, streak: 0, protectedUntil: 0, joined: true, lastHit: 0 };
          p.send = (msg) => out(c, msg);
          c.player = p; players.set(p.id, p);
          out(c, { t: 'welcome', id: p.id, players: allInfo(), killsToWin: KILLS_TO_WIN, map: currentMap });
          ensureLoot();
          out(c, { t: 'loot', l: loot.list() });
          emit({ t: 'joined', player: pub(p) }, p);
          emit({ t: 'chat', name: '', key: 'joinedMsg', vars: { n: p.name } });
          spawn(p); syncBots();
          break;
        }
        case 's': if (me && me.alive && Array.isArray(m.p)) { me.pos = m.p.slice(0, 3).map(Number); me.yaw = +m.y || 0; me.pitch = +m.x || 0; me.anim = m.a | 0; if (me.dropping && !(me.anim & 8)) me.dropping = 0; } break;
        case 'shot': if (me && me.alive) emit({ t: 'shot', id: me.id, o: m.o, e: m.e, w: m.w }, me); break;
        case 'hit': {
          if (!me || !me.alive) return;
          const w = loot.weapon(me); if (!w) return;
          const now = Date.now();
          const same = m.s != null && m.s === me.lastShot && w.def.pellets > 1;
          if (!same && now - me.lastHit < Math.max(56, w.def.rate * 600)) return;
          me.lastHit = now; me.lastShot = m.s;
          applyHit(me, players.get(m.target | 0), !!m.head, m.n);
          break;
        }
        case 'pick': case 'slot': case 'drop': case 'useStart': case 'useEnd':
          if (me) loot.handle(me, m);
          break;
        case 'chat': if (me) emit({ t: 'chat', name: me.name, hue: me.hue, text: String(m.text).replace(/[<>&"'`]/g, '').slice(0, 120) }); break;
        case 'skin':
          if (!me) return;
          if (m.skin) me.skin = String(m.skin).slice(0, 24); if (m.outfit) me.outfit = String(m.outfit).slice(0, 24);
          if (Number.isFinite(m.hue)) me.hue = ((m.hue | 0) % 360 + 360) % 360;
          emit({ t: 'scores', scores: allInfo() }); break;
        case 'ping': out(c, { t: 'pong', c: m.c }); break;
      }
    },
  };
}
