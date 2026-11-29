// LOOT: munten, levels, locker, winkel, kisten, outfits en wapen-skins.
// Alles is nep-geld in het spel zelf; er kan nooit echt geld in.
import * as THREE from 'three';
import { sfx } from './audio.js';
import { t } from './i18n.js';

const $ = (id) => document.getElementById(id);

// ================================================================ catalogus
export const RARITY = [
  { color: '#9aa7b6', refund: 20, price: 150 },
  { color: '#3d8bff', refund: 50, price: 300 },
  { color: '#b44dff', refund: 120, price: 600 },
  { color: '#ffb81f', refund: 300, price: 1200 },
  { color: '#ff2d55', refund: 800, price: 2500 },
].map((r, i) => Object.defineProperty(r, 'name', { get: () => t('r' + i) }));

// wapen-skins: body = hoofdkleur, alt = kolf/greep, acc = accent, glow = gloei
export const SKINS = {
  default: { name: 'Standaard', r: 0, body: null },
  woestijn: { name: 'Woestijn', r: 0, body: '#8a7350', alt: '#5e4d33', acc: '#ffcf8a', metal: 0.2, rough: 0.7 },
  bos: { name: 'Bos', r: 0, body: '#3b4a2c', alt: '#2a3320', acc: '#9fd35a', metal: 0.2, rough: 0.7 },
  sneeuw: { name: 'Sneeuw', r: 0, body: '#d8dee6', alt: '#9ba6b3', acc: '#7fd8ff', metal: 0.2, rough: 0.55 },
  nacht: { name: 'Nachtzwart', r: 0, body: '#0c0d10', alt: '#16181c', acc: '#ffffff', metal: 0.6, rough: 0.5 },
  kobalt: { name: 'Kobalt', r: 1, body: '#1d4fd8', alt: '#0e1f4d', acc: '#7fd0ff', metal: 0.85, rough: 0.3 },
  bloed: { name: 'Bloedrood', r: 1, body: '#8c0c12', alt: '#2a0507', acc: '#ff4040', metal: 0.7, rough: 0.35 },
  jade: { name: 'Jade', r: 1, body: '#0f7a55', alt: '#06301f', acc: '#5dffb4', metal: 0.75, rough: 0.3 },
  amethist: { name: 'Amethist', r: 1, body: '#5b23a8', alt: '#22103d', acc: '#d58cff', metal: 0.8, rough: 0.3 },
  neonroze: { name: 'Neon Roze', r: 2, body: '#1a0b16', alt: '#ff3fa4', acc: '#ff3fa4', glow: '#ff3fa4', gi: 0.5, metal: 0.4, rough: 0.35 },
  ijs: { name: 'IJskristal', r: 2, body: '#9fe8ff', alt: '#3a7fa6', acc: '#ffffff', glow: '#5fd8ff', gi: 0.25, metal: 0.3, rough: 0.12 },
  toxic: { name: 'Toxisch', r: 2, body: '#141a0a', alt: '#7dff1f', acc: '#b6ff3a', glow: '#7dff1f', gi: 0.45, metal: 0.4, rough: 0.4 },
  goud: { name: 'Puur Goud', r: 3, body: '#ffbf3a', alt: '#a86d10', acc: '#fff1b0', metal: 1, rough: 0.16 },
  chroom: { name: 'Spiegelchroom', r: 3, body: '#e9eef5', alt: '#8a94a3', acc: '#2ee6ff', metal: 1, rough: 0.04 },
  lava: { name: 'Lava', r: 3, body: '#1a0904', alt: '#ff4a0a', acc: '#ffae2a', glow: '#ff4a0a', gi: 0.6, anim: 'pulse', metal: 0.3, rough: 0.6 },
  regenboog: { name: 'Regenboog', r: 4, body: '#ff0000', alt: '#ffffff', acc: '#ffffff', glow: '#ff0000', gi: 0.35, anim: 'rainbow', metal: 0.6, rough: 0.25 },
  void: { name: 'Void', r: 4, body: '#050208', alt: '#7a1cff', acc: '#c06bff', glow: '#7a1cff', gi: 0.8, anim: 'pulse', metal: 0.2, rough: 0.2 },
  plasma: { name: 'Plasma', r: 4, body: '#062a3a', alt: '#2ee6ff', acc: '#ffffff', glow: '#2ee6ff', gi: 0.7, anim: 'wave', metal: 0.5, rough: 0.2 },
};

