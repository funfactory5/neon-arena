// NPC's (bots) voor de server: lopen met A* over een looprooster, zoeken dekking-loze routes,
// kijken of ze iemand kunnen zien (zichtlijn tegen muren en terrein) en schieten met een trefkans.

const BOT_NAMES = ['Henk', 'Bram', 'Sanne', 'Fleur', 'Daan', 'Joep', 'Lotte', 'Mila', 'Sem', 'Noor', 'Teun', 'Femke', 'Ruben', 'Iris', 'Stijn', 'Yara'];
const OUTFITS = ['default', 'woestijn', 'bos', 'arctisch', 'stad', 'kobalt', 'roest', 'jade', 'schaduw', 'neon', 'gletsjer', 'gif'];
const SKINS = ['default', 'woestijn', 'bos', 'sneeuw', 'nacht', 'kobalt', 'bloed', 'jade', 'amethist'];
// moeilijkheid: reactietijd (s), tijd tussen schoten (s), basis-trefkans, kans op headshot, zichtafstand-factor
export const DIFF = [
  { name: 'Makkelijk', react: 1.2, fire: 0.6, hit: 0.07, head: 0.02, sight: 0.5, dmg: 0.5 },
  { name: 'Normaal', react: 0.4, fire: 0.24, hit: 0.27, head: 0.1, sight: 1.0, dmg: 1 },
  { name: 'Moeilijk', react: 0.22, fire: 0.15, hit: 0.4, head: 0.18, sight: 1.25, dmg: 1 },
];

// ------------------------------------------------------------------ wereld (per map)
export function makeWorld(data, half) {
  const cols = data.cols; // [minx,miny,minz,maxx,maxy,maxz]
  // bomen als botsblok toevoegen (zelfde maat als in het spel)
  for (const [x, y, z, s] of data.trees || []) cols.push([x - 0.3 * s, y, z - 0.3 * s, x + 0.3 * s, y + 3.2 * s, z + 0.3 * s]);
  const t = data.terrain;
  const height = t ? (x, z) => {
    const fx = Math.min(t.n - 1.001, Math.max(0, (x + t.half) / t.step)), fy = Math.min(t.n - 1.001, Math.max(0, (-z + t.half) / t.step));
    const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, h = t.h, n = t.n;
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  } : () => 0;

  // looprooster: vrij = je kunt hier op de grond staan
  const cell = half > 60 ? 2 : 1;
  const N = Math.ceil((half * 2) / cell);
  const blocked = new Uint8Array(N * N);
  const toCell = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + half) / cell)));
  const R = 0.4;
  for (const b of cols) {
    if (b[4] - b[1] > 60) continue; // randmuren zitten al buiten het rooster
    for (let gx = toCell(b[0] - R); gx <= toCell(b[3] + R); gx++) {
      for (let gz = toCell(b[2] - R); gz <= toCell(b[5] + R); gz++) {
        const cx = -half + (gx + 0.5) * cell, cz = -half + (gz + 0.5) * cell;
        const g = height(cx, cz);
        if (b[1] < g + 1.7 && b[4] > g + 0.45) blocked[gz * N + gx] = 1;
      }
    }
  }
  // rand van de map dicht
  for (let i = 0; i < N; i++) { blocked[i] = blocked[(N - 1) * N + i] = blocked[i * N] = blocked[i * N + N - 1] = 1; }
  // te steile hellingen
  if (t) for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
    const cx = -half + (gx + 0.5) * cell, cz = -half + (gz + 0.5) * cell;
    if (Math.abs(height(cx + 1, cz) - height(cx - 1, cz)) > 1.6 || Math.abs(height(cx, cz + 1) - height(cx, cz - 1)) > 1.6) blocked[gz * N + gx] = 1;
  }
  // raster voor zichtlijnen
  const LG = 8, lgrid = new Map();
  cols.forEach((b, i) => {
    for (let gx = Math.floor(b[0] / LG); gx <= Math.floor(b[3] / LG); gx++)
      for (let gz = Math.floor(b[2] / LG); gz <= Math.floor(b[5] / LG); gz++) {
        const k = gx * 10007 + gz; let a = lgrid.get(k); if (!a) lgrid.set(k, a = []); a.push(i);
      }
  });

  function free(x, z) {
    const gx = Math.floor((x + half) / cell), gz = Math.floor((z + half) / cell);
    return gx >= 0 && gz >= 0 && gx < N && gz < N && !blocked[gz * N + gx];
  }
  function randomFree(cx = 0, cz = 0, rad = half) {
    for (let k = 0; k < 200; k++) {
      const x = cx + (Math.random() * 2 - 1) * rad, z = cz + (Math.random() * 2 - 1) * rad;
      if (Math.abs(x) < half - 2 && Math.abs(z) < half - 2 && free(x, z)) return [x, z];
    }
    return null;
  }
  // zichtlijn: raakt het lijnstuk a->b een muur of het terrein?
  function sees(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    const seen = new Set();
    const steps = Math.ceil(len / LG) + 1;
    for (let s = 0; s <= steps; s++) {
      const px = a[0] + dx * (s / steps), pz = a[2] + dz * (s / steps);
      for (const ox of [-1, 0, 1]) for (const oz of [-1, 0, 1]) {
        const list = lgrid.get((Math.floor(px / LG) + ox) * 10007 + Math.floor(pz / LG) + oz);
        if (!list) continue;
        for (const i of list) {
          if (seen.has(i)) continue; seen.add(i);
          if (segBox(a, dx, dy, dz, cols[i])) return false;
        }
      }
    }
    if (t) for (let d = 2; d < len; d += 2) {
      const k = d / len;
      if (a[1] + dy * k < height(a[0] + dx * k, a[2] + dz * k) + 0.2) return false;
    }
    return true;
  }
  function path(from, to) { return astar(blocked, N, cell, half, from, to); }
  return { height, free, randomFree, sees, path, half };
}

