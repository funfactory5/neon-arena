// NEON ARENA - multiplayer server
// Start met:  npm start   (daarna open http://localhost:3000)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { makeWorld, newBot, tickBot, DIFF } from './public/js/bots.js';
import { createLoot, hitDamage, WEAPONS } from './public/js/items.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const TICK = 20;               // snapshots per seconde
const KILLS_TO_WIN = 25;
const RESPAWN_MS = 3000;
const PROTECT_MS = 1500;
const MAX_HP = 100;
const DMG_BODY = 22;
const DMG_HEAD = 65;
const MIN_HIT_INTERVAL = 70;   // ms, anti-cheat: max vuursnelheid

// maps + spawnpunten + botsblokken komen uit Blender (blender/build_assets.py)
const ASSETS = path.join(__dirname, 'public', 'assets');
const MAPS = JSON.parse(fs.readFileSync(path.join(ASSETS, 'maps.json'), 'utf8'));
const MAP_ORDER = ['arena', 'haven', 'ruins', 'city', 'valley'].filter((m) => MAPS[m]);
const worlds = {};
function worldOf(id) {
  if (!worlds[id]) {
    const data = JSON.parse(fs.readFileSync(path.join(ASSETS, `map_${id}_data.json`), 'utf8'));
    worlds[id] = makeWorld(data, MAPS[id].half || 40);
  }
  return worlds[id];
}
let mapIdx = Math.floor(Math.random() * MAP_ORDER.length);
let currentMap = MAP_ORDER[mapIdx];
let world = worldOf(currentMap);
const config = { bots: 0, diff: 1 }; // aantal NPC's en moeilijkheid (kies je in de lobby)

// ------------------------------------------------------------ accounts (bewaard in data/accounts.json)
const DATA_DIR = path.join(__dirname, 'data');
const ACC_FILE = path.join(DATA_DIR, 'accounts.json');
let accounts = {};
try { accounts = JSON.parse(fs.readFileSync(ACC_FILE, 'utf8')); } catch {}
const sessions = new Map(); // token -> gebruikersnaam (ook bewaard, zodat je ingelogd blijft na een herstart)
for (const [u, a] of Object.entries(accounts)) for (const tok of a.tokens || []) sessions.set(tok, u);
let saveTimer = null;
function saveAccounts() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(ACC_FILE, JSON.stringify(accounts));
  }, 500);
}
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
function newSession(user) {
  const tok = crypto.randomBytes(24).toString('hex');
  sessions.set(tok, user);
  const a = accounts[user];
  a.tokens = [...(a.tokens || []), tok].slice(-5);
  for (const [k, u] of sessions) if (u === user && !a.tokens.includes(k)) sessions.delete(k);
  saveAccounts();
  return tok;
}

async function api(url, body) {
  const user = String(body.user || '').trim().toLowerCase();
  if (url === '/api/register') {
    if (!/^[a-z0-9_]{3,16}$/.test(user)) return { error: 'Naam: 3-16 tekens, alleen letters, cijfers en _' };
    if (String(body.pass || '').length < 4) return { error: 'Wachtwoord moet minstens 4 tekens zijn' };
    if (accounts[user]) return { error: 'Die naam is al bezet' };
    const salt = crypto.randomBytes(12).toString('hex');
    accounts[user] = { salt, hash: hashPw(String(body.pass), salt), display: String(body.user).trim().slice(0, 16), profile: body.profile || null, created: Date.now() };
    saveAccounts();
    return { token: newSession(user), user: accounts[user].display, profile: accounts[user].profile };
  }
  if (url === '/api/login') {
    const a = accounts[user];
    if (!a || hashPw(String(body.pass || ''), a.salt) !== a.hash) return { error: 'Naam of wachtwoord klopt niet' };
    return { token: newSession(user), user: a.display, profile: a.profile };
  }
  if (url === '/api/me') {
    const u = sessions.get(body.token);
    if (!u || !accounts[u]) return { error: 'Niet ingelogd' };
    return { user: accounts[u].display, profile: accounts[u].profile };
  }
  if (url === '/api/save') {
    const u = sessions.get(body.token);
    if (!u || !accounts[u]) return { error: 'Niet ingelogd' };
    const prof = body.profile;
    if (!prof || typeof prof !== 'object' || JSON.stringify(prof).length > 20000) return { error: 'Ongeldig profiel' };
    accounts[u].profile = prof;
    saveAccounts();
    return { ok: true };
  }
  if (url === '/api/config') {
    if (body.map && MAPS[body.map]) chooseMap(body.map, sanitize(body.by, 16));
    if (Number.isFinite(body.bots)) config.bots = Math.max(0, Math.min(80, body.bots | 0));
    if (Number.isFinite(body.diff)) config.diff = Math.max(0, Math.min(2, body.diff | 0));
    syncBots();
    return info();
  }
  return { error: 'Onbekend' };
}