// outfits: armor = pantser, suit = pak eronder, visor = vizier, glow = gloeiend pantser
export const OUTFITS = {
  default: { name: 'Rekruut', r: 0, armor: null },
  woestijn: { name: 'Woestijnpatrouille', r: 0, armor: '#8a7350', suit: '#3e3424', visor: '#ffcf8a', metal: 0.3, rough: 0.7 },
  bos: { name: 'Bosjager', r: 0, armor: '#3b4a2c', suit: '#1e2517', visor: '#9fd35a', metal: 0.3, rough: 0.7 },
  arctisch: { name: 'Arctisch', r: 0, armor: '#d8dee6', suit: '#6d7784', visor: '#7fd8ff', metal: 0.3, rough: 0.5 },
  stad: { name: 'Stadsgrijs', r: 0, armor: '#5a5f66', suit: '#24272b', visor: '#ffffff', metal: 0.5, rough: 0.5 },
  kobalt: { name: 'Kobaltridder', r: 1, armor: '#1d4fd8', suit: '#0e1630', visor: '#7fd0ff', metal: 0.85, rough: 0.3 },
  roest: { name: 'Roestbaron', r: 1, armor: '#8a3b12', suit: '#24160d', visor: '#ffb060', metal: 0.8, rough: 0.55 },
  jade: { name: 'Jadewacht', r: 1, armor: '#0f7a55', suit: '#0a2018', visor: '#5dffb4', metal: 0.8, rough: 0.3 },
  schaduw: { name: 'Schaduw', r: 1, armor: '#121316', suit: '#050506', visor: '#ff2a2a', metal: 0.5, rough: 0.5 },
  neon: { name: 'Neonrijder', r: 2, armor: '#160a14', suit: '#0a0508', visor: '#ff3fa4', glow: '#ff3fa4', gi: 0.5, metal: 0.5, rough: 0.35 },
  gletsjer: { name: 'Gletsjer', r: 2, armor: '#a8ecff', suit: '#2f5d75', visor: '#ffffff', glow: '#5fd8ff', gi: 0.2, metal: 0.3, rough: 0.12 },
  gif: { name: 'Gifmenger', r: 2, armor: '#141a0a', suit: '#0a0d05', visor: '#b6ff3a', glow: '#7dff1f', gi: 0.45, metal: 0.4, rough: 0.4 },
  generaal: { name: 'Gouden Generaal', r: 3, armor: '#ffbf3a', suit: '#3a2a10', visor: '#fff1b0', metal: 1, rough: 0.16 },
  chroom: { name: 'Chroomkoning', r: 3, armor: '#e9eef5', suit: '#2a2e35', visor: '#2ee6ff', metal: 1, rough: 0.04 },
  magma: { name: 'Magmakern', r: 3, armor: '#1a0904', suit: '#0d0502', visor: '#ffae2a', glow: '#ff4a0a', gi: 0.7, anim: 'pulse', metal: 0.3, rough: 0.6 },
  prisma: { name: 'Prisma', r: 4, armor: '#ff0000', suit: '#111111', visor: '#ffffff', glow: '#ff0000', gi: 0.35, anim: 'rainbow', metal: 0.6, rough: 0.25 },
  leegte: { name: 'Leegte', r: 4, armor: '#050208', suit: '#020104', visor: '#c06bff', glow: '#7a1cff', gi: 0.9, anim: 'pulse', metal: 0.2, rough: 0.2 },
  storm: { name: 'Stormbreker', r: 4, armor: '#062a3a', suit: '#03141c', visor: '#ffffff', glow: '#2ee6ff', gi: 0.7, anim: 'wave', metal: 0.5, rough: 0.2 },
};