function segBox(a, dx, dy, dz, b) {
  let t0 = 0, t1 = 1;
  const d = [dx, dy, dz];
  for (let k = 0; k < 3; k++) {
    const lo = b[k], hi = b[k + 3];
    if (Math.abs(d[k]) < 1e-9) { if (a[k] < lo || a[k] > hi) return false; continue; }
    let ta = (lo - a[k]) / d[k], tb = (hi - a[k]) / d[k];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return t1 > 0.02 && t0 < 0.98;
}

function astar(blocked, N, cell, half, from, to) {
  const c = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + half) / cell)));
  const sx = c(from[0]), sz = c(from[1]), tx = c(to[0]), tz = c(to[1]);
  const start = sz * N + sx, goal = tz * N + tx;
  if (blocked[goal]) return null;
  const g = new Map([[start, 0]]), came = new Map();
  const heap = [[0, start]];
  const push = (it) => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  let it = 0;
  while (heap.length && it++ < 25000) {
    const [, cur] = pop();
    if (cur === goal) break;
    const cx = cur % N, cz = (cur / N) | 0;
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      if (!ox && !oz) continue;
      const nx = cx + ox, nz = cz + oz;
      if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
      const ni = nz * N + nx;
      if (blocked[ni]) continue;
      if (ox && oz && (blocked[cz * N + nx] || blocked[nz * N + cx])) continue; // geen hoeken afsnijden
      const ng = g.get(cur) + (ox && oz ? 1.414 : 1);
      if (ng < (g.get(ni) ?? Infinity)) {
        g.set(ni, ng); came.set(ni, cur);
        push([ng + Math.hypot(nx - tx, nz - tz), ni]);
      }
    }
  }
  if (!came.has(goal)) return null;
  const pts = [];
  for (let k = goal; k !== start; k = came.get(k)) pts.push([-half + ((k % N) + 0.5) * cell, -half + (((k / N) | 0) + 0.5) * cell]);
  pts.reverse();
  // elke 2e punt overslaan maakt de route vloeiender
  return pts.filter((_, i) => i % 2 === 1 || i === pts.length - 1);
}

// ------------------------------------------------------------------ bot-gedrag
let botNameIdx = 0;
export function newBot(id) {
  const k = botNameIdx++;
  const name = BOT_NAMES[k % BOT_NAMES.length] + (k >= BOT_NAMES.length ? ` ${Math.floor(k / BOT_NAMES.length) + 1}` : '');
  return {
    id, ws: null, bot: true, name: `BOT ${name}`, hue: Math.floor(Math.random() * 360),
    skin: SKINS[Math.floor(Math.random() * SKINS.length)], outfit: OUTFITS[Math.floor(Math.random() * OUTFITS.length)],
    pos: [0, 0, 0], yaw: 0, pitch: 0, anim: 0, hp: 100, alive: false,
    kills: 0, deaths: 0, streak: 0, lastHit: 0, protectedUntil: 0, joined: true, ping: 0,
    ai: { path: null, target: null, seenAt: 0, lastShot: 0, think: 0, strafe: 1, strafeT: 0, losT: 0, los: false, stuck: 0 },
  };
}