// ------------------------------------------------------------ static files
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon',
};
const ROOTS = [
  ['/three/', path.join(__dirname, 'node_modules', 'three')],
  ['/', path.join(__dirname, 'public')],
];

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/vEthernet|WSL|VirtualBox|VMware|Hyper-V|Loopback|Bluetooth/i.test(name)) continue;
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) out.push(a.address);
    }
  }
  return out.sort((x, y) => (y.startsWith('192.168.') ? 1 : 0) - (x.startsWith('192.168.') ? 1 : 0));
}
const humans = () => [...players.values()].filter((p) => !p.bot).length;
function info() {
  return {
    lan: lanAddresses().map((ip) => `http://${ip}:${PORT}`), players: humans(), bots: config.bots, diff: config.diff,
    diffs: DIFF.map((d) => d.name), map: currentMap, mapName: MAPS[currentMap].name,
    maps: Object.fromEntries(MAP_ORDER.map((k) => [k, MAPS[k].name])),
  };
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/info') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    res.end(JSON.stringify(info()));
    return;
  }
  if (url.startsWith('/api/') && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 40000) req.destroy(); });
    req.on('end', async () => {
      let out;
      try { out = await api(url, JSON.parse(body || '{}')); } catch { out = { error: 'Fout in verzoek' }; }
      res.writeHead(out.error ? 400 : 200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(out));
    });
    return;
  }
  for (const [prefix, dir] of ROOTS) {
    if (!url.startsWith(prefix)) continue;
    let file = path.normalize(path.join(dir, url.slice(prefix.length)));
    if (!file.startsWith(dir)) break; // path traversal beveiliging
    if (url.endsWith('/')) file = path.join(file, 'index.html');
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
    return;
  }
  res.writeHead(404); res.end('Not found');
});

// ------------------------------------------------------------ game state
const wss = new WebSocketServer({ server, path: '/ws' });
const players = new Map(); // id -> speler (mens of bot)
let nextId = 1;
let matchOver = false;

const HUES = [0, 30, 55, 120, 160, 190, 220, 265, 300, 330];
const BOT_GUN = { def: WEAPONS.ar, r: 0 };
const loot = createLoot({ emit: (m) => broadcast(m), sendTo: (p, m) => send(p.ws, m) });
let lootMap = null;
function ensureLoot() { if (lootMap !== currentMap) { lootMap = currentMap; loot.reset(world); } }