// dansjes: de eerste vier heeft iedereen, de rest komt uit kisten of de winkel
export const EMOTES = {
  disco: { name: 'Disco', r: 0, icon: '🕺', free: true },
  robot: { name: 'Robot', r: 0, icon: '🤖', free: true },
  jacks: { name: 'Sprongetjes', r: 0, icon: '🤸', free: true },
  zwaai: { name: 'Zwaaien', r: 0, icon: '👋', free: true },
  kip: { name: 'Kippendans', r: 1, icon: '🐔' },
  tol: { name: 'Tolletje', r: 2, icon: '🌀' },
  breakdance: { name: 'Breakdance', r: 3, icon: '🔥' },
  kampioen: { name: 'Kampioen', r: 4, icon: '🏆' },
};
export const EMOTE_IDS = Object.keys(EMOTES);
const KINDS = {
  outfit: { list: OUTFITS, get label() { return t('kOutfit'); } },
  wrap: { list: SKINS, get label() { return t('kWrap'); } },
  emote: { list: EMOTES, get label() { return t('kEmote'); } },
};
const def = (key) => { const [k, id] = key.split(':'); return KINDS[k].list[id]; };
const ALL = Object.entries(KINDS).flatMap(([k, { list }]) => Object.keys(list).filter((id) => id !== 'default' && !list[id].free).map((id) => `${k}:${id}`));

export const CRATES = [
  { id: 'std', get name() { return t('crateStd'); }, price: 100, color: '#3d8bff', odds: [62, 25, 9, 3.3, 0.7] },
  { id: 'elite', get name() { return t('crateElite'); }, price: 400, color: '#ffb81f', odds: [0, 52, 30, 14, 4] },
];

// ================================================================ kleuren op 3D-modellen
const animated = []; // {group, anim, mats:[{m, role, gi0}]}
const _c = new THREE.Color();
function track(group, anim, mats) {
  untrackSkin(group);
  if (anim) animated.push({ group, anim, mats });
}
export function untrackSkin(group) {
  for (let i = animated.length - 1; i >= 0; i--) if (animated[i].group === group) animated.splice(i, 1);
}
function forMats(group, fn) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.userData.baseMat) o.userData.baseMat = o.material;
    const m = fn(o.userData.baseMat.name, o.userData.baseMat);
    if (m) o.material = m;
  });
}

export function applySkin(group, skinId, hue) {
  const s = SKINS[skinId] || SKINS.default;
  const mats = [];
  forMats(group, (n, base) => {
    if (!['GunMetal', 'GunPolymer', 'GunTan', 'GunAccent'].includes(n)) return null;
    const m = base.clone();
    if (n === 'GunAccent') {
      if (s.body) { m.color.set(s.acc); m.emissive.set(s.acc); m.emissiveIntensity = 0.3; }
      else if (hue != null) { m.emissive.setHSL(hue / 360, 1, 0.5); m.color.setHSL(hue / 360, 0.9, 0.3); m.emissiveIntensity = 0.25; }
      mats.push({ m, role: 'acc', gi0: m.emissiveIntensity });
    } else if (s.body) {
      const alt = n === 'GunTan';
      m.color.set(alt ? s.alt : s.body);
      if (n === 'GunPolymer') m.color.multiplyScalar(0.7);
      m.metalness = n === 'GunMetal' ? s.metal : s.metal * 0.6;
      m.roughness = n === 'GunMetal' ? s.rough : Math.min(1, s.rough + 0.15);
      if (s.glow) { m.emissive.set(alt ? s.alt : s.glow); m.emissiveIntensity = alt ? s.gi * 1.4 : s.gi * 0.35; }
      mats.push({ m, role: alt ? 'alt' : 'main', gi0: m.emissiveIntensity });
    }
    return m;
  });
  track(group, s.anim, mats);
}

