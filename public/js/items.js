// Wapens, heals, munitie en de loot-verdeling op de map.
// Gedeeld door server.js (Node) en localserver.js (browser), en de tabellen ook door het spel zelf.

// zeldzaamheid van loot: grijs, groen, blauw, paars, goud
export const LOOT_RAR = ['#b4bcc6', '#3fdc5a', '#2ea4ff', '#c35cff', '#ffb52e'];
export const DMG_MULT = [1, 1.06, 1.12, 1.19, 1.26];
export const RELOAD_MULT = [1, 0.95, 0.9, 0.85, 0.8];

// dmg = schade per kogel (lichaam), head = vermenigvuldiger bij headshot
export const WEAPONS = {
  pistol:  { dmg: 24, head: 2.0, rate: 0.17,  auto: false, mag: 16, reload: 1.3, spread: 0.012, ads: 0.004, pellets: 1, range: 180, ammo: 'light',  recoil: 0.016, fov: 62, name: 'P-12 Vector' },
  smg:     { dmg: 15, head: 1.75, rate: 0.068, auto: true,  mag: 30, reload: 1.9, spread: 0.024, ads: 0.012, pellets: 1, range: 140, ammo: 'light',  recoil: 0.008, fov: 60, name: 'Hornet SMG' },
  ar:      { dmg: 22, head: 2.2, rate: 0.095, auto: true,  mag: 30, reload: 1.6, spread: 0.012, ads: 0.0012, pellets: 1, range: 250, ammo: 'medium', recoil: 0.013, fov: 52, name: 'VX-9 Pulse Rifle' },
  shotgun: { dmg: 10, head: 1.6, rate: 0.9,   auto: false, mag: 5,  reload: 2.6, spread: 0.075, ads: 0.055, pellets: 9, range: 45,  ammo: 'shells', recoil: 0.06,  fov: 64, name: 'Breaker Pump' },
  sar:     { dmg: 24, head: 2.0, rate: 0.16,  auto: true,  mag: 20, reload: 2.0, spread: 0.014, ads: 0.0004, pellets: 1, range: 320, ammo: 'medium', recoil: 0.015, fov: 30, name: 'Hawk Scoped Rifle', scope: true },
  sniper:  { dmg: 100, head: 2.0, rate: 1.5,  auto: false, mag: 4,  reload: 2.4, spread: 0.06,  ads: 0.0,   pellets: 1, range: 420, ammo: 'heavy',  recoil: 0.08,  fov: 20, name: 'Longshot .50', scope: true },
};
export const WEAPON_IDS = Object.keys(WEAPONS);

// hp = levens erbij (tot cap), sh = schild erbij (tot cap), time = seconden gebruiken
export const HEALS = {
  bandage:   { hp: 15,  cap: 75,  time: 3,   stack: 15, give: 5, icon: '🩹' },
  medkit:    { hp: 100, cap: 100, time: 7,   stack: 3,  give: 1, icon: '⛑️' },
  shield:    { sh: 25,  cap: 50,  time: 2,   stack: 6,  give: 3, icon: '🧪' },
  bigshield: { sh: 50,  cap: 100, time: 5,   stack: 3,  give: 1, icon: '🛡️' },
};
export const HEAL_IDS = Object.keys(HEALS);

export const AMMO = { light: { give: 36, color: '#9fd4ff' }, medium: { give: 30, color: '#7dff9a' }, shells: { give: 10, color: '#ff8a5c' }, heavy: { give: 8, color: '#ffd84d' } };
export const AMMO_IDS = Object.keys(AMMO);
export const MAX_SHIELD = 100;
export const SLOTS = 5;
export const START_AMMO = { light: 32, medium: 90, shells: 0, heavy: 0 };