function send(ws, msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function broadcast(msg, except) {
  const s = JSON.stringify(msg);
  for (const p of players.values()) if (p !== except && p.ws && p.ws.readyState === 1) p.ws.send(s);
}
const allInfo = () => [...players.values()].map(publicInfo);
function publicInfo(p) {
  return { id: p.id, name: p.name, hue: p.hue, skin: p.skin, outfit: p.outfit, kills: p.kills, deaths: p.deaths, hp: p.hp, alive: p.alive, ping: p.ping, bot: !!p.bot };
}

function pickSpawn() {
  // kies de spawn die het verst van levende spelers ligt
  const SP = MAPS[currentMap].spawns;
  let best = SP[0], bestD = -1;
  for (const s of SP) {
    let d = Infinity;
    for (const p of players.values()) {
      if (!p.alive) continue;
      const dx = p.pos[0] - s[0], dz = p.pos[2] - s[2];
      d = Math.min(d, dx * dx + dz * dz);
    }
    d += Math.random() * 40;
    if (d > bestD) { bestD = d; best = s; }
  }
  return [...best];
}

function spawn(p) {
  p.hp = MAX_HP;
  p.alive = true;
  p.sh = 0;
  if (!p.bot) loot.initPlayer(p);
  let drop = false;
  if (MAPS[currentMap].big && !p.bot) {
    // grote map: spring uit de lucht boven een willekeurige plek
    const h = MAPS[currentMap].half * 0.75;
    p.pos = [(Math.random() * 2 - 1) * h, 110, (Math.random() * 2 - 1) * h];
    drop = true;
    p.dropping = Date.now() + 45000; // tot je landt
  } else {
    p.pos = pickSpawn();
    if (p.bot) {
      if (!world.free(p.pos[0], p.pos[2])) { const f = world.randomFree(p.pos[0], p.pos[2], 12) || world.randomFree(); if (f) { p.pos[0] = f[0]; p.pos[2] = f[1]; } }
      p.pos[1] = world.height(p.pos[0], p.pos[2]);
    }
  }
  p.protectedUntil = Date.now() + PROTECT_MS;
  if (p.ai) { p.ai.path = null; p.ai.target = null; }
  const yaw = Math.atan2(p.pos[0], p.pos[2]); // kijk naar het midden
  p.yaw = yaw;
  broadcast({ t: 'spawn', id: p.id, pos: p.pos, yaw, drop });
}

function sanitize(str, max) {
  return String(str || '').replace(/[<>&"'`]/g, '').trim().slice(0, max);
}

// schade (gebruikt door spelers en bots)
function applyHit(p, v, head, n = 1) {
  if (!v || !v.alive || v === p || matchOver || Date.now() < v.protectedUntil) return;
  if (p.bot && v.dropping > Date.now()) return;
    const dmg = p.bot ? Math.round((head ? DMG_HEAD : DMG_BODY) * (DIFF[config.diff]?.dmg ?? 1)) : hitDamage(loot.weapon(p), head, n);
  if (!dmg) return;
  loot.hurt(v, dmg);
  broadcast({ t: 'dmg', target: v.id, by: p.id, hp: v.hp, sh: v.sh, amount: dmg, head, from: p.pos });
  if (v.hp <= 0) {
    loot.onDeath(v);
    v.alive = false;
    v.deaths++; v.streak = 0;
    p.kills++; p.streak++;
    broadcast({ t: 'kill', killer: p.id, victim: v.id, head, streak: p.streak, scores: allInfo() });
    if (p.bot) p.danceUntil = Date.now() + 2200; // bots dansen even na een kill
    setTimeout(() => { if (players.has(v.id) && !matchOver) spawn(v); }, RESPAWN_MS);
    if (p.kills >= KILLS_TO_WIN) endMatch(p);
  }
}

wss.on('connection', (ws) => {
  const p = {
    id: nextId++, ws, name: 'Speler', hue: HUES[(nextId) % HUES.length],
    skin: 'default', outfit: 'default', pos: [0, 0, 0], yaw: 0, pitch: 0, anim: 0, hp: MAX_HP, alive: false,
    kills: 0, deaths: 0, streak: 0, lastHit: 0, protectedUntil: 0, joined: false, ping: 0,
  };

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    switch (m.t) {
      case 'join': {
        if (p.joined) return;
        p.joined = true;
        p.name = sanitize(m.name, 16) || `Speler${p.id}`;
        if (Number.isFinite(m.hue)) p.hue = ((m.hue % 360) + 360) % 360;
        p.skin = sanitize(m.skin, 24) || 'default';
        p.outfit = sanitize(m.outfit, 24) || 'default';
        players.set(p.id, p);
        p.send = (msg) => send(ws, msg);
        send(ws, { t: 'welcome', id: p.id, players: allInfo(), killsToWin: KILLS_TO_WIN, map: currentMap });
        ensureLoot();
        send(ws, { t: 'loot', l: loot.list() });
        broadcast({ t: 'joined', player: publicInfo(p) }, p);
        broadcast({ t: 'chat', name: '', key: 'joinedMsg', vars: { n: p.name } });
        spawn(p);
        syncBots();
        break;
      }
      case 's': { // state update
        if (!p.joined || !Array.isArray(m.p)) return;
        if (p.alive) {
          p.pos = m.p.slice(0, 3).map(Number);
          p.yaw = +m.y || 0; p.pitch = +m.x || 0; p.anim = m.a | 0;
          if (p.dropping && !(p.anim & 8)) p.dropping = 0; // geland
        }
        break;
      }
      case 'shot': { // alleen visueel: tracer voor anderen
        if (!p.joined || !p.alive) return;
        broadcast({ t: 'shot', id: p.id, o: m.o, e: m.e, w: m.w }, p);
        break;
      }
      case 'hit': {
        if (!p.joined || !p.alive) return;
        const w = loot.weapon(p);
        if (!w) return;
        // anti-cheat: niet sneller dan het wapen kan (hagel mag meerdere treffers per schot)
        const now = Date.now();
        const same = m.s != null && m.s === p.lastShot && w.def.pellets > 1;
        if (!same && now - p.lastHit < Math.max(MIN_HIT_INTERVAL * 0.8, w.def.rate * 1000 * 0.6)) return;
        p.lastHit = now; p.lastShot = m.s;
        const v = players.get(m.target | 0);
        if (!v) return;
        const dx = v.pos[0] - p.pos[0], dy = v.pos[1] - p.pos[1], dz = v.pos[2] - p.pos[2];
        if (dx * dx + dy * dy + dz * dz > (w.def.range + 15) ** 2) return;
        applyHit(p, v, !!m.head, m.n);
        break;
      }
      case 'pick': case 'slot': case 'drop': case 'useStart': case 'useEnd':
        if (p.joined) loot.handle(p, m);
        break;
      case 'chat': {
        if (!p.joined) return;
        const text = sanitize(m.text, 120);
        if (text) broadcast({ t: 'chat', name: p.name, hue: p.hue, text });
        break;
      }
      case 'skin': {
        if (!p.joined) return;
        if (m.skin) p.skin = sanitize(m.skin, 24) || 'default';
        if (m.outfit) p.outfit = sanitize(m.outfit, 24) || 'default';
        if (Number.isFinite(m.hue)) p.hue = ((m.hue % 360) + 360) % 360;
        broadcast({ t: 'scores', scores: allInfo() });
        break;
      }
      case 'ping': send(ws, { t: 'pong', c: m.c }); break;
      case 'rtt': p.ping = Math.min(999, m.v | 0); break;
    }
  });

  ws.on('close', () => {
    if (!players.has(p.id)) return;
    players.delete(p.id);
    broadcast({ t: 'left', id: p.id });
    broadcast({ t: 'chat', name: '', key: 'leftMsg', vars: { n: p.name } });
    syncBots();
  });
});

// ------------------------------------------------------------ map kiezen / wisselen
function startRound(id) {
  currentMap = id; mapIdx = MAP_ORDER.indexOf(id);
  world = worldOf(id);
  matchOver = false;
  for (const p of players.values()) { p.kills = 0; p.deaths = 0; p.streak = 0; }
  broadcast({ t: 'matchStart', scores: allInfo(), map: currentMap });
  lootMap = currentMap; loot.reset(world);
  for (const p of players.values()) spawn(p);
}
function chooseMap(id, by) {
  if (id === currentMap) return;
  if (humans() === 0) { currentMap = id; mapIdx = MAP_ORDER.indexOf(id); world = worldOf(id); return; }
  broadcast({ t: 'chat', name: '', key: 'mapChosen', vars: { n: by || '?', m: MAPS[id].name } });
  startRound(id);
}
function endMatch(winner) {
  matchOver = true;
  const next = MAP_ORDER[(mapIdx + 1) % MAP_ORDER.length];
  broadcast({ t: 'matchEnd', winner: winner.id, name: winner.name, scores: allInfo(), next, nextName: MAPS[next].name });
  setTimeout(() => startRound(next), 9000);
}

// ------------------------------------------------------------ bots
function syncBots() {
  const want = humans() > 0 ? config.bots : 0; // zonder echte spelers geen bots
  const bots = [...players.values()].filter((p) => p.bot);
  for (let i = bots.length; i < want; i++) {
    const b = newBot(nextId++);
    players.set(b.id, b);
    broadcast({ t: 'joined', player: publicInfo(b) });
    spawn(b);
  }
  for (const b of bots.slice(want)) { players.delete(b.id); broadcast({ t: 'left', id: b.id }); }
}
function botShoot(b, target, hit, head) {
  const muzzle = [b.pos[0] - Math.sin(b.yaw) * 0.6, b.pos[1] + 1.45, b.pos[2] - Math.cos(b.yaw) * 0.6];
  let end;
  if (hit) end = [target.pos[0], target.pos[1] + (head ? 1.72 : 1.1), target.pos[2]];
  else end = [target.pos[0] + (Math.random() - 0.5) * 3, target.pos[1] + 0.3 + Math.random() * 2, target.pos[2] + (Math.random() - 0.5) * 3];
  broadcast({ t: 'shot', id: b.id, o: muzzle.map((v) => +v.toFixed(2)), e: end.map((v) => +v.toFixed(2)) });
  if (hit) applyHit(b, target, head);
}
let lastBotTick = Date.now();
setInterval(() => {
  const now = Date.now(), dt = Math.min(0.1, (now - lastBotTick) / 1000);
  lastBotTick = now;
  if (matchOver) return;
  if (humans()) loot.tick(now);
  for (const p of players.values()) {
    if (!p.bot) continue;
    if (p.danceUntil > now) { p.anim = 16 | (1 << 5); continue; }
    tickBot(p, dt, { world, players, diff: config.diff, now, shoot: botShoot });
  }
}, 1000 / TICK);

// ------------------------------------------------------------ snapshots
setInterval(() => {
  if (players.size === 0) return;
  const list = [];
  for (const p of players.values()) {
    list.push([p.id, +p.pos[0].toFixed(3), +p.pos[1].toFixed(3), +p.pos[2].toFixed(3),
      +p.yaw.toFixed(3), +p.pitch.toFixed(3), p.anim, p.hp, p.alive ? 1 : 0, loot.held(p)]);
  }
  broadcast({ t: 'snap', p: list });
}, 1000 / TICK);

setInterval(() => broadcast({ t: 'scores', scores: allInfo() }), 2000);

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  ███ NEON ARENA server draait ███\n');
  console.log(`  Jij:      http://localhost:${PORT}`);
  for (const ip of lanAddresses()) console.log(`  Vrienden (zelfde wifi): http://${ip}:${PORT}`);
  console.log('\n  Vrienden via internet? Zie README.md\n');
});