export function applyOutfit(group, outfitId, hue = 0) {
  const o = OUTFITS[outfitId] || OUTFITS.default;
  const mats = [];
  forMats(group, (n, base) => {
    const m = base.clone();
    if (n === 'TeamColor') m.color.setHSL(hue / 360, 0.8, 0.42);
    else if (n === 'TeamGlow') { m.emissive.setHSL(hue / 360, 1, 0.5); m.color.copy(m.emissive); }
    else if (o.armor && n === 'Armor') {
      m.color.set(o.armor); m.metalness = o.metal; m.roughness = o.rough;
      if (o.glow) { m.emissive.set(o.glow); m.emissiveIntensity = o.gi * 0.35; }
      mats.push({ m, role: 'main', gi0: m.emissiveIntensity });
    } else if (o.armor && n === 'Suit') {
      m.color.set(o.suit);
      if (o.glow) { m.emissive.set(o.glow); m.emissiveIntensity = o.gi * 0.08; }
      mats.push({ m, role: 'alt', gi0: m.emissiveIntensity });
    } else if (o.armor && n === 'Visor') {
      m.color.set(o.visor); m.emissive.set(o.visor);
      mats.push({ m, role: 'acc', gi0: m.emissiveIntensity });
    } else return null;
    return m;
  });
  track(group, o.anim, mats);
}

export function tickSkins(t) {
  for (const e of animated) {
    for (const { m, role, gi0 } of e.mats) {
      if (e.anim === 'rainbow') {
        const h = (t * 0.12 + (role === 'alt' ? 0.33 : role === 'acc' ? 0.66 : 0)) % 1;
        _c.setHSL(h, 1, 0.5);
        m.emissive.copy(_c);
        if (role === 'main') m.color.setHSL(h, 0.9, 0.45);
      } else if (e.anim === 'pulse') {
        if (role !== 'acc') m.emissiveIntensity = gi0 * (0.55 + 0.45 * Math.sin(t * 3));
      } else if (e.anim === 'wave') {
        if (role !== 'acc') m.emissiveIntensity = gi0 * 1.3 * (0.5 + 0.5 * Math.sin(t * 6 + (role === 'alt' ? 1.5 : 0)));
      }
    }
  }
}

// ================================================================ profiel
const today = () => new Date().toISOString().slice(0, 10);
export const profile = Object.assign(
  { coins: 300, xp: 0, level: 1, inv: {}, skin: 'default', outfit: 'default', keys: 1, lastDaily: '', dailyStreak: 0, opened: 0 },
  JSON.parse(localStorage.getItem('na_profile') || '{}'));
// oude opslag (alleen wapen-skins, zonder "wrap:") omzetten
for (const k of Object.keys(profile.inv)) {
  if (!k.includes(':')) { if (k !== 'default') profile.inv[`wrap:${k}`] = profile.inv[k]; delete profile.inv[k]; }
}
let saveHook = null;
export function setSaveHook(fn) { saveHook = fn; }
const save = () => { localStorage.setItem('na_profile', JSON.stringify(profile)); saveHook?.(profile); };
save();
// profiel van een account inladen (na inloggen)
export function replaceProfile(p) {
  for (const k of Object.keys(profile)) delete profile[k];
  Object.assign(profile, { coins: 300, xp: 0, level: 1, inv: {}, skin: 'default', outfit: 'default', keys: 1, lastDaily: '', dailyStreak: 0, opened: 0 }, p);
  localStorage.setItem('na_profile', JSON.stringify(profile));
  refresh(); renderItemInfo();
  if (tab === 'locker') renderLocker();
  if (tab === 'shop') renderShop();
  hooks.onEquip();
}
export const ownedEmotes = () => EMOTE_IDS.filter((id) => EMOTES[id].free || profile.inv[`emote:${id}`]);
export const xpNeeded = (lvl) => 400 + lvl * 200;
const owns = (key) => key.endsWith(':default') || !!def(key)?.free || !!profile.inv[key];
const equipped = (kind) => (kind === 'outfit' ? profile.outfit : kind === 'wrap' ? profile.skin : null);