// dt in seconden. ctx = { world, players, diff, now, shoot(bot, target, hit, head) }
export function tickBot(b, dt, ctx) {
  if (!b.alive) return;
  const { world, players, now } = ctx;
  const D = DIFF[ctx.diff] || DIFF[1];
  const ai = b.ai;
  const eye = [b.pos[0], b.pos[1] + 1.55, b.pos[2]];
  const sight = (world.half > 60 ? 80 : 55) * D.sight;

  // doel zoeken (dichtstbijzijnde levende speler of bot)
  ai.think -= dt;
  if (ai.think <= 0) {
    ai.think = 0.3;
    // eerst goedkoop op afstand sorteren, dan alleen de 3 dichtstbijzijnde op zichtlijn testen (snel, ook met 80 bots)
    ai.think = players.size > 30 ? 0.5 + Math.random() * 0.3 : 0.3;
    const near = [];
    for (const p of players.values()) {
      if (p === b || !p.alive || !p.joined || p.dropping > now) continue; // wie nog uit de lucht valt laten ze met rust
      const d = Math.hypot(p.pos[0] - b.pos[0], p.pos[1] - b.pos[1], p.pos[2] - b.pos[2]);
      if (d < sight) near.push([d, p]);
    }
    near.sort((x, y) => x[0] - y[0]);
    let best = null;
    for (const [, p] of near.slice(0, 3)) if (world.sees(eye, [p.pos[0], p.pos[1] + 1.2, p.pos[2]])) { best = p; break; }
    if (best && best !== ai.target) ai.seenAt = now;
    ai.target = best;
  }

  const t = ai.target;
  let moveX = 0, moveZ = 0, speed = 5.2, anim = 0;
  if (t && (!t.alive || t.dropping > now)) ai.target = null;
  if (t && t.alive && !(t.dropping > now)) {
    const dx = t.pos[0] - b.pos[0], dz = t.pos[2] - b.pos[2], dist = Math.hypot(dx, dz);
    // richten
    const wantYaw = Math.atan2(-dx, -dz);
    b.yaw = turn(b.yaw, wantYaw, dt * 6);
    b.pitch = Math.atan2(t.pos[1] + 1.2 - eye[1], dist) * 0.9;
    // zijwaarts bewegen en soms dichterbij komen
    ai.strafeT -= dt;
    if (ai.strafeT <= 0) { ai.strafeT = 0.6 + Math.random() * 1.2; ai.strafe = Math.random() < 0.5 ? -1 : 1; }
    const sx = Math.cos(b.yaw) * ai.strafe, sz = -Math.sin(b.yaw) * ai.strafe;
    moveX = sx; moveZ = sz; speed = 3.2;
    if (dist > 25) { moveX += -Math.sin(b.yaw) * 0.8; moveZ += -Math.cos(b.yaw) * 0.8; }
    // schieten
    if ((now - ai.seenAt) / 1000 > D.react && (now - ai.lastShot) / 1000 > D.fire) {
      ai.lastShot = now;
      const tMoving = (t.anim & 1) ? 0.8 : 1; // bewegende doelen zijn lastiger te raken
      const chance = D.hit * Math.max(0.15, 1 - dist / (sight * 1.1)) * tMoving;
      const hit = Math.random() < chance;
      ctx.shoot(b, t, hit, hit && Math.random() < D.head);
    }
    ai.path = null;
  } else {
    // rondlopen: naar een willekeurige plek, of op jacht naar de dichtstbijzijnde vijand
    if (!ai.path || !ai.path.length) {
      let goal = null;
      if (Math.random() < 0.55) {
        let best = null, bd = Infinity;
        for (const p of players.values()) {
          if (p === b || !p.alive) continue;
          const d = Math.hypot(p.pos[0] - b.pos[0], p.pos[2] - b.pos[2]);
          if (d < bd) { bd = d; best = p; }
        }
        if (best) goal = world.randomFree(best.pos[0], best.pos[2], 8);
      }
      if (!goal) goal = world.randomFree(b.pos[0], b.pos[2], world.half > 60 ? 70 : world.half);
      ai.path = goal ? world.path([b.pos[0], b.pos[2]], goal) : null;
      if (!ai.path) { ai.path = []; return; }
    }
    const wp = ai.path[0];
    const dx = wp[0] - b.pos[0], dz = wp[1] - b.pos[2], d = Math.hypot(dx, dz);
    if (d < 0.6) ai.path.shift();
    else { moveX = dx / d; moveZ = dz / d; b.yaw = turn(b.yaw, Math.atan2(-dx, -dz), dt * 8); b.pitch *= 0.9; anim |= 2; speed = 6.5; }
  }

  // bewegen (alleen naar vrije plekken)
  const ml = Math.hypot(moveX, moveZ);
  if (ml > 0.01) {
    const nx = b.pos[0] + (moveX / ml) * speed * dt, nz = b.pos[2] + (moveZ / ml) * speed * dt;
    if (world.free(nx, nz)) { b.pos[0] = nx; b.pos[2] = nz; anim |= 1; ai.stuck = 0; }
    else if (world.free(nx, b.pos[2])) { b.pos[0] = nx; anim |= 1; }
    else if (world.free(b.pos[0], nz)) { b.pos[2] = nz; anim |= 1; }
    else { ai.strafe *= -1; if (++ai.stuck > 10) { ai.path = null; ai.stuck = 0; } }
  }
  b.pos[1] = world.height(b.pos[0], b.pos[2]);
  b.anim = anim;
}

function turn(a, b, max) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + Math.max(-max, Math.min(max, d));
}