const pickW = (w) => { let s = 0; for (const v of w) s += v; let r = Math.random() * s; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; } return 0; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const r2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ loot op de server
// emit(m) = naar iedereen, sendTo(p, m) = naar een speler
export function createLoot({ emit, sendTo }) {
  const items = new Map();
  let nextId = 1, world = null, target = 0, chestTarget = 0, lastFill = 0;

  const ser = (it) => [it.id, it.k, it.t, it.r, it.n, r2(it.x), r2(it.y), r2(it.z)];
  const list = () => [...items.values()].map(ser);
  function put(it, x, z, drop) {
    it.x = x; it.z = z; it.y = world.height(x, z);
    it.id = nextId++; it.drop = drop ? Date.now() : 0;
    items.set(it.id, it);
    return it;
  }
  function randItem(chest) {
    const kind = chest ? 'w' : ['w', 'h', 'a'][pickW([45, 30, 25])];
    if (kind === 'w') {
      const t = pick(WEAPON_IDS);
      const r = pickW(chest ? [0, 30, 35, 25, 10] : [40, 30, 18, 9, 3]);
      return { k: 'w', t, r, n: 1 };
    }
    if (kind === 'h') { const t = HEAL_IDS[pickW([40, 12, 35, 13])]; return { k: 'h', t, r: 0, n: HEALS[t].give }; }
    const t = pick(AMMO_IDS); return { k: 'a', t, r: 0, n: AMMO[t].give };
  }
  const count = (chest) => { let n = 0; for (const it of items.values()) if (!it.drop && (it.k === 'c') === chest) n++; return n; };
  // vult de map aan tot het doel; geeft de nieuwe items terug
  function fill(max) {
    const added = [];
    let floor = count(false), chests = count(true);
    while ((floor < target || chests < chestTarget) && added.length < max) {
      const f = world.randomFree(); if (!f) break;
      if (chests < chestTarget) { added.push(put({ k: 'c', t: 'chest', r: 3, n: 1 }, f[0], f[1])); chests++; }
      else { added.push(put(randItem(false), f[0], f[1])); floor++; }
    }
    return added;
  }
  function reset(w) {
    world = w; items.clear();
    const area = (w.half * 2) ** 2;
    target = Math.round(Math.max(22, Math.min(260, area / 620)));
    chestTarget = Math.round(Math.max(4, Math.min(45, area / 3600)));
    fill(1e9);
    emit({ t: 'loot', l: list() });
  }
  // rond een plek neerleggen (kist openen, iemand gaat dood)
  function scatter(list, x, z) {
    const out = [];
    list.forEach((it, i) => {
      const a = (i / list.length) * Math.PI * 2 + Math.random() * 0.5, d = 0.9 + Math.random() * 0.6;
      let nx = x + Math.cos(a) * d, nz = z + Math.sin(a) * d;
      if (!world.free(nx, nz)) { nx = x; nz = z; }
      out.push(put(it, nx, nz, true));
    });
    if (out.length) emit({ t: 'lootAdd', l: out.map(ser) });
  }
  function del(id, by, chest) { items.delete(id); emit({ t: 'lootDel', id, by, c: chest ? 1 : 0 }); }

  function sendInv(p) { if (!p.bot) sendTo(p, { t: 'inv', inv: p.inv, sel: p.sel, sh: p.sh, hp: p.hp }); }
  function initPlayer(p) {
    // start: geweer met scope (groen) + pistool
    p.inv = [{ k: 'w', t: 'sar', r: 1, n: 1 }, { k: 'w', t: 'pistol', r: 0, n: 1 }, null, null, null];
    p.sel = 0; p.sh = 0; p.use = null;
    sendInv(p);
  }
  function weapon(p) {
    const s = p.inv?.[p.sel];
    return s && s.k === 'w' ? { def: WEAPONS[s.t], r: s.r, t: s.t } : null;
  }
  // wat de speler in de hand heeft, voor de snapshot (-1 = geen wapen)
  const held = (p) => { if (p.bot) return 2; const s = p.inv?.[p.sel]; return s?.k === 'w' ? WEAPON_IDS.indexOf(s.t) : s ? 10 + HEAL_IDS.indexOf(s.t) : -1; };

  // schade: eerst het schild, dan je levens
  function hurt(v, amount) {
    const s = Math.min(v.sh || 0, amount);
    v.sh = (v.sh || 0) - s;
    v.hp = Math.max(0, v.hp - (amount - s));
    v.use = null;
  }
  function onDeath(p) {
    const drop = [];
    if (p.inv) for (const s of p.inv) if (s) drop.push({ ...s });
    if (p.bot) {
      drop.push({ k: 'a', t: pick(AMMO_IDS), r: 0, n: AMMO.medium.give });
      if (Math.random() < 0.4) { const t = pick(HEAL_IDS); drop.push({ k: 'h', t, r: 0, n: HEALS[t].give }); }
      if (Math.random() < 0.25) drop.push({ k: 'w', t: pick(WEAPON_IDS), r: pickW([30, 35, 22, 10, 3]), n: 1 });
    } else drop.push({ k: 'a', t: weapon(p)?.def.ammo || 'light', r: 0, n: 20 });
    if (p.inv) p.inv = [null, null, null, null, null];
    p.use = null;
    scatter(drop, p.pos[0], p.pos[2]);
  }

  function addToInv(p, it) {
    if (it.k === 'h') {
      // eerst bij een stapel van hetzelfde
      for (const s of p.inv) if (s && s.k === 'h' && s.t === it.t && s.n < HEALS[it.t].stack) {
        const room = HEALS[it.t].stack - s.n, m = Math.min(room, it.n);
        s.n += m; it.n -= m;
        if (it.n <= 0) return null;
      }
    }
    const free = p.inv.indexOf(null);
    if (free >= 0) { p.inv[free] = { k: it.k, t: it.t, r: it.r, n: it.n }; if (!p.inv[p.sel]) p.sel = free; return null; }
    // vol: wissel met wat je vasthoudt
    const old = p.inv[p.sel];
    p.inv[p.sel] = { k: it.k, t: it.t, r: it.r, n: it.n };
    return old;
  }

  function handle(p, m, now = Date.now()) {
    if (!p.inv) return false;
    switch (m.t) {
      case 'pick': {
        const it = items.get(m.id | 0);
        if (!it || !p.alive) return true;
        const dx = it.x - p.pos[0], dz = it.z - p.pos[2];
        if (dx * dx + dz * dz > 4 * 4 || Math.abs(it.y - p.pos[1]) > 3) return true;
        if (it.k === 'c') {
          del(it.id, p.id, true);
          const l = [randItem(true), randItem(false), { k: 'a', t: pick(AMMO_IDS), r: 0, n: 0 }];
          l[2].n = AMMO[l[2].t].give;
          if (l[1].k === 'w') { const t = pick(HEAL_IDS); l[1] = { k: 'h', t, r: 0, n: HEALS[t].give }; }
          scatter(l, it.x, it.z);
          return true;
        }
        if (it.k === 'a') { del(it.id, p.id); sendTo(p, { t: 'ammo', a: it.t, n: it.n }); return true; }
        const n0 = it.n;
        const back = addToInv(p, it);
        if (it.k === 'h' && it.n > 0 && it.n < n0 && !back && p.inv.indexOf(null) < 0 && p.inv.some((s) => s.t === it.t)) {
          // stapel vol: de rest blijft liggen
          emit({ t: 'lootDel', id: it.id, by: p.id }); items.delete(it.id);
          scatter([{ ...it }], it.x, it.z);
        } else {
          del(it.id, p.id);
          if (back) scatter([back], p.pos[0], p.pos[2]);
        }
        sendInv(p);
        return true;
      }
      case 'slot': {
        const i = m.i | 0;
        if (i >= 0 && i < SLOTS) { p.sel = i; p.use = null; }
        return true;
      }
      case 'drop': {
        const s = p.inv[p.sel];
        if (!s || !p.alive) return true;
        p.inv[p.sel] = null;
        scatter([s], p.pos[0] - Math.sin(p.yaw) * 1.2, p.pos[2] - Math.cos(p.yaw) * 1.2);
        sendInv(p);
        return true;
      }
      case 'useStart': {
        const s = p.inv[p.sel];
        if (s && s.k === 'h' && p.alive) p.use = { t: s.t, at: now, slot: p.sel };
        return true;
      }
      case 'useEnd': {
        const u = p.use; p.use = null;
        const s = p.inv[p.sel];
        if (!u || !s || s.k !== 'h' || s.t !== u.t || u.slot !== p.sel || !p.alive) { sendInv(p); return true; }
        const h = HEALS[s.t];
        if (now - u.at < h.time * 1000 * 0.85) { sendInv(p); return true; }
        if (h.hp) p.hp = Math.max(p.hp, Math.min(h.cap, p.hp + h.hp));
        if (h.sh) p.sh = Math.max(p.sh, Math.min(h.cap, p.sh + h.sh));
        if (--s.n <= 0) p.inv[p.sel] = null;
        sendInv(p);
        emit({ t: 'heal', id: p.id, hp: p.hp, sh: p.sh });
        return true;
      }
    }
    return false;
  }

  // af en toe: oude gevallen spullen weg en de map weer aanvullen
  function tick(now = Date.now()) {
    if (!world || now - lastFill < 15000) return;
    lastFill = now;
    for (const it of [...items.values()]) if (it.drop && now - it.drop > 150000) del(it.id, 0);
    const added = fill(8);
    if (added.length) emit({ t: 'lootAdd', l: added.map(ser) });
  }

  return { reset, list, initPlayer, sendInv, weapon, held, hurt, onDeath, handle, tick };
}

// schade van een treffer (spelers met hun wapen, bots met een standaard-geweer)
export function hitDamage(w, head, n) {
  if (!w) return 0;
  const k = Math.max(1, Math.min(w.def.pellets, n | 0 || 1));
  return Math.round(w.def.dmg * (head ? w.def.head : 1) * DMG_MULT[w.r] * k);
}