let hooks = { onEquip() {}, onPreview() {}, onDance() {} };
function equip(key) {
  const [kind, id] = key.split(':');
  if (kind === 'emote') { hooks.onDance?.(id); return; }
  if (kind === 'outfit') profile.outfit = id; else profile.skin = id;
  save();
  hooks.onEquip();
  renderItemInfo();
}
function preview(key) {
  if (!key) return hooks.onPreview(null, null);
  const [kind, id] = key.split(':');
  if (kind === 'emote') return hooks.onDance?.(id);
  hooks.onPreview(kind === 'outfit' ? id : null, kind === 'wrap' ? id : null);
}

// ---------------------------------------------------------------- beloningen in het spel
export function reward(kind, extra = {}) {
  let coins = 0, xp = 0, label = '';
  if (kind === 'kill') {
    coins = 25 + (extra.head ? 15 : 0) + (extra.multi > 1 ? extra.multi * 10 : 0) + (extra.streak >= 5 ? 25 : 0);
    xp = 100 + (extra.head ? 50 : 0);
    label = extra.head ? t('headshot') : t('kill');
  } else if (kind === 'win') { coins = 250; xp = 600; label = t('roundWon'); }
  else if (kind === 'round') { coins = 40; xp = 150; label = t('roundPlayed'); }
  profile.coins += coins;
  gainXp(xp);
  save();
  lootToast(`+${coins} <i class="coin"></i> <small>${label} · +${xp} XP</small>`);
  refresh();
}
function gainXp(xp) {
  profile.xp += xp;
  while (profile.xp >= xpNeeded(profile.level)) {
    profile.xp -= xpNeeded(profile.level);
    profile.level++;
    profile.keys++;
    profile.coins += 100;
    setTimeout(() => {
      lootToast(`<b class="lvl">${t('levelUp', { n: profile.level })}</b> <small>${t('levelGift')}</small> <i class="coin"></i>`, true);
      sfx.levelUp?.();
    }, 700);
  }
}
function lootToast(html, big) {
  const box = $('lootfeed');
  if (!box) return;
  const d = document.createElement('div');
  if (big) d.className = 'big';
  d.innerHTML = html;
  box.appendChild(d);
  setTimeout(() => d.remove(), big ? 3500 : 2600);
}

// ================================================================ kaartjes
function icon(key) {
  const [kind, id] = key.split(':');
  if (kind === 'emote') return `<div class="sw emote" style="--r:${RARITY[EMOTES[id].r].color}">${EMOTES[id].icon}</div>`;
  if (kind === 'outfit') {
    const o = OUTFITS[id];
    const a = o.armor || '#2a2e34', su = o.suit || '#0e1013', v = o.visor || '#2ee6ff';
    return `<div class="sw fig ${o.anim === 'rainbow' ? 'rb' : ''}" style="--a:${a};--s:${su};--v:${v};--g:${o.glow || 'transparent'}"><b></b><i></i></div>`;
  }
  const s = SKINS[id];
  let bg = 'linear-gradient(135deg,#30343a,#0d0f12 60%,#ff6a1a)';
  if (s.body) bg = s.anim === 'rainbow' ? 'linear-gradient(135deg,#ff2d55,#ffb81f,#5dff7a,#2ee6ff,#b44dff)'
    : `linear-gradient(135deg,${s.body} 0%,${s.body} 45%,${s.alt} 75%,${s.acc} 100%)`;
  return `<div class="sw gun ${s.anim ? 'anim' : ''}" style="background:${bg}"><span class="gunshape"></span></div>`;
}
const rarityOf = (key) => RARITY[def(key).r];

// ================================================================ UI
export function initLoot(h) {
  hooks = { ...hooks, ...h };
  const feed = document.createElement('div'); feed.id = 'lootfeed'; $('hud').appendChild(feed);
  const hx = document.createElement('div'); hx.id = 'hudxp';
  hx.innerHTML = '<span id="hudlvl"></span><div><i id="hudxpfill"></i></div><span id="hudcoins"></span>';
  $('hud').appendChild(hx);

  // tabbladen
  for (const b of document.querySelectorAll('#tabs button')) b.onclick = () => showTab(b.dataset.tab);
  for (const b of document.querySelectorAll('#lockercats button')) b.onclick = () => { lockerCat = b.dataset.cat; renderLocker(); };
  $('crateclose').onclick = () => { if (!spinning) { $('crateopen').classList.add('hidden'); preview(null); } };

  checkDaily();
  refresh();
  renderItemInfo();
  showTab('play');
  setInterval(updateShopTimer, 1000);
}

let tab = 'play', lockerCat = 'outfit';
function showTab(t) {
  tab = t;
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === t);
  for (const sec of document.querySelectorAll('#menu .tab')) sec.classList.toggle('hidden', sec.id !== `tab-${t}`);
  preview(null);
  if (t === 'locker') renderLocker();
  if (t === 'shop') renderShop();
}

function checkDaily() {
  if (profile.lastDaily === today()) return;
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  profile.dailyStreak = profile.lastDaily === y ? profile.dailyStreak + 1 : 1;
  profile.lastDaily = today();
  const amount = 50 + Math.min(profile.dailyStreak, 7) * 50;
  profile.coins += amount;
  if (profile.dailyStreak % 7 === 0) profile.keys++;
  save();
  const el = $('dailytoast');
  el.innerHTML = `${t('daily', { d: profile.dailyStreak, n: amount })} <i class="coin"></i>${profile.dailyStreak % 7 === 0 ? t('freeCrate') : ''}<br><small>${t('dailyMore')}</small>`;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 7000);
}

function refresh() {
  const need = xpNeeded(profile.level);
  $('profilebar').innerHTML = `<div class="lvwrap"><span class="lv">LEVEL ${profile.level}</span><div class="xp"><i style="width:${(profile.xp / need) * 100}%"></i></div><small>${profile.xp} / ${need} XP</small></div>
    <span class="c">${profile.coins} <i class="coin"></i></span>${profile.keys ? `<span class="k">🔑 ${profile.keys}</span>` : ''}`;
  const n = profile.keys + Math.floor(profile.coins / CRATES[0].price);
  $('shopbadge').textContent = n > 0 ? n : '';
  $('shopbadge').style.display = n > 0 ? '' : 'none';
  if ($('hudlvl')) {
    $('hudlvl').textContent = `LVL ${profile.level}`;
    $('hudxpfill').style.width = `${(profile.xp / need) * 100}%`;
    $('hudcoins').innerHTML = `${profile.coins} <i class="coin"></i>`;
  }
}

function renderItemInfo() {
  const o = `outfit:${profile.outfit}`, w = `wrap:${profile.skin}`;
  $('iteminfo').innerHTML = [o, w].map((k) => `<div style="--r:${rarityOf(k).color}"><small>${KINDS[k.split(':')[0]].label} · ${rarityOf(k).name}</small><b>${def(k).name}</b></div>`).join('');
}

// ---------------------------------------------------------------- locker
function renderLocker() {
  for (const b of document.querySelectorAll('#lockercats button')) b.classList.toggle('on', b.dataset.cat === lockerCat);
  $('colorpick').classList.toggle('hidden', lockerCat !== 'color');
  $('lockergrid').classList.toggle('hidden', lockerCat === 'color');
  if (lockerCat === 'color') return;
  const list = KINDS[lockerCat].list; // outfit / wrap / emote
  const keys = Object.keys(list).map((id) => `${lockerCat}:${id}`).sort((a, b) => (owns(b) - owns(a)) || (def(a).r - def(b).r));
  const have = keys.filter(owns).length;
  $('lockercount').textContent = t('collected', { a: have, b: keys.length });
  $('lockergrid').innerHTML = keys.map((k) => {
    const own = owns(k), d = def(k), eq = equipped(lockerCat) === k.split(':')[1];
    return `<div class="item ${own ? '' : 'locked'} ${eq ? 'eq' : ''}" data-k="${k}" style="--r:${RARITY[d.r].color}">
      ${own ? icon(k) : '<div class="sw lockedsw">?</div>'}<span>${own ? d.name : RARITY[d.r].name}</span>${profile.inv[k] > 1 ? `<em>×${profile.inv[k]}</em>` : ''}</div>`;
  }).join('');
  for (const el of $('lockergrid').querySelectorAll('.item')) {
    const k = el.dataset.k;
    if (!owns(k)) { el.title = t('notOwned'); continue; }
    if (lockerCat === 'emote') { el.onclick = () => preview(k); continue; }
    el.onmouseenter = () => preview(k);
    el.onmouseleave = () => preview(null);
    el.onclick = () => { equip(k); renderLocker(); };
  }
}

// ---------------------------------------------------------------- winkel
function hashStr(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function seeded(seed) { return () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x6d2b79f5 >>> 0) / 4294967296); }
function dailyItems() {
  const rnd = seeded(hashStr(today()));
  const pick = (pool, n) => { const p = [...pool], out = []; while (out.length < n && p.length) out.push(p.splice(Math.floor(rnd() * p.length), 1)[0]); return out; };
  const featured = pick(ALL.filter((k) => def(k).r >= 3), 2);
  const rest = pick(ALL.filter((k) => def(k).r <= 2), 4);
  return { featured, rest };
}
function updateShopTimer() {
  const el = $('shoptimer'); if (!el || tab !== 'shop') return;
  const now = new Date(), mid = new Date(now); mid.setHours(24, 0, 0, 0);
  const s = Math.floor((mid - now) / 1000);
  el.textContent = t('newItems', { t: `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` });
}
function shopCard(k, big) {
  const d = def(k), r = RARITY[d.r], own = owns(k);
  return `<div class="shopitem ${big ? 'big' : ''} ${own ? 'owned' : ''}" data-k="${k}" style="--r:${r.color}">
    ${icon(k)}<div class="si"><small>${KINDS[k.split(':')[0]].label} · ${r.name}</small><b>${d.name}</b>
    ${own ? `<span class="price">${t('owned')}</span>` : `<button class="buy" ${profile.coins >= r.price ? '' : 'disabled'}>${r.price} <i class="coin"></i></button>`}</div></div>`;
}
function renderShop() {
  refresh();
  updateShopTimer();
  const { featured, rest } = dailyItems();
  $('shopgrid').innerHTML = `<div class="feat">${featured.map((k) => shopCard(k, true)).join('')}</div><div class="rest">${rest.map((k) => shopCard(k)).join('')}</div>`;
  for (const el of $('shopgrid').querySelectorAll('.shopitem')) {
    const k = el.dataset.k;
    el.onmouseenter = () => preview(k);
    el.onmouseleave = () => preview(null);
    const b = el.querySelector('.buy');
    if (b) b.onclick = () => buy(k);
  }
  $('crates').innerHTML = CRATES.map((c) => {
    const free = c.id === 'std' && profile.keys > 0;
    const can = free || profile.coins >= c.price;
    const odds = c.odds.map((o, i) => (o ? `<span style="color:${RARITY[i].color}">${RARITY[i].name} ${o}%</span>` : '')).join('');
    return `<div class="crate" style="--c:${c.color}">
      <div class="crateicon">📦</div><div><b>${c.name}</b><div class="odds">${odds}</div></div>
      <button data-id="${c.id}" ${can && !spinning ? '' : 'disabled'}>${free ? `🔑 ${t('free')}` : `${c.price} <i class="coin"></i>`}</button>
    </div>`;
  }).join('');
  for (const b of $('crates').querySelectorAll('button')) b.onclick = () => openCrate(CRATES.find((c) => c.id === b.dataset.id));
}
function buy(k) {
  const price = rarityOf(k).price;
  if (owns(k) || profile.coins < price) return;
  profile.coins -= price;
  profile.inv[k] = 1;
  save();
  sfx.reveal?.(def(k).r);
  equip(k);
  renderShop();
  lootToast(t('bought', { n: `<b>${def(k).name}</b>` }), true);
}

// ---------------------------------------------------------------- kisten
let spinning = false;
function rollRarity(odds) {
  const total = odds.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < odds.length; i++) { r -= odds[i]; if (r <= 0 && odds[i] > 0) return i; }
  return odds.findLastIndex((o) => o > 0);
}
function rollItem(odds) {
  const r = rollRarity(odds);
  const pool = ALL.filter((k) => def(k).r === r);
  return pool[Math.floor(Math.random() * pool.length)];
}
const card = (k) => `<div class="rcard" style="--r:${rarityOf(k).color}">${icon(k)}<span>${def(k).name}</span></div>`;

const CARD_W = 132; // breedte + marge, moet kloppen met de css
function openCrate(crate) {
  if (spinning) return;
  if (crate.id === 'std' && profile.keys > 0) profile.keys--;
  else if (profile.coins >= crate.price) profile.coins -= crate.price;
  else return;
  spinning = true;
  profile.opened++;
  const win = rollItem(crate.odds);
  save();
  refresh();
  $('crateopen').classList.remove('hidden');
  $('cratetitle').textContent = crate.name.toUpperCase();

  const WIN_IDX = 44;
  const items = [];
  for (let i = 0; i < 52; i++) items.push(i === WIN_IDX ? win : rollItem(crate.odds));
  const reel = $('reel');
  reel.innerHTML = items.map(card).join('');
  $('reveal').classList.add('hidden');
  reel.style.transition = 'none';
  reel.style.transform = 'translateX(0)';
  const wrapW = $('reelwrap').clientWidth;
  const offset = WIN_IDX * CARD_W - wrapW / 2 + CARD_W / 2 + (Math.random() - 0.5) * (CARD_W * 0.8);
  void reel.offsetWidth;
  const DUR = 6.2;
  reel.style.transition = `transform ${DUR}s cubic-bezier(0.08, 0.6, 0.12, 1)`;
  reel.style.transform = `translateX(${-offset}px)`;

  let lastIdx = -1;
  const tick = () => {
    if (!spinning) return;
    const x = -new DOMMatrix(getComputedStyle(reel).transform).m41;
    const idx = Math.floor((x + wrapW / 2) / CARD_W);
    if (idx !== lastIdx) { lastIdx = idx; sfx.tick?.(); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  setTimeout(() => {
    spinning = false;
    const d = def(win), r = RARITY[d.r];
    const dup = !!profile.inv[win];
    profile.inv[win] = (profile.inv[win] || 0) + 1;
    const refund = dup ? r.refund : 0;
    profile.coins += refund;
    save();
    refresh();
    sfx.reveal?.(d.r);
    preview(win);
    const rv = $('reveal');
    rv.className = `r${d.r}`;
    rv.style.setProperty('--r', r.color);
    rv.innerHTML = `${icon(win)}
      <div><small>${r.name.toUpperCase()} ${KINDS[win.split(':')[0]].label.toUpperCase()}</small><h2>${d.name}</h2>
      ${dup ? `<p>${t('dup', { n: refund })} <i class="coin"></i></p>` : `<p>${t('isNew')}</p>`}
      <div class="rvbtns"><button id="rvequip">${t('equip')}</button><button id="rvagain">${t('again')}</button></div></div>`;
    $('rvequip').onclick = () => { equip(win); $('crateopen').classList.add('hidden'); renderShop(); };
    $('rvagain').onclick = () => openCrate(crate);
    const canAgain = (crate.id === 'std' && profile.keys > 0) || profile.coins >= crate.price;
    $('rvagain').disabled = !canAgain;
    if (!canAgain) $('rvagain').textContent = t('tooPoor');
    if (tab === 'shop') renderShop();
  }, DUR * 1000 + 150);
}
