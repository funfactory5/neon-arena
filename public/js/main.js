// NEON ARENA - game client
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getTextureSet, addBoxUVs } from './textures.js';
import { initAudio, sfx, updateListener, setVolume, setLowPower } from './audio.js';
import { initLoot, applySkin, applyOutfit, untrackSkin, tickSkins, reward, profile, EMOTES, EMOTE_IDS, ownedEmotes, setSaveHook, replaceProfile } from './loot.js';
import { t as tr, applyI18n, lang, LANGS, setLang } from './i18n.js';
import { WEAPONS, WEAPON_IDS, HEALS, HEAL_IDS, AMMO, LOOT_RAR, RELOAD_MULT, START_AMMO, SLOTS as INV_SLOTS } from './items.js';
import { createLocalServer } from './localserver.js';
import { createParty } from './party.js';
import * as cloud from './cloud.js';

const $ = (id) => document.getElementById(id);

// ================================================================ instellingen
const IS_HEADSET = /OculusBrowser|Quest|Pico|Wolvic/i.test(navigator.userAgent);
if (IS_HEADSET) setLowPower(true);
const settings = Object.assign({ name: '', hue: Math.floor(Math.random() * 360), quality: IS_HEADSET ? 0 : 2, sens: 1, vol: 0.6 },
  JSON.parse(localStorage.getItem('na_settings') || '{}'));
const saveSettings = () => localStorage.setItem('na_settings', JSON.stringify(settings));

// ================================================================ constanten
const P = {
  radius: 0.32, height: 1.8, crouchHeight: 1.25, eye: 1.62, crouchEye: 1.1,
  walk: 6.2, sprint: 9.4, crouchSpeed: 3.0, adsSpeed: 3.8,
  accel: 70, airAccel: 14, friction: 11, gravity: 24, jump: 8.0, step: 0.5,
};
const W = { mag: 30, interval: 0.095, reload: 1.6, range: 250 };
const BASE_FOV = 78, ADS_FOV = 52, SPRINT_FOV = 85;
const VM_SCALE = 0.6;

// ================================================================ renderer & scene
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xc9b49e, 0.0055);
const camera = new THREE.PerspectiveCamera(BASE_FOV, innerWidth / innerHeight, 0.05, 600);
camera.rotation.order = 'YXZ';
const dolly = new THREE.Group(); // in VR: jouw voeten in de wereld
scene.add(dolly);
dolly.add(camera);
renderer.xr.enabled = true;

// view-model (wapen) in eigen scene, zodat hij nooit door muren steekt
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.01, 10);
vmScene.add(vmCam);

// ---- lucht & licht
const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 30), THREE.MathUtils.degToRad(215));
// eigen lucht-shader: kleurverloop, zon met gloed en bewegende wolken
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    top: { value: new THREE.Color(0x2a5fa8) }, horizon: { value: new THREE.Color(0xf2c39a) }, bottom: { value: new THREE.Color(0x3b342f) },
    sunDir: { value: sunDir }, sunColor: { value: new THREE.Color(1.0, 0.75, 0.45) }, time: { value: 0 }, stars: { value: 0 },
  },
  vertexShader: `varying vec3 vDir;
    void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
  fragmentShader: `varying vec3 vDir; uniform vec3 top, horizon, bottom, sunDir, sunColor; uniform float time, stars;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
    float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
    void main(){
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = mix(horizon, top, pow(clamp(h,0.0,1.0), 0.45));
      col = mix(col, bottom, smoothstep(0.0, -0.25, h));
      float s = max(dot(d, sunDir), 0.0);
      col += sunColor * (pow(s, 6.0) * 0.35 + pow(s, 64.0) * 0.8);
      col += sunColor * 14.0 * smoothstep(0.9993, 0.9996, s);
      if (h > 0.0) {
        vec2 uv = d.xz / (h + 0.12) * 1.6 + vec2(time * 0.01, time * 0.004);
        float c = smoothstep(0.48, 0.8, fbm(uv));
        vec3 cc = mix(vec3(0.95,0.85,0.8), sunColor * 1.6, pow(s, 4.0)) * mix(1.0, 0.07, stars);
        col = mix(col, cc, c * smoothstep(0.0, 0.25, h) * 0.85);
        if (stars > 0.0) {
          vec2 g = floor(d.xz / (h + 0.25) * 90.0);
          float st = step(0.996, hash(g)) * (0.6 + 0.4 * sin(time * 2.0 + hash(g + 3.0) * 40.0));
          col += vec3(st * stars * (1.0 - c)) * smoothstep(0.02, 0.2, h);
        }
      }
      gl_FragColor = vec4(col * 1.05, 1.0);
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMat);
sky.frustumCulled = false;
scene.add(sky);

const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat));
let envRT = pmrem.fromScene(envScene, 0.03, 0.1, 100);
const envMap = envRT.texture;
scene.environment = envMap;
scene.environmentIntensity = 0.45;
vmScene.environment = envMap;
vmScene.environmentIntensity = 0.6;

const sun = new THREE.DirectionalLight(0xffe0bd, 3.6);
sun.position.copy(sunDir).multiplyScalar(80);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 300 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbcd3ff, 0x4a3b2c, 0.35);
scene.add(hemi);

const vmSun = new THREE.DirectionalLight(0xffe2c0, 2.2); vmSun.position.set(0.5, 1, 0.3);
vmScene.add(vmSun, new THREE.HemisphereLight(0xbcd3ff, 0x40342a, 0.8));
const vmFlash = new THREE.PointLight(0xffa040, 0, 3, 2); vmFlash.position.set(0.1, -0.1, -0.8);
vmScene.add(vmFlash);
const worldFlash = new THREE.PointLight(0xffa040, 0, 14, 2);
scene.add(worldFlash);
const remoteFlashes = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffa040, 0, 14, 2); scene.add(l); return l; });
let remoteFlashIdx = 0;

// ================================================================ post-processing
let composer, bloomPass, gtaoPass, worldPass, vmPass;
const lampLights = [];
function setupQuality() {
  const q = settings.quality;
  renderer.setPixelRatio([0.75, 1, Math.min(devicePixelRatio, 1.5), Math.min(devicePixelRatio, 2)][q]);
  renderer.setSize(innerWidth, innerHeight, false);
  const sm = [1024, 2048, 4096, 4096][q];
  if (sun.shadow.mapSize.x !== sm) {
    sun.shadow.mapSize.set(sm, sm);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  lampLights.forEach((l, i) => { l.visible = l.userData.used && i < [0, 3, 6, 10][q]; });

  if (composer) composer.dispose();
  composer = new EffectComposer(renderer);
  worldPass = new RenderPass(scene, camera);
  composer.addPass(worldPass);
  if (q >= 3) {
    gtaoPass = new GTAOPass(scene, camera, innerWidth, innerHeight);
    gtaoPass.blendIntensity = 0.85;
    composer.addPass(gtaoPass);
  } else gtaoPass = null;
  vmPass = new RenderPass(vmScene, vmCam);
  syncMenuRender();
  vmPass.clear = false; vmPass.clearDepth = true;
  composer.addPass(vmPass);
  if (q >= 1) {
    bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.55, 0.92);
    composer.addPass(bloomPass);
  }
  composer.addPass(new OutputPass());
  if (q >= 2) composer.addPass(new SMAAPass());
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(innerWidth, innerHeight);
}

addEventListener('resize', () => {
  camera.aspect = vmCam.aspect = lobbyCam.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix(); lobbyCam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
});

// ================================================================ assets laden
const loader = new GLTFLoader();
const load = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));

const colliders = [];   // THREE.Box3[]
let playerTemplate, weaponTemplate;
const minimapBg = document.createElement('canvas');

const MAT_KIND = {
  Ground: ['ground', 0.25], Concrete: ['concrete', 0.18], ConcreteDark: ['concrete', 0.25], MetalPanel: ['metal', 0.5],
  Crate: ['crate', 1 / 1.2], ContainerRed: ['container', 0.16], ContainerBlue: ['container', 0.16], ContainerGreen: ['container', 0.16],
  ContainerOrange: ['container', 0.16], ContainerYellow: ['container', 0.16],
  Grass: ['ground', 0.22], Asphalt: ['ground', 0.3], Brick: ['concrete', 0.45], BrickDark: ['concrete', 0.45], Plaster: ['concrete', 0.3],
  Wood: ['crate', 0.6], Floor: ['crate', 0.5], Rock: ['concrete', 0.35], RoofTile: ['metal', 0.5], RoofSlate: ['metal', 0.5], Hedge: ['ground', 0.6], Hay: ['crate', 0.8],
};
const enhanced = {};
function enhanceMaterial(m) {
  const info = MAT_KIND[m.name];
  if (!info) return m;
  const ck = m.name + m.color.getHexString();
  if (enhanced[ck]) return enhanced[ck];
  const tex = getTextureSet(info[0], settings.quality);
  const nm = new THREE.MeshStandardMaterial({
    name: m.name, color: m.color, metalness: m.metalness, roughness: 1,
    map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.roughnessMap,
    normalScale: new THREE.Vector2(1, 1),
  });
  if (m.metalness < 0.5) nm.roughness = Math.min(1, m.roughness + 0.15);
  else nm.roughness = m.roughness + 0.2;
  enhanced[ck] = nm;
  return nm;
}

// sfeer per map: lucht, zon, mist en lampen
const MAP_ATMO = {
  arena: { top: 0x2a5fa8, horizon: 0xf2c39a, bottom: 0x3b342f, sunEl: 30, sunAz: 215, sunCol: [1, 0.75, 0.45], sun: 0xffe0bd, sunI: 3.6,
    fog: 0xc9b49e, fogD: 0.0055, hemiS: 0xbcd3ff, hemiG: 0x4a3b2c, hemiI: 0.35, env: 0.45, exp: 1.0, stars: 0, lamp: 16 },
  haven: { top: 0x2f3a68, horizon: 0xff9a5a, bottom: 0x2a2220, sunEl: 9, sunAz: 250, sunCol: [1, 0.5, 0.25], sun: 0xffa66a, sunI: 3.0,
    fog: 0xc98a66, fogD: 0.0065, hemiS: 0x8a9ad0, hemiG: 0x3a2a20, hemiI: 0.45, env: 0.4, exp: 1.0, stars: 0, lamp: 18 },
  ruins: { top: 0x3c7ad8, horizon: 0xf3dcb5, bottom: 0x5a4a35, sunEl: 55, sunAz: 140, sunCol: [1, 0.88, 0.7], sun: 0xfff0d8, sunI: 4.0,
    fog: 0xe2cfaa, fogD: 0.0042, hemiS: 0xc8dcff, hemiG: 0x7a6040, hemiI: 0.45, env: 0.5, exp: 0.95, stars: 0, lamp: 10 },
  valley: { top: 0x3d74c9, horizon: 0xcfe0ee, bottom: 0x4a5a3a, sunEl: 42, sunAz: 200, sunCol: [1, 0.9, 0.75], sun: 0xfff2dd, sunI: 3.8,
    fog: 0xbfd0de, fogD: 0.0026, hemiS: 0xbcd3ff, hemiG: 0x3a4a2a, hemiI: 0.5, env: 0.5, exp: 1.0, stars: 0, lamp: 8 },
  city: { top: 0x03050c, horizon: 0x1c2442, bottom: 0x05060a, sunEl: 38, sunAz: 60, sunCol: [0.35, 0.45, 0.8], sun: 0x9ab0ff, sunI: 0.7,
    fog: 0x0e1426, fogD: 0.011, hemiS: 0x3a4c80, hemiG: 0x14161f, hemiI: 0.7, env: 0.3, exp: 1.0, stars: 1, lamp: 24 },
};
function applyAtmosphere(a) {
  const u = skyMat.uniforms;
  u.top.value.set(a.top); u.horizon.value.set(a.horizon); u.bottom.value.set(a.bottom);
  u.sunColor.value.setRGB(...a.sunCol); u.stars.value = a.stars;
  sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - a.sunEl), THREE.MathUtils.degToRad(a.sunAz));
  sun.position.copy(sunDir).multiplyScalar(80);
  sun.color.set(a.sun); sun.intensity = a.sunI;
  hemi.color.set(a.hemiS); hemi.groundColor.set(a.hemiG); hemi.intensity = a.hemiI;
  scene.fog.color.set(a.fog); scene.fog.density = a.fogD;
  renderer.toneMappingExposure = a.exp;
  scene.environmentIntensity = a.env;
  const old = envRT;
  envRT = pmrem.fromScene(envScene, 0.03, 0.1, 100);
  scene.environment = vmScene.environment = lobbyScene.environment = envRT.texture;
  old.dispose();
  for (const l of lampLights) l.intensity = a.lamp;
}

const MAP_IDS = ['arena', 'haven', 'ruins', 'city', 'valley'];
let mapNames = { arena: 'Neon Arena', haven: 'Haven', ruins: 'Ruines', city: 'Nachtstad', valley: 'Groendal' };
let terrain = null, mapHalf = 40, mapBig = false;
const mapCache = {};
let mapRoot = null, currentMap = null, mapReady = false;

function getMap(id) {
  if (!mapCache[id]) mapCache[id] = Promise.all([load(`assets/map_${id}.glb`), fetch(`assets/map_${id}_data.json`).then((r) => r.json())])
    .then(([g, data]) => prepareMap(g.scene, data));
  return mapCache[id];
}
function prepareMap(map, data) {
  map.updateMatrixWorld(true);
  const cols = [], lamps = [];
  map.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true;
      const kind = MAT_KIND[o.material.name];
      if (kind) { addBoxUVs(o, kind[1]); o.material = enhanceMaterial(o.material); }
      if (o.name === 'terrain') o.castShadow = false;
      if (o.name.startsWith('col_')) { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; if (bb.max.y - bb.min.y > 60) o.visible = false; }
      if (o.material.name === 'Water') { o.material.transparent = true; o.material.opacity = 0.85; o.receiveShadow = false; o.castShadow = false; }
      if (/Glass/.test(o.material.name)) o.castShadow = false;
      if (o.material.emissive && o.material.emissive.getHex() && !o.material.userData.tuned) {
        o.castShadow = false;
        o.material.userData.tuned = true;
        o.material.emissiveIntensity *= o.material.name === 'LightPanel' ? 0.3 : o.material.name.startsWith('Window') ? 0.16 : 0.45;
      }
    }
    if (o.name.startsWith('col_')) cols.push(new THREE.Box3().setFromObject(o));
    if (o.name.startsWith('lamp_')) lamps.push(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));
  });
  // lampen zo verspreid mogelijk kiezen (verste-punt methode)
  const chosen = [];
  if (lamps.length) {
    chosen.push(lamps.reduce((a, b) => (b.y > a.y ? b : a)));
    while (chosen.length < Math.min(10, lamps.length)) {
      let best = null, bd = -1;
      for (const p of lamps) {
        const d = Math.min(...chosen.map((c) => c.distanceToSquared(p)));
        if (d > bd) { bd = d; best = p; }
      }
      chosen.push(best);
    }
  }
  // bomen (instancing) met een stam-botsdoos
  const trees = data.trees ? buildTrees(data.trees, cols) : null;
  const merged = mergeStatic(map);
  if (trees) merged.add(trees);
  merged.userData = { cols, lamps: chosen, terrain: data.terrain ? { ...data.terrain, h: Float32Array.from(data.terrain.h) } : null,
    half: data.terrain ? data.terrain.half : 40 };
  return merged;
}
async function setMap(id) {
  if (!MAP_IDS.includes(id)) id = 'arena';
  if (currentMap === id && mapReady) return;
  currentMap = id;
  mapReady = false;
  const map = await getMap(id);
  if (currentMap !== id) return; // intussen alweer een andere map gekozen
  if (mapRoot) scene.remove(mapRoot);
  scene.add(map); mapRoot = map;
  colliders.length = 0; colliders.push(...map.userData.cols);
  terrain = map.userData.terrain; mapHalf = map.userData.half; mapBig = mapHalf > 60;
  buildColGrid();
  lampLights.forEach((l, i) => {
    const p = map.userData.lamps[i];
    l.userData.used = !!p;
    if (!p) return;
    l.position.copy(p); l.position.y -= 0.6;
    const h = Math.hypot(p.x, p.z);
    if (h > 1) { l.position.x -= (p.x / h) * 0.6; l.position.z -= (p.z / h) * 0.6; }
  });
  for (const d of decals) d.position.set(0, -999, 0);
  applyAtmosphere(MAP_ATMO[id]);
  if (composer) setupQuality();
  buildMinimap();
  mapReady = true;
  const ln = $('lobbymap'); if (ln) ln.textContent = mapNames[id] || id;
}

async function loadAssets() {
  for (let i = 0; i < 10; i++) {
    const l = new THREE.PointLight(0xffc98a, 16, 16, 2);
    l.userData.used = false; scene.add(l); lampLights.push(l);
  }
  let first = 'arena';
  try {
    const info = await getInfo();
    if (info.map) first = info.map;
    if (info.maps) mapNames = info.maps;
  } catch {}
  const [, playerG, weaponG] = await Promise.all([setMap(first), load('assets/player.glb'), load('assets/weapon.glb')]);

  playerTemplate = playerG.scene;
  playerTemplate.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  weaponTemplate = weaponG.scene;
  weaponTemplate.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
}
// bomen als InstancedMesh: 1 draw call voor honderden bomen
const treeGeo = {
  trunk: new THREE.CylinderGeometry(0.16, 0.26, 3, 7).translate(0, 1.5, 0),
  leaf: new THREE.IcosahedronGeometry(2.2, 1).scale(1, 0.85, 1).translate(0, 4.4, 0),
  pine: mergeGeometries([new THREE.ConeGeometry(2.2, 3.6, 8).translate(0, 3.6, 0), new THREE.ConeGeometry(1.7, 3.0, 8).translate(0, 5.4, 0), new THREE.ConeGeometry(1.1, 2.4, 8).translate(0, 7.0, 0)]),
};
const treeMat = {
  trunk: new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 0.95 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x3f6b25, roughness: 0.9, flatShading: true }),
  pine: new THREE.MeshStandardMaterial({ color: 0x24452a, roughness: 0.9, flatShading: true }),
};
function buildTrees(list, cols) {
  const g = new THREE.Group();
  const trunks = new THREE.InstancedMesh(treeGeo.trunk, treeMat.trunk, list.length);
  const leaves = list.filter((t) => t[4] === 0), pines = list.filter((t) => t[4] === 1);
  const lm = new THREE.InstancedMesh(treeGeo.leaf, treeMat.leaf, leaves.length);
  const pm = new THREE.InstancedMesh(treeGeo.pine, treeMat.pine, pines.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
  let li = 0, pi = 0;
  list.forEach(([x, y, z, s, kind], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (x * 13.7 + z * 7.1) % 6.28);
    pos.set(x, y - 0.1, z); sc.set(s, s, s);
    m.compose(pos, q, sc);
    trunks.setMatrixAt(i, m);
    col.setHSL(kind ? 0.36 : 0.27 + ((x * 0.37 + z * 0.11) % 0.05), 0.45, kind ? 0.22 : 0.3 + ((x + z) % 0.06));
    if (kind) { pm.setMatrixAt(pi, m); pm.setColorAt(pi++, col); } else { lm.setMatrixAt(li, m); lm.setColorAt(li++, col); }
    cols.push(new THREE.Box3(new THREE.Vector3(x - 0.3 * s, y, z - 0.3 * s), new THREE.Vector3(x + 0.3 * s, y + 3.2 * s, z + 0.3 * s)));
  });
  for (const im of [trunks, lm, pm]) { im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); }
  return g;
}
// alle losse blokken met hetzelfde materiaal samenvoegen (per stuk van 48 m), dat scheelt duizenden draw calls
function mergeStatic(map) {
  const groups = new Map(), keep = [];
  const box = new THREE.Box3(), c = new THREE.Vector3();
  map.updateMatrixWorld(true);
  map.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    if (o.name === 'terrain' || o.material.transparent) { keep.push(o); return; }
    box.setFromObject(o).getCenter(c);
    const key = `${o.material.uuid}|${Math.floor(c.x / 48)}|${Math.floor(c.z / 48)}|${o.castShadow}`;
    let a = groups.get(key); if (!a) groups.set(key, a = []);
    a.push(o);
  });
  const out = new THREE.Group();
  for (const list of groups.values()) {
    const geos = list.map((o) => {
      let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (g.index) g = g.toNonIndexed();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      return g;
    });
    const hasUV = geos.every((g) => g.attributes.uv);
    if (!hasUV) geos.forEach((g) => g.deleteAttribute('uv'));
    const merged = mergeGeometries(geos);
    if (!merged) { list.forEach((o) => keep.push(o)); continue; }
    const mesh = new THREE.Mesh(merged, list[0].material);
    mesh.castShadow = list[0].castShadow; mesh.receiveShadow = true;
    out.add(mesh);
  }
  for (const o of keep) { const w = o.matrixWorld.clone(); o.removeFromParent(); w.decompose(o.position, o.quaternion, o.scale); out.add(o); }
  return out;
}
// de andere maps alvast op de achtergrond laden, zodat wisselen direct gaat
async function preloadMaps() {
  if (IS_HEADSET) return; // op een bril alleen laden wat nodig is
  for (const id of MAP_IDS) {
    await new Promise((r) => setTimeout(r, 3000)); // even ademruimte tussen het zware werk
    if (vrOn()) return;
    try { await getMap(id); } catch (e) { console.warn(e); }
  }
}

let mmS = 40, mmR = 8;
function buildMinimap() {
  const S = mmS = mapHalf, R = mmR = Math.min(8, 1600 / (2 * mapHalf)); // halve wereldgrootte, pixels per meter
  minimapBg.width = minimapBg.height = S * 2 * R;
  const c = minimapBg.getContext('2d');
  c.fillStyle = 'rgba(20,26,34,0.9)'; c.fillRect(0, 0, minimapBg.width, minimapBg.height);
  const sorted = colliders.filter(b => b.max.y > 0.2 && b.min.y > -0.5).sort((a, b) => a.max.y - b.max.y);
  for (const b of sorted) {
    if (b.max.y - b.min.y > 60) continue; // randmuren
    const h = Math.min(1, (b.max.y - Math.max(0, b.min.y)) / 7);
    c.fillStyle = `rgba(${120 + h * 100},${130 + h * 100},${150 + h * 90},${0.5 + h * 0.4})`;
    c.fillRect((b.min.x + S) * R, (b.min.z + S) * R, (b.max.x - b.min.x) * R, (b.max.z - b.min.z) * R);
  }
}

// ================================================================ lobby: jouw personage op een podium
const lobbyScene = new THREE.Scene();
const lobbyCam = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.1, 60);
lobbyScene.environment = envMap; lobbyScene.environmentIntensity = 0.7;
{
  const key = new THREE.DirectionalLight(0xfff0e0, 2.6); key.position.set(2, 4, 5);
  const rim = new THREE.DirectionalLight(0xff7a30, 3.5); rim.position.set(-3, 2.5, -3);
  const rim2 = new THREE.DirectionalLight(0x2ee6ff, 2.5); rim2.position.set(3, 1.5, -3);
  lobbyScene.add(key, rim, rim2, new THREE.HemisphereLight(0xbcd3ff, 0x30261e, 0.7));
}
const lobby = { char: null, model: null, gun: null, parts: {}, yaw: Math.PI - 0.45, targetYaw: Math.PI - 0.45, drag: false, dragX: 0 };
const podium = new THREE.Group();
{
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.12, 48), new THREE.MeshStandardMaterial({ color: 0x12161c, metalness: 0.8, roughness: 0.3 }));
  disc.position.y = -0.06;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.018, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.4, 0.3) }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.005;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.008, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.5, 3.5) }));
  ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.006;
  podium.add(disc, ring, ring2);
  lobbyScene.add(podium);
}
function buildLobbyChar() {
  if (lobby.char) lobbyScene.remove(lobby.char);
  const model = playerTemplate.clone(true);
  const parts = {};
  for (const n of ['Torso', 'Head', 'LegL', 'LegR', 'ArmL', 'ArmR']) parts[n] = model.getObjectByName(n);
  const gun = weaponTemplate.clone(true);
  gun.position.set(0.1, 0.48, -0.42);
  parts.Torso?.add(gun);
  const root = new THREE.Group(); root.add(model);
  lobbyScene.add(root);
  Object.assign(lobby, { char: root, model, gun, parts });
  showLook(profile.outfit, profile.skin);
}
// toon een outfit/wapenskin op het lobby-personage (ook gebruikt om in de winkel te "passen")
function showLook(outfit, wrap) {
  if (!lobby.char) return;
  applyOutfit(lobby.model, outfit, settings.hue);
  applySkin(lobby.gun, wrap, settings.hue);
}
function updateLobby(dt, t) {
  if (!lobby.char) return;
  updatePartyLobby(t);
  // personage rechts in beeld, ongeacht schermformaat
  const D = 7.2 + Math.min(partyChars.size, 4) * 1.1;
  const halfW = Math.tan(THREE.MathUtils.degToRad(lobbyCam.fov / 2)) * D * lobbyCam.aspect;
  const off = halfW * (lobbyCam.aspect > 1.3 ? 0.42 : 0.3);
  lobbyCam.position.set(-off, 1.3, D);
  lobbyCam.lookAt(-off, 0.9, 0);
  lobby.yaw += (lobby.targetYaw - lobby.yaw) * Math.min(1, dt * 8);
  lobby.char.rotation.y = lobby.yaw + (lobby.drag ? 0 : Math.sin(t * 0.4) * 0.08);
  podium.rotation.y = t * 0.15;
  const p = lobby.parts, b = Math.sin(t * 1.6);
  if (lobby.dance && t < lobby.danceUntil) {
    if (!lobby.danceT0) lobby.danceT0 = t;
    lobby.gun.visible = false;
    danceAnim(p, lobby.model, lobby.dance, t - lobby.danceT0);
    return;
  }
  lobby.dance = null; lobby.danceT0 = 0; lobby.gun.visible = true;
  lobby.model.rotation.set(0, 0, 0); lobby.model.position.set(0, 0, 0);
  resetPose(p);
  if (p.Torso) { p.Torso.position.y = 0.95 + b * 0.008; p.Torso.rotation.x = -0.05 + b * 0.015; p.Torso.rotation.y = 0.12; }
  if (p.Head) { p.Head.rotation.x = 0.05 + Math.sin(t * 0.7) * 0.04; p.Head.rotation.y = -0.15 + Math.sin(t * 0.45) * 0.12; }
  if (p.ArmL) p.ArmL.rotation.set(1.25 + b * 0.02, 0, -0.32);
  if (p.ArmR) p.ArmR.rotation.set(1.33 + b * 0.02, 0, 0.62);
  if (p.LegL) { p.LegL.rotation.set(0.06, 0, 0.04); p.LegR.rotation.set(-0.08, 0, -0.04); }
  if (lobby.gun) lobby.gun.rotation.x = -0.12;
}
// personage draaien door te slepen
canvas.addEventListener('pointerdown', (e) => { if (menuOpen() && e.button === 0) { lobby.drag = true; lobby.dragX = e.clientX; } });
addEventListener('pointermove', (e) => { if (lobby.drag) { lobby.targetYaw += (e.clientX - lobby.dragX) * 0.012; lobby.dragX = e.clientX; } });
addEventListener('pointerup', () => { lobby.drag = false; });
function menuOpen() { return !$('menu').classList.contains('hidden'); }
// in het menu tekenen we het lobby-personage in plaats van het wapen in je handen
function syncMenuRender() {
  if (!vmPass) return;
  const m = menuOpen();
  vmPass.scene = m ? lobbyScene : vmScene;
  vmPass.camera = m ? lobbyCam : vmCam;
  $('hud').classList.toggle('hidden', m || !started);
}

// ================================================================ effecten
function radialTex(stops, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const dotTex = radialTex([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,0.6)'], [1, 'rgba(255,255,255,0)']]);

// --- deeltjes (vonken)
const MAXP = 2000;
const pPos = new Float32Array(MAXP * 3).fill(-9999), pCol = new Float32Array(MAXP * 3);
const pVel = new Float32Array(MAXP * 3), pBase = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP), pMax = new Float32Array(MAXP), pGrav = new Float32Array(MAXP);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.09, map: dotTex, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
points.frustumCulled = false;
scene.add(points);
let pIdx = 0;
function emit(pos, vx, vy, vz, r, g, b, life, grav = 9) {
  const i = pIdx; pIdx = (pIdx + 1) % MAXP;
  pPos[i * 3] = pos.x; pPos[i * 3 + 1] = pos.y; pPos[i * 3 + 2] = pos.z;
  pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz;
  pBase[i * 3] = r; pBase[i * 3 + 1] = g; pBase[i * 3 + 2] = b;
  pLife[i] = pMax[i] = life; pGrav[i] = grav;
}
function burst(pos, normal, n, color, speed = 5, life = 0.35, grav = 9) {
  for (let k = 0; k < n; k++) {
    const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.4).add(normal).normalize();
    const s = speed * (0.3 + Math.random());
    emit(pos, d.x * s, d.y * s, d.z * s, color[0], color[1], color[2], life * (0.5 + Math.random()), grav);
  }
}
function updateParticles(dt) {
  for (let i = 0; i < MAXP; i++) {
    if (pLife[i] <= 0) continue;
    pLife[i] -= dt;
    const i3 = i * 3;
    if (pLife[i] <= 0) { pCol[i3] = pCol[i3 + 1] = pCol[i3 + 2] = 0; pPos[i3 + 1] = -9999; continue; }
    pVel[i3 + 1] -= pGrav[i] * dt;
    pVel[i3] *= 1 - 2 * dt; pVel[i3 + 2] *= 1 - 2 * dt;
    pPos[i3] += pVel[i3] * dt; pPos[i3 + 1] += pVel[i3 + 1] * dt; pPos[i3 + 2] += pVel[i3 + 2] * dt;
    const k = pLife[i] / pMax[i];
    pCol[i3] = pBase[i3] * k; pCol[i3 + 1] = pBase[i3 + 1] * k * k; pCol[i3 + 2] = pBase[i3 + 2] * k * k;
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;
}

// --- tracers
const tracerGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 5, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
const tracers = [];
for (let i = 0; i < 24; i++) {
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  m.visible = false; m.frustumCulled = false; m.userData.life = 0;
  scene.add(m); tracers.push(m);
}
let tracerIdx = 0;
function spawnTracer(from, to, color) {
  const m = tracers[tracerIdx]; tracerIdx = (tracerIdx + 1) % tracers.length;
  const len = from.distanceTo(to);
  // laat de tracer als een korte "kogel" bewegen
  m.userData = { life: Math.min(0.12, len / 300), max: Math.min(0.12, len / 300), from: from.clone(), to: to.clone(), len };
  m.position.copy(from); m.lookAt(to);
  m.scale.set(1, 1, Math.min(len, 6));
  if (color) m.material.color.copy(color); else m.material.color.setRGB(3, 1.6, 0.6);
  m.visible = true;
}
function updateTracers(dt) {
  for (const m of tracers) {
    if (!m.visible) continue;
    const u = m.userData;
    u.life -= dt;
    if (u.life <= 0) { m.visible = false; continue; }
    const k = 1 - u.life / u.max;
    m.position.lerpVectors(u.from, u.to, k * Math.max(0, 1 - 6 / u.len));
    m.material.opacity = 0.4 + 0.6 * (1 - k);
  }
}

// --- kogelgaten
const decalGeo = new THREE.PlaneGeometry(0.14, 0.14);
const decalMat = new THREE.MeshStandardMaterial({
  map: radialTex([[0, 'rgba(5,5,5,1)'], [0.35, 'rgba(15,12,10,0.95)'], [0.6, 'rgba(30,25,20,0.5)'], [1, 'rgba(0,0,0,0)']]),
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1,
});
const decals = [];
let decalIdx = 0;
function addDecal(point, normal) {
  let d = decals[decalIdx];
  if (!d) { d = new THREE.Mesh(decalGeo, decalMat); decals[decalIdx] = d; scene.add(d); }
  decalIdx = (decalIdx + 1) % 150;
  d.position.copy(point).addScaledVector(normal, 0.004);
  d.lookAt(point.clone().add(normal));
  d.rotateZ(Math.random() * Math.PI * 2);
  d.scale.setScalar(0.7 + Math.random() * 0.5);
}

// --- muzzle flash op het eigen wapen
const flashMat = new THREE.SpriteMaterial({ map: radialTex([[0, 'rgba(255,255,230,1)'], [0.2, 'rgba(255,200,90,0.9)'], [0.5, 'rgba(255,110,20,0.35)'], [1, 'rgba(255,60,0,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(3, 2.2, 1.4) });
const muzzleFlash = new THREE.Sprite(flashMat);
muzzleFlash.visible = false;

// ================================================================ eigen speler
const me = {
  id: 0, pos: new THREE.Vector3(0, 0.1, 0), vel: new THREE.Vector3(), yaw: 0, pitch: 0,
  onGround: false, crouch: false, height: P.height, eyeH: P.eye, eyeSmooth: P.eye,
  hp: 100, alive: false, ammo: W.mag, reloading: 0, fireCd: 0, ads: 0, sprinting: false,
  recoil: 0, recoilYaw: 0, spread: 0, stepT: 0, lastDamage: 0, kills: 0, lastKillTime: 0, multi: 0,
  sh: 0, switchT: 0, healing: null, healT: 0, healMax: 1, reloadMax: 1.6,
};
const keys = {};
let mouseDown = false, rightDown = false, locked = false, chatOpen = false, started = false;

let vmGun, viewModel, vmMag, vmMagBase, muzzleNode;
function buildViewModel() {
  viewModel = new THREE.Group();
  vmCam.add(viewModel);
  setViewItem({ k: 'w', t: 'ar', r: 0 });
}
// het wapen of de heal in je hand (eerste persoon)
function setViewItem(s) {
  if (vmGun) { vmGun.parent?.remove(vmGun); untrackSkin(vmGun); vmGun = null; }
  vmMag = null; vmMagBase = null; muzzleNode = null;
  if (!s) return;
  if (s.k !== 'w') {
    const h = new THREE.Group(), m = buildHeal(s.t);
    m.scale.setScalar(0.55); m.rotation.set(0.35, 0.6, 0); m.position.set(-0.03, 0.03, -0.06);
    h.add(m); viewModel.add(h); vmGun = h;
    return;
  }
  const g = buildGun(s.t);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  g.scale.setScalar(VM_SCALE);
  vmGun = g;
  applySkin(g, profile.skin, settings.hue);
  // holografisch vizier: doorzichtige lens met rode stip
  const lensMesh = g.getObjectByName('SightLens');
  if (lensMesh) {
    lensMesh.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.8, 1), transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }); });
    const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: new THREE.Color(8, 0.4, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    dot.scale.setScalar(0.0035);
    dot.position.set(0, 0.115, -0.02);
    dot.renderOrder = 5;
    g.add(dot);
  }
  g.getObjectByName('LaserDot')?.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.2, 0.1) }); });
  viewModel.add(g);
  vmMag = g.getObjectByName('Magazine');
  vmMagBase = vmMag ? vmMag.position.clone() : null;
  muzzleNode = g.getObjectByName('MuzzlePoint') || g;
  muzzleNode.add(muzzleFlash);
  muzzleFlash.scale.setScalar(0.18 / VM_SCALE);
}

// ================================================================ botsingen
// raster zodat we niet elke keer alle duizenden blokken hoeven te testen
const GRID = 8, colGrid = new Map();
function buildColGrid() {
  colGrid.clear();
  for (const b of colliders) {
    for (let gx = Math.floor(b.min.x / GRID); gx <= Math.floor(b.max.x / GRID); gx++) {
      for (let gz = Math.floor(b.min.z / GRID); gz <= Math.floor(b.max.z / GRID); gz++) {
        const k = gx * 10007 + gz;
        let a = colGrid.get(k); if (!a) colGrid.set(k, a = []);
        a.push(b);
      }
    }
  }
}
// hoogte van het terrein (bilineair uit het hoogteraster van Blender)
function terrainH(x, z) {
  if (!terrain) return -1e9;
  const { half, n, step, h } = terrain;
  const fx = Math.min(n - 1.001, Math.max(0, (x + half) / step)), fy = Math.min(n - 1.001, Math.max(0, (-z + half) / step));
  const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
  const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}
function hitBox(x, y, z, h) {
  const R = P.radius;
  const g = colGrid.get(Math.floor(x / GRID) * 10007 + Math.floor(z / GRID));
  const near = (Math.floor((x - R) / GRID) === Math.floor((x + R) / GRID) && Math.floor((z - R) / GRID) === Math.floor((z + R) / GRID)) ? (g || []) : colliders;
  for (const b of near) {
    if (x + R > b.min.x && x - R < b.max.x && z + R > b.min.z && z - R < b.max.z && y + h > b.min.y && y < b.max.y) return b;
  }
  return null;
}

function moveAxis(axis, amount) {
  if (amount === 0) return;
  const p = me.pos;
  p[axis] += amount;
  for (let iter = 0; iter < 4; iter++) {
    const b = hitBox(p.x, p.y, p.z, me.height);
    if (!b) return;
    // traptreden / kleine richels: stap erop
    const rise = b.max.y - p.y;
    if (rise > 0 && rise <= P.step && (me.onGround || me.vel.y <= 0) && !hitBox(p.x, b.max.y + 0.001, p.z, me.height)) {
      p.y = b.max.y + 0.001;
      continue;
    }
    if (amount > 0) p[axis] = b.min[axis] - P.radius - 0.0005;
    else p[axis] = b.max[axis] + P.radius + 0.0005;
    me.vel[axis] = 0;
  }
}

function physics(dt) {
  const fwd = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  if (me.dance && (fwd || side || keys.Space || keys.KeyC)) stopDance();
  const wish = new THREE.Vector3();
  if (!chatOpen && me.alive) {
    wish.set(-Math.sin(me.yaw) * fwd + Math.cos(me.yaw) * side, 0, -Math.cos(me.yaw) * fwd - Math.sin(me.yaw) * side);
    if (wish.lengthSq() > 0) wish.normalize();
  }
  // bukken
  const wantCrouch = !chatOpen && keys.KeyC;
  if (wantCrouch) { me.crouch = true; me.height = P.crouchHeight; }
  else if (me.crouch && !hitBox(me.pos.x, me.pos.y, me.pos.z, P.height)) { me.crouch = false; me.height = P.height; }
  me.eyeH = me.crouch ? P.crouchEye : P.eye;

  me.sprinting = !chatOpen && keys.ShiftLeft && fwd > 0 && !me.crouch && me.ads < 0.3 && me.reloading <= 0;
  let speed = me.crouch ? P.crouchSpeed : me.sprinting ? P.sprint : P.walk;
  if (me.ads > 0.5 || me.healing) speed = Math.min(speed, P.adsSpeed);

  const v = me.vel;
  if (me.onGround) {
    const sp = Math.hypot(v.x, v.z);
    if (sp > 0) { const drop = sp * P.friction * dt; const k = Math.max(0, sp - drop) / sp; v.x *= k; v.z *= k; }
  }
  if (me.drop) {
    // luchtlanding: vrije val, onder 40 m gaat de glijder open
    const above = me.pos.y - terrainH(me.pos.x, me.pos.z);
    const glide = above < 40;
    speed = glide ? 13 : 20;
    v.y = Math.max(v.y - P.gravity * dt, glide ? -5 : -26) + P.gravity * dt;
    $('dropui').textContent = tr(glide ? 'glider' : 'freefall', { h: Math.round(above) });
  }
  const acc = me.onGround || me.drop ? P.accel : P.airAccel;
  const cur = v.x * wish.x + v.z * wish.z;
  const add = Math.max(0, Math.min(acc * speed * dt * 0.15, speed - cur));
  v.x += wish.x * add; v.z += wish.z * add;

  if (keys.Space && me.onGround && !chatOpen && me.alive) { v.y = P.jump; me.onGround = false; sfx.jump(); }
  v.y -= P.gravity * dt;

  const wasGround = me.onGround;
  moveAxis('x', v.x * dt);
  moveAxis('z', v.z * dt);
  // verticaal
  me.pos.y += v.y * dt;
  me.onGround = false;
  const b = hitBox(me.pos.x, me.pos.y, me.pos.z, me.height);
  if (b) {
    if (v.y <= 0) { me.pos.y = b.max.y + 0.0005; me.onGround = true; if (!wasGround && v.y < -9) sfx.step(null, true); }
    else me.pos.y = b.min.y - me.height - 0.0005;
    v.y = 0;
  } else if (wasGround && v.y <= 0) {
    // blijf aan de grond plakken bij trap af
    for (const d of [0.1, 0.25, 0.5]) {
      if (hitBox(me.pos.x, me.pos.y - d, me.pos.z, me.height)) {
        const bb = hitBox(me.pos.x, me.pos.y - d, me.pos.z, me.height);
        me.pos.y = bb.max.y + 0.0005; me.onGround = true; v.y = 0; break;
      }
    }
  }
  if (terrain) {
    const gy = terrainH(me.pos.x, me.pos.z);
    if (me.pos.y < gy || (wasGround && v.y <= 0 && !me.onGround && me.pos.y - gy < 0.6)) {
      if (!wasGround && v.y < -9) sfx.step(null, true);
      me.pos.y = gy; me.onGround = true; v.y = 0;
    }
    if (me.drop && me.onGround) { me.drop = false; $('dropui').classList.add('hidden'); }
  }
  if (me.pos.y < -30) { me.pos.set(0, 3, 0); v.set(0, 0, 0); }

  // voetstappen
  const hs = Math.hypot(v.x, v.z);
  if (me.onGround && hs > 1.5) {
    me.stepT -= dt * hs;
    if (me.stepT <= 0) { me.stepT = 2.6; if (!me.crouch) sfx.step(null, me.sprinting); }
  }
}

// ================================================================ schieten
const ray = new THREE.Ray();
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
const _box = new THREE.Box3();

function boxNormal(p, b) {
  const e = 0.01;
  if (Math.abs(p.x - b.min.x) < e) return new THREE.Vector3(-1, 0, 0);
  if (Math.abs(p.x - b.max.x) < e) return new THREE.Vector3(1, 0, 0);
  if (Math.abs(p.y - b.min.y) < e) return new THREE.Vector3(0, -1, 0);
  if (Math.abs(p.y - b.max.y) < e) return new THREE.Vector3(0, 1, 0);
  if (Math.abs(p.z - b.min.z) < e) return new THREE.Vector3(0, 0, -1);
  return new THREE.Vector3(0, 0, 1);
}

function raycastWorld(r, maxD) {
  let best = maxD, bestBox = null, normal = null;
  for (const b of colliders) {
    if (r.intersectBox(b, tmpV)) {
      const d = tmpV.distanceTo(r.origin);
      if (d < best) { best = d; bestBox = b; }
    }
  }
  if (terrain) {
    // langs de straal stappen tot we onder het terrein komen
    const o = r.origin, dv = r.direction;
    let prev = 0;
    for (let t = 0.5; t < best; t += 0.75) {
      if (o.y + dv.y * t < terrainH(o.x + dv.x * t, o.z + dv.z * t)) {
        let lo = prev, hi = t;
        for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; if (o.y + dv.y * m < terrainH(o.x + dv.x * m, o.z + dv.z * m)) hi = m; else lo = m; }
        best = hi; bestBox = null;
        const px = o.x + dv.x * hi, pz = o.z + dv.z * hi;
        normal = new THREE.Vector3(terrainH(px - 0.5, pz) - terrainH(px + 0.5, pz), 1, terrainH(px, pz - 0.5) - terrainH(px, pz + 0.5)).normalize();
        break;
      }
      prev = t;
    }
  }
  return { dist: best, box: bestBox, normal };
}

function playerBoxes(rp) {
  const p = rp.renderPos, crouch = rp.anim & 4;
  const bodyTop = crouch ? 1.05 : 1.52;
  const body = new THREE.Box3(new THREE.Vector3(p.x - 0.3, p.y, p.z - 0.3), new THREE.Vector3(p.x + 0.3, p.y + bodyTop, p.z + 0.3));
  const hy = p.y + (crouch ? 1.28 : 1.73);
  const head = new THREE.Box3(new THREE.Vector3(p.x - 0.17, hy - 0.17, p.z - 0.17), new THREE.Vector3(p.x + 0.17, hy + 0.19, p.z + 0.17));
  return { body, head };
}

function muzzleWorld() {
  // muzzle in vmCam-ruimte -> wereldruimte via de echte camera
  muzzleNode.updateWorldMatrix(true, false);
  const local = new THREE.Vector3().setFromMatrixPosition(muzzleNode.matrixWorld);
  vmCam.updateMatrixWorld();
  local.applyMatrix4(vmCam.matrixWorldInverse);
  return local.applyMatrix4(camera.matrixWorld);
}

function shoot() {
  const w = curW(), s = curSlot();
  me.fireCd = w.rate;
  me.ammo--; inv.mags[inv.sel] = me.ammo;
  updateAmmo(); renderHotbar();
  sfx.shot(null, s.t);

  const ads = me.ads > 0.6, multi = w.pellets > 1;
  const moving = Math.hypot(me.vel.x, me.vel.z);
  const spread = (ads ? w.ads : w.spread) + Math.min(moving / 8, 1) * (ads ? 0.008 : 0.025) * (multi ? 0.3 : 1) + (me.onGround ? 0 : 0.05) + me.spread;
  if (!multi) me.spread = Math.min(me.spread + (ads ? 0.0015 : 0.004) * (w.auto ? 1 : 1.6), 0.03);

  camera.updateMatrixWorld();
  let q = camera.quaternion, origin = camera.getWorldPosition(new THREE.Vector3());
  if (vrOn() && vr.gun) {
    // in VR schiet je vanuit de loop van het geweer in je hand
    q = vr.gun.getWorldQuaternion(new THREE.Quaternion());
    origin = vr.muzzle.getWorldPosition(new THREE.Vector3());
    vr.haptic?.(multi || w.scope ? 0.9 : 0.5, multi || w.scope ? 60 : 35);
  }
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q), right = new THREE.Vector3(1, 0, 0).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const from = vrOn() && vr.muzzle ? origin.clone() : muzzleWorld();
  const seq = ++shotSeq, hits = new Map(), ends = [];
  for (let i = 0; i < w.pellets; i++) {
    const a = Math.random() * Math.PI * 2, r = (multi ? 0.3 + Math.random() * 0.7 : Math.sqrt(Math.random())) * spread * (vrOn() ? 0.6 : 1);
    const dir = fwd.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
    ray.set(origin, dir);
    const world = raycastWorld(ray, w.range);
    let hitPlayer = null, hitHead = false, best = world.dist;
    for (const rp of remotes.values()) {
      if (!rp.alive || !rp.model.visible) continue;
      const { body, head } = playerBoxes(rp);
      if (ray.intersectBox(head, tmpV)) { const d = tmpV.distanceTo(ray.origin); if (d < best) { best = d; hitPlayer = rp; hitHead = true; } }
      if (ray.intersectBox(body, tmpV)) { const d = tmpV.distanceTo(ray.origin); if (d < best - 0.05) { best = d; hitPlayer = rp; hitHead = false; } }
    }
    const end = ray.at(best, new THREE.Vector3());
    if (i < 5) { spawnTracer(from, end); ends.push([end.x, end.y, end.z].map((v) => +v.toFixed(2))); }
    if (hitPlayer) {
      const k = hitPlayer.id + (hitHead ? 'h' : 'b');
      const e = hits.get(k) || { id: hitPlayer.id, head: hitHead, n: 0 };
      e.n++; hits.set(k, e);
      const c = hitPlayer.color;
      burst(end, dir.clone().negate(), hitHead ? 20 : 10, [c.r * 6, c.g * 6, c.b * 6], 4, 0.4, 6);
    } else if (world.box || world.normal) {
      const n = world.normal || boxNormal(end, world.box);
      burst(end, n, multi ? 4 : 10, [5, 2.6, 0.8], 6, 0.3, 12);
      if (!multi || i < 3) { burst(end, n, 4, [0.5, 0.45, 0.4], 1.5, 0.6, 2); addDecal(end, n); }
      if (i === 0) sfx.impact(end);
    }
  }
  net({ t: 'shot', o: [from.x, from.y, from.z].map((v) => +v.toFixed(2)), e: multi ? ends : ends[0], w: s.t });
  let any = false, anyHead = false;
  for (const h of hits.values()) { net({ t: 'hit', target: h.id, head: h.head, n: h.n, s: seq }); any = true; anyHead ||= h.head; }
  if (any) { showHitmarker(anyHead ? 'head' : ''); sfx.hit(anyHead); }

  // terugslag (sterker bij zware wapens)
  const kick = (ads ? 0.55 : 1) * (w.recoil / 0.013);
  me.recoil += (0.013 + Math.random() * 0.006) * kick * (me.crouch ? 0.7 : 1);
  me.recoilYaw += (Math.random() - 0.45) * 0.008 * Math.min(kick, 2);
  vmState.kick = Math.min(2.2, 0.6 + kick * 0.4);
  if (muzzleNode) {
    muzzleFlash.visible = true; muzzleFlash.material.rotation = Math.random() * 6.28;
    flashT = 0.035; muzzleFlash.scale.setScalar((0.14 + Math.random() * 0.1) * (multi || w.scope ? 1.6 : 1) / VM_SCALE);
  }
  vmFlash.intensity = 1.2; worldFlash.intensity = 5;
  worldFlash.position.copy(from);
}
let flashT = 0;

function startReload() {
  const w = curW();
  if (!w || me.reloading > 0 || me.ammo >= w.mag || !me.alive) return;
  if (inv.ammo[w.ammo] <= 0) { toast(tr('noAmmo')); return; }
  me.reloadMax = me.reloading = w.reload * RELOAD_MULT[curRar()];
  sfx.reload();
}

function updateWeapon(dt) {
  me.fireCd -= dt;
  if (me.switchT > 0) me.switchT -= dt;
  const w = curW(), s = curSlot();
  if (me.reloading > 0) {
    me.reloading -= dt;
    if (me.reloading <= 0 && w) {
      const take = Math.min(w.mag - me.ammo, inv.ammo[w.ammo]);
      me.ammo += take; inv.ammo[w.ammo] -= take; inv.mags[inv.sel] = me.ammo;
      updateAmmo(); renderHotbar();
    }
  }
  const ready = me.alive && locked && !chatOpen && !me.sprinting && me.switchT <= 0 && !me.dance && !me.drop;
  if (s?.k === 'h') {
    if (clickQueued && ready) startHeal();
    clickQueued = false;
  } else if (w) {
    const trigger = w.auto ? mouseDown : clickQueued;
    if (trigger && ready && me.reloading <= 0) {
      if (me.ammo <= 0) { if (me.fireCd <= 0) { sfx.empty(); me.fireCd = 0.3; startReload(); } }
      else if (me.fireCd <= 0) shoot();
    }
    if (!w.auto && (me.fireCd <= 0.12 || !mouseDown)) clickQueued = false; // klik even onthouden als je net te vroeg klikt
    // leeg: automatisch herladen
    if (me.alive && me.ammo <= 0 && me.reloading <= 0 && me.fireCd <= 0 && inv.ammo[w.ammo] > 0 && !mouseDown) startReload();
  } else clickQueued = false;
  if (me.healing) {
    me.healT -= dt;
    $('healfill').style.width = `${(1 - me.healT / me.healMax) * 100}%`;
    if (!me.alive || curSlot()?.t !== me.healing) cancelHeal();
    else if (me.healT <= 0) finishHeal();
  }
  me.spread = Math.max(0, me.spread - dt * 0.05);
  // ADS
  const wantAds = rightDown && me.alive && me.reloading <= 0 && !me.sprinting && !!w;
  me.ads += ((wantAds ? 1 : 0) - me.ads) * Math.min(1, dt * (w?.scope ? 10 : 14));
  // recoil herstel (camera)
  const rec = me.recoil * Math.min(1, dt * 9);
  me.recoil -= rec;
  me.pitch += rec * 0.9;
  const ry = me.recoilYaw * Math.min(1, dt * 9);
  me.recoilYaw -= ry; me.yaw += ry;
  me.pitch = Math.max(-1.55, Math.min(1.55, me.pitch));

  if (flashT > 0) { flashT -= dt; if (flashT <= 0) muzzleFlash.visible = false; }
  vmFlash.intensity *= Math.max(0, 1 - dt * 30);
  worldFlash.intensity *= Math.max(0, 1 - dt * 30);
  for (const l of remoteFlashes) l.intensity *= Math.max(0, 1 - dt * 25);
}

// view-model beweging (sway, bob, recoil, herladen, sprint)
let scopeOn = false;
const vmState = { swayX: 0, swayY: 0, bob: 0, kick: 0, sprint: 0, mouseX: 0, mouseY: 0, land: 0 };
function updateViewModel(dt, t) {
  if (!viewModel) return;
  const s = vmState;
  const hs = Math.hypot(me.vel.x, me.vel.z);
  if (me.onGround) s.bob += dt * hs * 1.25;
  s.swayX += (-s.mouseX * 0.0009 - s.swayX) * Math.min(1, dt * 8);
  s.swayY += (s.mouseY * 0.0009 - s.swayY) * Math.min(1, dt * 8);
  s.mouseX *= Math.max(0, 1 - dt * 20); s.mouseY *= Math.max(0, 1 - dt * 20);
  s.kick *= Math.max(0, 1 - dt * 18);
  s.sprint += ((me.sprinting && hs > 3 ? 1 : 0) - s.sprint) * Math.min(1, dt * 8);

  const a = me.ads;
  const bobAmt = (1 - a * 0.85) * Math.min(hs / P.walk, 1.4);
  const hip = new THREE.Vector3(0.115, -0.115, -0.2);
  const ads = new THREE.Vector3(0, -(GUN_SIGHT[curSlot()?.t] ?? 0.115) * VM_SCALE, -0.15);
  const pos = hip.lerp(ads, a);
  pos.x += Math.sin(s.bob) * 0.012 * bobAmt + s.swayX * (1 - a * 0.7);
  pos.y += -Math.abs(Math.cos(s.bob)) * 0.012 * bobAmt + s.swayY * (1 - a * 0.7) + Math.sin(t * 1.6) * 0.002 * (1 - a);
  pos.z += s.kick * (0.05 - a * 0.025);
  pos.y -= s.land;
  s.land *= Math.max(0, 1 - dt * 8);

  let rx = s.kick * (0.07 - a * 0.04) + s.swayY * 2, ry = s.swayX * 2, rz = s.swayX * 1.5;
  // sprint pose
  pos.x -= s.sprint * 0.05; pos.y -= s.sprint * 0.04;
  ry += s.sprint * 0.7; rx -= s.sprint * 0.25; rz += s.sprint * 0.2;
  // herlaad animatie
  if (me.reloading > 0) {
    const k = 1 - me.reloading / me.reloadMax;
    const e = Math.sin(Math.min(1, k * 1.15) * Math.PI);
    rx -= e * 0.5; rz += e * 0.55; pos.y -= e * 0.06;
    if (vmMag) {
      const drop = k < 0.5 ? Math.min(1, k * 4) : Math.max(0, 1 - (k - 0.5) * 3.5);
      vmMag.position.copy(vmMagBase); vmMag.position.y -= drop * 0.3; vmMag.visible = !(k > 0.3 && k < 0.5);
    }
  } else if (vmMag) { vmMag.position.copy(vmMagBase); vmMag.visible = true; }

  pos.y -= Math.max(0, me.switchT) * 0.5; // wisselen: wapen even omlaag
  if (me.healing) { const e = Math.min(1, (me.healMax - me.healT) * 4); pos.y += e * 0.03; rx += e * 0.4 + Math.sin(t * 9) * 0.03 * e; }
  viewModel.position.copy(pos);
  viewModel.rotation.set(rx, ry, rz);
  const scoped = !!curW()?.scope && a > 0.85 && !vrOn();
  if (scoped !== scopeOn) { scopeOn = scoped; $('scope').classList.toggle('hidden', !scoped); }
  viewModel.visible = me.alive && !me.dance && !scoped;
  crosshairEl.style.opacity = a > 0.5 || s.sprint > 0.5 ? 0 : 1;
}

// ================================================================ andere spelers
const remotes = new Map();
const playerInfo = new Map(); // id -> {name,hue,kills,deaths,ping}

function makeNameTag(rp) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true, fog: false }));
  sp.scale.set(1.3, 0.325, 1);
  sp.position.y = 2.25;
  sp.renderOrder = 10;
  rp.tag = { canvas: c, tex, sprite: sp, lastHp: -1, lastName: '' };
  return sp;
}
function drawNameTag(rp) {
  const t = rp.tag, info = playerInfo.get(rp.id) || {};
  const name = info.name || '...';
  if (t.lastHp === rp.hp && t.lastName === name) return;
  t.lastHp = rp.hp; t.lastName = name;
  const g = t.canvas.getContext('2d');
  g.clearRect(0, 0, 256, 64);
  g.font = 'bold 26px Segoe UI, sans-serif'; g.textAlign = 'center';
  g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(name, 128, 30);
  g.fillStyle = `hsl(${info.hue ?? 0},100%,72%)`; g.fillText(name, 128, 30);
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(48, 42, 160, 10);
  g.fillStyle = rp.hp > 35 ? '#5effb0' : '#ff4d3d'; g.fillRect(50, 44, 156 * rp.hp / 100, 6);
  t.tex.needsUpdate = true;
}

function createRemote(id) {
  const info = playerInfo.get(id) || { hue: 0 };
  const model = playerTemplate.clone(true);
  const color = new THREE.Color().setHSL(info.hue / 360, 0.85, 0.5);
  applyOutfit(model, info.outfit, info.hue);
  const parts = {};
  for (const n of ['Torso', 'Head', 'LegL', 'LegR', 'ArmL', 'ArmR']) parts[n] = model.getObjectByName(n);
  // wapen in handen
  const gun = weaponTemplate.clone(true);
  gun.position.set(0.1, 0.48, -0.42);
  if (parts.Torso) parts.Torso.add(gun);
  applySkin(gun, info.skin, info.hue);
  const root = new THREE.Group();
  root.add(model);
  const rp = {
    id, root, model, parts, gun, color, held: 2, buffer: [], renderPos: new THREE.Vector3(), yaw: 0, pitch: 0, anim: 0,
    hp: 100, alive: false, phase: 0, deathT: 0, lastPos: new THREE.Vector3(), speed: 0, stepT: 0, hue: info.hue,
  };
  root.add(makeNameTag(rp));
  scene.add(root);
  remotes.set(id, rp);
  drawNameTag(rp);
  return rp;
}
function removeRemote(id) {
  const rp = remotes.get(id);
  if (!rp) return;
  scene.remove(rp.root);
  untrackSkin(rp.gun); untrackSkin(rp.model);
  remotes.delete(id);
}
function refreshRemoteColors(rp) {
  const info = playerInfo.get(rp.id);
  if (!info || info.hue === rp.hue) return;
  // kleur veranderd -> opnieuw maken
  removeRemote(rp.id);
  const n = createRemote(rp.id);
  Object.assign(n, { buffer: rp.buffer, alive: rp.alive, hp: rp.hp });
}

const INTERP = 100; // ms
function angleLerp(a, b, t) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; }

function updateRemotes(dt, now) {
  const rt = now - INTERP;
  for (const rp of remotes.values()) {
    const buf = rp.buffer;
    while (buf.length > 2 && buf[1].t <= rt) buf.shift();
    if (buf.length === 0) continue;
    let s = buf[0];
    if (buf.length >= 2 && buf[0].t <= rt) {
      const a = buf[0], b = buf[1];
      const k = Math.min(1, (rt - a.t) / Math.max(1, b.t - a.t));
      rp.renderPos.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
      rp.yaw = angleLerp(a.yaw, b.yaw, k); rp.pitch = a.pitch + (b.pitch - a.pitch) * k; rp.anim = b.anim;
    } else { rp.renderPos.set(s.x, s.y, s.z); rp.yaw = s.yaw; rp.pitch = s.pitch; rp.anim = s.anim; }

    const moved = Math.hypot(rp.renderPos.x - rp.lastPos.x, rp.renderPos.z - rp.lastPos.z) / Math.max(dt, 1e-4);
    rp.lastPos.copy(rp.renderPos);
    rp.speed += (Math.min(moved, 12) - rp.speed) * Math.min(1, dt * 10);
    animateRemote(rp, dt);
    rp.root.visible = camWorld.distanceToSquared(rp.renderPos) < (mapBig ? 170 * 170 : 120 * 120);
    if (rp.tag) { rp.tag.sprite.visible = rp.alive; drawNameTag(rp); }
  }
}

function animateRemote(rp, dt) {
  const { root, model, parts } = rp;
  root.position.copy(rp.renderPos);
  root.rotation.y = rp.yaw;
  if (!rp.alive) {
    rp.deathT += dt;
    const k = Math.min(1, rp.deathT / 0.45);
    model.rotation.x = -k * k * Math.PI / 2;
    model.position.y = -k * 0.1;
    model.visible = rp.deathT < 2.6;
    return;
  }
  rp.deathT = 0;
  model.visible = true; model.rotation.set(0, 0, 0); model.position.set(0, 0, 0);
  if (rp.anim & 16) { // dansen
    if (rp.gun) rp.gun.visible = false;
    danceAnim(parts, model, EMOTE_IDS[(rp.anim >> 5) & 7], performance.now() / 1000);
    return;
  }
  if (rp.gun) rp.gun.visible = true;
  resetPose(parts);
  const crouch = rp.anim & 4, air = rp.anim & 8;
  const sp = rp.speed;
  rp.phase += dt * sp * 1.5;
  const swing = Math.sin(rp.phase) * Math.min(sp / 6, 1) * 0.75;
  if (parts.LegL) {
    parts.LegL.rotation.x = air ? 0.5 : crouch ? 0.9 + swing * 0.3 : swing;
    parts.LegR.rotation.x = air ? -0.2 : crouch ? 0.9 - swing * 0.3 : -swing;
  }
  if (parts.Torso) {
    parts.Torso.position.y = 0.95 - (crouch ? 0.42 : 0) + Math.abs(Math.cos(rp.phase)) * 0.03 * Math.min(sp / 6, 1);
    parts.Torso.rotation.x = rp.pitch * 0.45 - (rp.anim & 2 ? 0.15 : 0) - (crouch ? 0.15 : 0);
    parts.Torso.position.z = crouch ? 0.15 : 0;
  }
  if (parts.Head) parts.Head.rotation.x = rp.pitch * 0.55;
  if (parts.ArmL) { parts.ArmL.rotation.set(1.42 + rp.pitch * 0.5, 0, -0.32); }
  if (parts.ArmR) { parts.ArmR.rotation.set(1.5 + rp.pitch * 0.5, 0, 0.62); }
  if (rp.gun) rp.gun.rotation.x = rp.pitch * 0.5;

  // voetstappen van anderen
  if (!air && sp > 2.5 && !crouch) {
    rp.stepT -= dt * sp;
    if (rp.stepT <= 0) { rp.stepT = 2.6; if (camWorld.distanceToSquared(rp.renderPos) < 35 * 35) sfx.step(rp.renderPos, rp.anim & 2); }
  }
}

// ================================================================ dansjes (B)
const wheel = { open: false, x: 0, y: 0, sel: -1, list: [] };
let beatT = 0, beatStep = 0, myChar = null;
function resetPose(p) {
  for (const n of ['Torso', 'Head', 'LegL', 'LegR']) if (p[n]) { p[n].rotation.y = 0; p[n].rotation.z = 0; }
  if (p.Torso) p.Torso.position.x = 0;
}
// pose per dans; t = tijd in seconden
function danceAnim(p, model, id, t) {
  if (!p.Torso) return;
  const b = 2.2; // beats per seconde
  const ph = t * b * Math.PI * 2;
  const s = Math.sin(ph), c = Math.cos(ph), s2 = Math.sin(ph / 2);
  const set = (o, x, y, z) => o && o.rotation.set(x, y, z);
  p.Torso.position.set(0, 0.95, 0);
  model.position.set(0, 0, 0); model.rotation.set(0, 0, 0);
  switch (id) {
    case 'disco':
      p.Torso.rotation.set(0.05, s2 * 0.25, s * 0.08);
      set(p.ArmR, s2 > 0 ? 2.6 : 0.4, 0, s2 > 0 ? -0.5 : 0.8);
      set(p.ArmL, 0.3, 0, 0.4 + Math.abs(s) * 0.3);
      set(p.LegL, Math.max(0, s) * 0.5, 0, 0.05); set(p.LegR, Math.max(0, -s) * 0.5, 0, -0.05);
      set(p.Head, 0, s2 * 0.3, s * 0.1);
      model.position.y = Math.abs(s) * 0.05;
      break;
    case 'robot': {
      const q = (v) => Math.round(v * 3) / 3; // schokkerig
      p.Torso.rotation.set(0, q(s2) * 0.4, 0);
      set(p.ArmL, Math.PI / 2, 0, 0); set(p.ArmR, Math.PI / 2, 0, 0);
      p.ArmL.rotation.x = Math.PI / 2 + q(s) * 0.6; p.ArmR.rotation.x = Math.PI / 2 - q(s) * 0.6;
      set(p.Head, 0, -q(s2) * 0.7, 0);
      set(p.LegL, q(Math.max(0, s)) * 0.4, 0, 0); set(p.LegR, q(Math.max(0, -s)) * 0.4, 0, 0);
      break;
    }
    case 'jacks': {
      const k = (1 - c) / 2; // 0..1
      model.position.y = Math.abs(s) * 0.25;
      set(p.ArmL, 0, 0, 0.2 + k * 2.7); set(p.ArmR, 0, 0, -0.2 - k * 2.7);
      set(p.LegL, 0, 0, k * 0.35); set(p.LegR, 0, 0, -k * 0.35);
      p.Torso.rotation.set(0, 0, 0); set(p.Head, 0, 0, 0);
      break;
    }
    case 'zwaai':
      p.Torso.rotation.set(-0.05, 0, s * 0.12);
      set(p.ArmL, 2.9, 0, 0.3 + s * 0.4); set(p.ArmR, 2.9, 0, -0.3 + s * 0.4);
      set(p.LegL, 0, 0, 0.08); set(p.LegR, 0, 0, -0.08);
      set(p.Head, 0, 0, s * 0.15);
      model.position.y = Math.abs(c) * 0.06;
      break;
    case 'kip':
      p.Torso.rotation.set(0.35 + Math.abs(s) * 0.1, 0, 0);
      set(p.ArmL, 0.3, 0, 0.6 + Math.abs(s) * 0.9); set(p.ArmR, 0.3, 0, -0.6 - Math.abs(s) * 0.9);
      set(p.Head, -0.3 + s * 0.4, 0, 0);
      set(p.LegL, 0.4 + Math.max(0, s) * 0.5, 0, 0); set(p.LegR, 0.4 + Math.max(0, -s) * 0.5, 0, 0);
      p.Torso.position.y = 0.8;
      break;
    case 'tol':
      model.rotation.y = t * 7;
      set(p.ArmL, 0, 0, 1.55); set(p.ArmR, 0, 0, -1.55);
      p.Torso.rotation.set(0, 0, s * 0.06); set(p.Head, 0.2, 0, 0);
      set(p.LegL, 0, 0, 0.05); set(p.LegR, 0, 0, -0.05);
      model.position.y = 0.05 + Math.abs(s2) * 0.1;
      break;
    case 'breakdance':
      // op je handen draaien met de benen in de lucht
      model.rotation.set(Math.PI, t * 5, 0); model.position.y = 1.85;
      set(p.ArmL, Math.PI, 0, 0.25); set(p.ArmR, Math.PI, 0, -0.25);
      set(p.LegL, s * 0.6, 0, 0.6); set(p.LegR, -s * 0.6, 0, -0.6);
      p.Torso.rotation.set(0, 0, 0); set(p.Head, 0, 0, 0);
      break;
    case 'kampioen':
    default:
      p.Torso.rotation.set(-0.15, Math.sin(t * 2) * 0.2, 0);
      set(p.ArmL, 2.6 + s * 0.2, 0, 0.5); set(p.ArmR, 2.6 - s * 0.2, 0, -0.5);
      set(p.Head, -0.3, 0, 0);
      model.position.y = Math.max(0, s) * 0.35;
      set(p.LegL, Math.max(0, s) * 0.6, 0, 0.1); set(p.LegR, Math.max(0, s) * 0.6, 0, -0.1);
      break;
  }
}
function makeChar() {
  const model = playerTemplate.clone(true);
  const parts = {};
  for (const n of ['Torso', 'Head', 'LegL', 'LegR', 'ArmL', 'ArmR']) parts[n] = model.getObjectByName(n);
  const root = new THREE.Group(); root.add(model);
  model.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  applyOutfit(model, profile.outfit, settings.hue);
  return { root, model, parts };
}
function startDance(id) {
  if (!me.alive || !id) return;
  if (!myChar) { myChar = makeChar(); scene.add(myChar.root); }
  else applyOutfit(myChar.model, profile.outfit, settings.hue);
  me.dance = id; me.danceYaw = me.yaw; me.yaw += Math.PI; me.pitch = 0.1;
  myChar.root.visible = true;
  if (viewModel) viewModel.visible = false;
  beatT = 0; beatStep = 0;
}
function stopDance() {
  if (!me.dance) return;
  me.dance = null; me.yaw = me.danceYaw; me.pitch = 0;
  if (myChar) myChar.root.visible = false;
  if (viewModel) viewModel.visible = true;
}
function openWheel() {
  wheel.list = ownedEmotes();
  wheel.open = true; wheel.x = wheel.y = 0; wheel.sel = -1;
  const n = wheel.list.length;
  $('emoteitems').innerHTML = wheel.list.map((id, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return `<div class="emo" data-i="${i}" style="left:${180 + Math.cos(a) * 125}px;top:${180 + Math.sin(a) * 125}px"><i>${EMOTES[id].icon}</i>${EMOTES[id].name}</div>`;
  }).join('');
  $('emotewheel').classList.remove('hidden');
}
function moveWheel(dx, dy) {
  wheel.x += dx; wheel.y += dy;
  const l = Math.hypot(wheel.x, wheel.y);
  if (l > 120) { wheel.x *= 120 / l; wheel.y *= 120 / l; }
  if (l > 30) {
    const n = wheel.list.length;
    let a = Math.atan2(wheel.y, wheel.x) + Math.PI / 2;
    if (a < 0) a += Math.PI * 2;
    wheel.sel = Math.round(a / (Math.PI * 2 / n)) % n;
  }
  for (const el of $('emoteitems').children) el.classList.toggle('on', +el.dataset.i === wheel.sel);
}
function closeWheel(cancel) {
  wheel.open = false;
  $('emotewheel').classList.add('hidden');
  if (!cancel && wheel.sel >= 0) startDance(wheel.list[wheel.sel]);
}

// ================================================================ netwerk
let ws, connected = false, myId = 0, killsToWin = 25;
function net(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }

function connect() {
  return new Promise((resolve, reject) => {
    if (party.role === 'guest') {
      ws = { readyState: 1, send: (str) => party.sendGame(JSON.parse(str)) };
      connected = true; net({ t: 'join', name: settings.name, hue: settings.hue, skin: profile.skin, outfit: profile.outfit });
      resolve(); return;
    }
    if (local) {
      local.connect('me', (m) => setTimeout(() => onMessage(m), 0));
      ws = { readyState: 1, send: (str) => local.receive('me', JSON.parse(str)) };
      connected = true; net({ t: 'join', name: settings.name, hue: settings.hue, skin: profile.skin, outfit: profile.outfit });
      resolve(); return;
    }
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => { connected = true; net({ t: 'join', name: settings.name, hue: settings.hue, skin: profile.skin, outfit: profile.outfit }); resolve(); };
    ws.onerror = () => reject(new Error(tr('noConnect')));
    ws.onclose = () => { connected = false; if (started) { setStatus(tr('lostConnect')); document.exitPointerLock(); } };
    ws.onmessage = (e) => onMessage(JSON.parse(e.data));
  });
}

function setInfo(list) {
  for (const p of list) {
    const old = playerInfo.get(p.id);
    playerInfo.set(p.id, p);
    if (p.id === myId) { me.kills = p.kills; continue; }
    const rp = remotes.get(p.id);
    if (rp) {
      if (old && old.hue !== p.hue) refreshRemoteColors(rp);
      else {
        if (old && old.skin !== p.skin) applySkin(rp.gun, p.skin, p.hue);
        if (old && old.outfit !== p.outfit) applyOutfit(rp.model, p.outfit, p.hue);
      }
    }
  }
  updateLeader();
  if (!$('scoreboard').classList.contains('hidden')) renderScoreboard();
}

function onMessage(m) {
  const now = performance.now();
  switch (m.t) {
    case 'welcome':
      myId = me.id = m.id; killsToWin = m.killsToWin;
      clearLoot();
      setMap(m.map);
      setInfo(m.players);
      $('goal').textContent = tr('firstTo', { n: killsToWin });
      break;
    case 'joined': setInfo([m.player]); break;
    case 'left': removeRemote(m.id); playerInfo.delete(m.id); updateLeader(); break;
    case 'scores': setInfo(m.scores); break;
    case 'snap':
      for (const [id, x, y, z, yaw, pitch, anim, hp, alive, held] of m.p) {
        if (id === myId) continue;
        let rp = remotes.get(id) || createRemote(id);
        rp.buffer.push({ t: now, x, y, z, yaw, pitch, anim });
        if (rp.buffer.length > 30) rp.buffer.shift();
        rp.hp = hp;
        if (!rp.alive && alive) { rp.buffer = [{ t: now, x, y, z, yaw, pitch, anim }]; rp.lastPos.set(x, y, z); }
        rp.alive = !!alive;
        if (held != null && held !== rp.held) setRemoteHeld(rp, held);
      }
      break;
    case 'spawn':
      if (m.id === myId) {
        me.pos.set(...m.pos); me.vel.set(0, 0, 0); me.yaw = m.yaw; me.pitch = 0;
        stopDance();
        if (vrOn()) vr.turn = m.yaw;
        me.drop = !!m.drop;
        $('dropui').classList.toggle('hidden', !me.drop);
        me.hp = 100; me.sh = 0; me.alive = true; me.reloading = 0; cancelHeal();
        resetInvOnSpawn();
        updateHp(); updateAmmo();
        $('dead').classList.add('hidden');
        sfx.spawn();
      } else {
        const rp = remotes.get(m.id);
        if (rp) { rp.alive = true; rp.hp = 100; rp.buffer = []; }
      }
      break;
    case 'shot': {
      const rp = remotes.get(m.id);
      const o = new THREE.Vector3(...m.o);
      const col = rp ? new THREE.Color().setHSL(rp.hue / 360, 1, 0.6).multiplyScalar(5) : null;
      for (const ep of (Array.isArray(m.e?.[0]) ? m.e : [m.e]).slice(0, 5)) {
        if (!Array.isArray(ep)) continue;
        const e = new THREE.Vector3(...ep);
        spawnTracer(o, e, col);
        burst(e, o.clone().sub(e).normalize(), 6, [5, 2.6, 0.8], 5, 0.25, 12);
      }
      if (o.distanceTo(camWorld) < (m.w === 'sniper' ? 260 : 150) && now - lastShotSnd > 35) { lastShotSnd = now; sfx.shot(o, m.w); }
      const l = remoteFlashes[remoteFlashIdx++ % remoteFlashes.length];
      l.position.copy(o); l.intensity = 6;
      if (rp) rp.lastShot = now;
      break;
    }
    case 'dmg':
      if (m.target === myId) {
        me.hp = m.hp; if (Number.isFinite(m.sh)) me.sh = m.sh; cancelHeal(); updateHp();
        sfx.hurt();
        me.lastDamage = now;
        damageIndicator(m.from);
        camShake = Math.min(1, camShake + 0.35);
      } else {
        const rp = remotes.get(m.target); if (rp) rp.hp = m.hp;
      }
      break;
    case 'kill': {
      setInfo(m.scores);
      addKillFeed(m.killer, m.victim, m.head);
      if (m.victim === myId) {
        me.alive = false; me.hp = 0; me.sh = 0; updateHp(); onMyDeath();
        stopDance();
        sfx.death();
        const k = playerInfo.get(m.killer);
        $('killedby').innerHTML = `${tr('by')} <b style="color:hsl(${k?.hue ?? 0},100%,65%)">${esc(k?.name || '?')}</b>${m.head ? ' (headshot)' : ''}`;
        $('dead').classList.remove('hidden');
        deadT = 3;
        killerId = m.killer;
      }
      if (m.killer === myId) {
        sfx.kill();
        showHitmarker('kill');
        const v = playerInfo.get(m.victim);
        popup(`<div><span class="big">${m.head ? tr('headshot').toUpperCase() : tr('eliminated')}</span><br>${esc(v?.name || '')}</div>`);
        if (now - me.lastKillTime < 3500) me.multi++; else me.multi = 1;
        me.lastKillTime = now;
        const multiNames = { 2: 'DOUBLE KILL', 3: 'TRIPLE KILL', 4: 'QUAD KILL', 5: 'MEGA KILL' };
        const streakNames = { 3: 'KILLING SPREE', 5: 'RAMPAGE', 7: 'ONSTOPBAAR', 10: 'GODLIKE', 15: 'LEGENDARISCH' };
        const txt = multiNames[Math.min(me.multi, 5)] || streakNames[m.streak];
        if (txt) streakPopup(txt);
        reward('kill', { head: m.head, multi: me.multi, streak: m.streak });
      }
      const vrp = remotes.get(m.victim);
      if (vrp) { vrp.alive = false; vrp.deathT = 0; }
      break;
    }
    case 'chat': addChat(m.name, m.key ? tr(m.key, m.vars) : m.text, m.hue); break;
    case 'matchEnd':
      setInfo(m.scores);
      $('winner').textContent = m.winner === myId ? tr('youWin') : tr('wins', { n: m.name });
      $('nextmap').textContent = tr('nextMap', { m: m.nextName || '' });
      if (m.next) getMap(m.next);
      reward(m.winner === myId ? 'win' : 'round');
      $('matchend').classList.remove('hidden');
      me.alive = false;
      break;
    case 'matchStart':
      setInfo(m.scores);
      $('matchend').classList.add('hidden');
      setMap(m.map);
      addChat('', tr('newRound', { m: mapNames[m.map] || m.map }));
      streakPopup(mapNames[m.map] || '');
      break;
    case 'inv': onInv(m); break;
    case 'ammo':
      inv.ammo[m.a] = Math.min(999, (inv.ammo[m.a] || 0) + m.n);
      updateAmmo(); sfx.pickup?.();
      toast(`+${m.n} ${tr('a_' + m.a)}`);
      break;
    case 'loot': clearLoot(); m.l.forEach(addLoot); nearLoot = null; break;
    case 'lootAdd': m.l.forEach(addLoot); break;
    case 'lootDel': {
      const o = delLoot(m.id);
      if (o && m.c) {
        const p = new THREE.Vector3(o.it.x, o.it.y + 0.6, o.it.z);
        burst(p, new THREE.Vector3(0, 1, 0), 40, [6, 4, 1], 5, 0.8, 6);
        if (p.distanceTo(camWorld) < 40) sfx.chest?.(p);
      } else if (m.by === myId) sfx.pickup?.();
      if (nearLoot && nearLoot.it.id === m.id) { nearLoot = null; nearT = 0; $('pickup').classList.add('hidden'); }
      break;
    }
    case 'heal':
      if (m.id === myId) { me.hp = m.hp; me.sh = m.sh; updateHp(); }
      else { const rp = remotes.get(m.id); if (rp) rp.hp = m.hp; }
      break;
    case 'pong': {
      const rtt = Math.round(now - m.c);
      net({ t: 'rtt', v: rtt });
      break;
    }
  }
}

let deadT = 0, killerId = 0, camShake = 0, lastShotSnd = 0;

// ================================================================ HUD
const crosshairEl = $('crosshair');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function updateHp() {
  const hp = Math.max(0, me.hp);
  $('hpnum').textContent = hp;
  $('hpfill').style.width = hp + '%';
  $('hpghost').style.width = hp + '%';
  $('hpfill').classList.toggle('low', hp <= 35);
  const sh = Math.max(0, me.sh || 0);
  $('shnum').textContent = sh;
  $('shfill').style.width = sh + '%';
}
function updateAmmo() {
  const w = curW(), s = curSlot();
  $('ammo').style.visibility = w ? 'visible' : 'hidden';
  $('weaponname').innerHTML = s ? `<span style="color:${LOOT_RAR[s.r]}">${esc(itemName(s.k === 'h' ? { ...s } : s))}</span>` : '';
  if (!w) { $('reloadhint').classList.remove('show'); return; }
  $('mag').textContent = me.ammo;
  $('reserve').textContent = `/ ${inv.ammo[w.ammo]}`;
  const low = me.ammo <= Math.ceil(w.mag * 0.25);
  $('ammo').classList.toggle('low', low);
  $('reloadhint').classList.toggle('show', low && me.reloading <= 0 && inv.ammo[w.ammo] > 0);
}
let hitT = 0;
function showHitmarker(kind) {
  const h = $('hitmarker');
  h.className = kind;
  h.style.opacity = 1; hitT = kind === 'kill' ? 0.4 : 0.18;
}
function popup(html) {
  const el = $('popup'); el.innerHTML = html;
}
function streakPopup(txt) { $('streak').innerHTML = `<div>${txt}</div>`; }
function addKillFeed(k, v, head) {
  const ki = playerInfo.get(k), vi = playerInfo.get(v);
  const d = document.createElement('div');
  if (k === myId || v === myId) d.className = 'me';
  d.innerHTML = `<span style="color:hsl(${ki?.hue ?? 0},100%,65%)">${esc(ki?.name || '?')}</span><span class="hs">${head ? '⌖ HEADSHOT' : '▸'}</span><span style="color:hsl(${vi?.hue ?? 0},100%,65%)">${esc(vi?.name || '?')}</span>`;
  const f = $('killfeed'); f.prepend(d);
  while (f.children.length > 6) f.lastChild.remove();
  setTimeout(() => d.remove(), 7000);
}
function addChat(name, text, hue) {
  const d = document.createElement('div');
  if (!name) { d.className = 'sys'; d.textContent = text; }
  else d.innerHTML = `<b style="color:hsl(${hue ?? 0},100%,65%)">${esc(name)}:</b> ${esc(text)}`;
  const log = $('chatlog'); log.append(d);
  while (log.children.length > 8) log.firstChild.remove();
  setTimeout(() => d.classList.add('old'), 8000);
}
function damageIndicator(from) {
  if (!from) return;
  const dx = from[0] - me.pos.x, dz = from[2] - me.pos.z;
  const ang = Math.atan2(dx, dz) - me.yaw + Math.PI; // relatief
  const d = document.createElement('div');
  d.style.transform = `rotate(${-ang}rad)`;
  $('dmgdirs').append(d);
  setTimeout(() => d.remove(), 1200);
}
function updateLeader() {
  const list = [...playerInfo.values()].sort((a, b) => b.kills - a.kills);
  const top = list[0];
  const mine = playerInfo.get(myId);
  if (!top) return;
  $('leader').innerHTML = `👑 <span style="color:hsl(${top.hue},100%,65%)">${esc(top.name)}</span> ${top.kills}  ·  ${tr('you')}: ${mine?.kills ?? 0}  ·  ${tr('playersN', { n: list.length })}`;
}
function renderScoreboard() {
  const rows = [...playerInfo.values()].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map((p) =>
    `<tr class="${p.id === myId ? 'me' : ''}"><td><span class="dot" style="background:hsl(${p.hue},100%,55%)"></span>${esc(p.name)}</td><td>${p.kills}</td><td>${p.deaths}</td><td>${(p.kills / Math.max(1, p.deaths)).toFixed(2)}</td><td>${p.ping ?? 0}</td></tr>`).join('');
  $('scoreboard').querySelector('tbody').innerHTML = rows;
}

const mm = $('minimap').getContext('2d');
function drawMinimap(now) {
  const W2 = 180, R = mmR, zoom = 0.45 * 8 / mmR * (mapBig ? 0.5 : 1);
  mm.clearRect(0, 0, W2, W2);
  mm.save();
  mm.beginPath(); mm.arc(90, 90, 88, 0, Math.PI * 2); mm.clip();
  mm.translate(90, 90);
  mm.rotate(me.yaw);
  mm.scale(zoom, zoom);
  mm.drawImage(minimapBg, -(me.pos.x + mmS) * R, -(me.pos.z + mmS) * R);
  for (const rp of remotes.values()) {
    if (!rp.alive || !rp.lastShot || now - rp.lastShot > 2500) continue; // alleen zichtbaar als ze schieten
    mm.fillStyle = `hsl(${rp.hue},100%,60%)`;
    mm.beginPath(); mm.arc((rp.renderPos.x - me.pos.x) * R, (rp.renderPos.z - me.pos.z) * R, 9, 0, Math.PI * 2); mm.fill();
  }
  // kisten in de buurt
  mm.fillStyle = '#ffb52e';
  for (const o of lootObjs.values()) {
    if (o.it.k !== 'c') continue;
    const x = (o.it.x - me.pos.x) * R, y = (o.it.z - me.pos.z) * R;
    if (x * x + y * y < (95 / zoom) ** 2) mm.fillRect(x - 6, y - 6, 12, 12);
  }
  mm.restore();
  // zelf
  mm.fillStyle = '#fff';
  mm.beginPath(); mm.moveTo(90, 81); mm.lineTo(96, 97); mm.lineTo(90, 93); mm.lineTo(84, 97); mm.closePath(); mm.fill();
}

// ================================================================ input
addEventListener('keydown', (e) => {
  if (!started) return;
  if (chatOpen) {
    if (e.code === 'Enter') {
      const v = $('chatinput').value.trim();
      if (v) net({ t: 'chat', text: v });
      closeChat();
    } else if (e.code === 'Escape') closeChat();
    return;
  }
  if (e.code === 'Escape' && locked && !captured) { leaveGame(); return; }
  if (!locked) return;
  if (e.code === 'Tab') { e.preventDefault(); renderScoreboard(); $('scoreboard').classList.remove('hidden'); }
  if (e.code === 'KeyT' || e.code === 'Enter') { e.preventDefault(); openChat(); return; }
  if (e.code === 'KeyR') startReload();
  if (/^Digit[1-5]$/.test(e.code)) selectSlot(+e.code.slice(5) - 1);
  if (e.code === 'KeyE' && !e.repeat) tryPickup();
  if (e.code === 'KeyG' && !e.repeat && curSlot()) net({ t: 'drop' });
  if (e.code === 'KeyB' && !e.repeat && me.alive) openWheel();
  if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'ShiftLeft'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'KeyB' && wheel.open) closeWheel();
  if (e.code === 'Tab') $('scoreboard').classList.add('hidden');
});
function openChat() { chatOpen = true; $('chat').classList.add('open'); const i = $('chatinput'); i.value = ''; setTimeout(() => i.focus(), 0); for (const k in keys) keys[k] = false; }
function closeChat() { chatOpen = false; $('chat').classList.remove('open'); $('chatinput').blur(); }

addEventListener('mousemove', (e) => {
  if (!locked || !me.alive) return;
  if (wheel.open) { moveWheel(e.movementX, e.movementY); return; }
  const s = 0.0022 * settings.sens * (1 - me.ads * 0.45) * (scopeOn ? 0.3 : 1);
  me.yaw -= e.movementX * s;
  me.pitch -= e.movementY * s;
  me.pitch = Math.max(-1.55, Math.min(1.55, me.pitch));
  vmState.mouseX += e.movementX; vmState.mouseY += e.movementY;
});
addEventListener('mousedown', (e) => {
  if (!locked) return;
  if (me.dance) stopDance();
  if (e.button === 0) { mouseDown = true; clickQueued = true; }
  if (e.button === 2) rightDown = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; if (e.button === 2) rightDown = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => { if (locked && started && !wheel.open && Math.abs(e.deltaY) > 2) selectSlot(inv.sel + Math.sign(e.deltaY)); }, { passive: true });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = rightDown = false; });

// "locked" = je bent in het spel (menu weg). "captured" = muis is echt vastgezet door de browser.
let captured = false;
document.addEventListener('pointerlockchange', () => {
  const was = captured;
  captured = document.pointerLockElement === canvas;
  $('clickhint').classList.toggle('hidden', captured || !locked);
  if (was && !captured && locked) leaveGame(); // Esc gedrukt
});
document.addEventListener('pointerlockerror', () => { if (locked) lockFailed(); });

function enterGame() {
  locked = true;
  $('menu').classList.add('hidden');
  syncMenuRender();
  lockPointer();
}
function leaveGame() {
  locked = false;
  if (wheel.open) closeWheel(true);
  mouseDown = rightDown = false;
  for (const k in keys) keys[k] = false;
  $('clickhint').classList.add('hidden');
  $('menu').classList.remove('hidden');
  syncMenuRender();
  $('play').textContent = tr('continue');
  if (captured) document.exitPointerLock();
}

function lockFailed(err) {
  const hint = $('clickhint');
  // ingebedde vensters (zoals een preview-paneel) mogen de muis nooit vastzetten
  if (err && /root document|WrongDocument/i.test(`${err.name} ${err.message}`)) {
    hint.innerHTML = tr('lockNo', { o: location.origin });
  } else {
    hint.innerHTML = `${tr('clickLock')}<br><small>${tr('lockHelp', { o: location.origin })}</small>`;
  }
  hint.classList.remove('hidden');
}
function lockPointer() {
  if (vrOn() || document.pointerLockElement === canvas) return;
  try {
    // gewone aanvraag werkt in alle browsers; geen extra opties die kunnen falen
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(lockFailed);
  } catch (err) { lockFailed(err); }
  // als de browser na een halve seconde nog niet heeft vastgezet: toon hint (spel werkt wel)
  setTimeout(() => { if (locked && !captured && $('clickhint').classList.contains('hidden')) lockFailed(); }, 600);
}
// klik in het scherm = opnieuw proberen de muis vast te zetten
canvas.addEventListener('mousedown', () => { if (locked && !captured) lockPointer(); });

// ================================================================ menu
function setStatus(t) { $('status').textContent = t; }
let refreshInfo = () => {}, lobbyCfg = null;
// zonder eigen server (bijv. GitHub Pages) draait er een mini-server in de browser: alleen jij + bots
let local = null;
async function getInfo() {
  if (local) return local.info();
  try {
    const r = await fetch('info', { cache: 'no-store' });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) return await r.json();
  } catch {}
  local = await createLocalServer();
  return local.info();
}
async function postApi(url, body) {
  if (local) return url === '/api/config' ? local.config(body) : { error: 'offline' };
  try {
    const r = await fetch(url.slice(1), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return await r.json();
  } catch { return { error: '?' }; }
}

// ================================================================ party / publieke lobby
let myReady = false;
const party = createParty({
  onParty: (st) => renderParty(st),
  onGame: (m) => onMessage(m),
  onStart: () => { if (!started) startMatch(); },
  onClosed: (why) => {
    $('partymsg').textContent = tr(why === 'full' ? 'partyFull' : 'hostLeft');
    myReady = false;
    if (started) { setStatus(tr('hostLeft')); setTimeout(() => location.reload(), 2500); }
  },
});
const myLook = () => ({ name: $('name').value.trim() || settings.name || 'Speler', outfit: profile.outfit, skin: profile.skin, hue: settings.hue });
function updatePlayBtn() {
  if (started) return;
  const st = party.state;
  $('play').textContent = st.role === 'guest' && !st.inMatch ? (myReady ? tr('waitHost') : tr('ready')) : st.role === 'host' ? tr('start') : tr('ready');
  $('play').classList.toggle('waiting', st.role === 'guest' && myReady && !st.inMatch);
}
function renderParty(st) {
  $('partybox').classList.toggle('hidden', !local);
  $('partycode').textContent = st.role ? (st.isPublic ? '🌍' : st.code) : '';
  $('partycopy').classList.toggle('hidden', !(st.role === 'host' && !st.isPublic));
  $('partyactions').classList.toggle('hidden', !!st.role || started);
  $('publicplay').classList.toggle('hidden', !!st.role || started);
  $('partyleave').classList.toggle('hidden', !st.role || started);
  $('partymembers').innerHTML = (st.members || []).map((m) => `<div><i style="background:hsl(${m.hue},100%,55%)"></i>${esc(m.name)}
    <small class="${m.host || m.ready ? 'ok' : ''}">${m.host ? tr('hostTag') : m.ready ? tr('readyTag') : tr('waitTag')}</small></div>`).join('');
  const guest = st.role === 'guest';
  $('mapcard').disabled = guest;
  for (const b of document.querySelectorAll('#botcount button, #botdiff button')) b.disabled = guest;
  if (guest) {
    if (!started && st.map && st.map !== currentMap) setMap(st.map);
    $('lobbymap').textContent = mapNames[st.map] || st.map || '…';
    $('lobbyplayers').textContent = tr('hostChooses');
  }
  if (!st.role) refreshInfo();
  updatePartyChars(st.role ? st.members.filter((m) => m.pid !== (party.role === 'host' ? 'host' : party.peerId) && m.name !== myLook().name) : []);
  updatePlayBtn();
}
function initPartyUI() {
  const busy = (t) => { $('partymsg').textContent = t; };
  $('partycreate').onclick = async () => {
    busy(tr('connectingP'));
    try { await party.create(local, myLook()); party.setMap(currentMap); busy(''); }
    catch { busy(tr('netError')); }
  };
  const join = async () => {
    const code = $('partyjoincode').value.trim().toUpperCase();
    if (code.length < 4) return;
    busy(tr('connectingP')); myReady = false;
    try { await party.join(code, myLook()); busy(''); }
    catch (e) { busy(e && e.type === 'peer-unavailable' ? tr('partyNotFound') : tr('netError')); }
  };
  $('partyjoin').onclick = join;
  $('partyjoincode').onkeydown = (e) => { if (e.code === 'Enter') join(); };
  $('partyleave').onclick = () => { party.leave(); myReady = false; busy(''); };
  $('partycopy').onclick = async () => {
    const link = `${location.origin}${location.pathname}?party=${party.state.code}`;
    try { await navigator.clipboard.writeText(link); busy(tr('copied')); } catch { busy(link); }
  };
  $('publicplay').onclick = async () => {
    initAudio(); setVolume(settings.vol);
    try {
      const role = await party.joinPublic(local, myLook(), (k) => busy(tr('searching', { k })));
      busy(role === 'host' ? tr('publicHost') : '');
      if (role === 'host') startMatch();
    } catch { busy(tr('netError')); }
  };
  $('name').addEventListener('change', () => { if (party.role) party.setLook(myLook()); });
  $('hue').addEventListener('change', () => { if (party.role) party.setLook(myLook()); });
  renderParty(party.state);
  // uitnodigingslink: ?party=CODE
  const code = new URLSearchParams(location.search).get('party');
  if (code && local) { $('partyjoincode').value = code; join(); }
}

// vrienden naast je in de lobby
const partyChars = new Map(); // naam -> { root, model, parts, gun, label }
const SLOTS = [[1.5, -0.5], [-1.5, -0.5], [2.9, -1.1], [-2.9, -1.1], [4.2, -1.8], [-4.2, -1.8]];
function updatePartyChars(members) {
  const keep = new Set();
  members.slice(0, SLOTS.length).forEach((m, i) => {
    const key = m.pid || m.name;
    keep.add(key);
    let c = partyChars.get(key);
    if (!c) {
      const model = playerTemplate.clone(true);
      const parts = {};
      for (const n of ['Torso', 'Head', 'LegL', 'LegR', 'ArmL', 'ArmR']) parts[n] = model.getObjectByName(n);
      const gun = weaponTemplate.clone(true);
      gun.position.set(0.1, 0.48, -0.42); parts.Torso?.add(gun);
      const root = new THREE.Group(); root.add(model);
      const ring = podium.children[1].clone(); ring.scale.setScalar(0.7); root.add(ring);
      lobbyScene.add(root);
      const label = document.createElement('div'); $('partylabels').append(label);
      c = { root, model, parts, gun, label };
      partyChars.set(key, c);
    }
    applyOutfit(c.model, m.outfit, m.hue); applySkin(c.gun, m.skin, m.hue);
    c.slot = SLOTS[i];
    c.label.innerHTML = `${esc(m.name)}${m.host ? `<small>${tr('hostTag')}</small>` : m.ready ? `<small>✓ ${tr('readyTag')}</small>` : ''}`;
  });
  for (const [k, c] of partyChars) if (!keep.has(k)) { lobbyScene.remove(c.root); untrackSkin(c.gun); untrackSkin(c.model); c.label.remove(); partyChars.delete(k); }
}
const _lp = new THREE.Vector3();
function updatePartyLobby(t) {
  for (const c of partyChars.values()) {
    c.root.position.set(c.slot[0], 0, c.slot[1]);
    c.root.rotation.y = Math.PI - c.slot[0] * 0.08 + Math.sin(t * 0.5 + c.slot[0]) * 0.06;
    const p = c.parts, b = Math.sin(t * 1.6 + c.slot[0]);
    if (p.Torso) { p.Torso.position.y = 0.95 + b * 0.008; p.Torso.rotation.x = -0.05; }
    if (p.ArmL) p.ArmL.rotation.set(1.25, 0, -0.32);
    if (p.ArmR) p.ArmR.rotation.set(1.33, 0, 0.62);
    if (p.Head) p.Head.rotation.y = Math.sin(t * 0.4 + c.slot[0]) * 0.2;
    _lp.set(c.slot[0], 2.15, c.slot[1]).project(lobbyCam);
    c.label.style.left = `${(_lp.x * 0.5 + 0.5) * innerWidth}px`;
    c.label.style.top = `${(-_lp.y * 0.5 + 0.5) * innerHeight}px`;
    c.label.style.display = menuOpen() ? '' : 'none';
  }
}

// ================================================================ accounts
const acc = { token: localStorage.getItem('na_token'), user: localStorage.getItem('na_user') };
let accSaveT = null;
function accUI() {
  $('accountbtn').textContent = acc.token ? `👤 ${acc.user}` : tr('login');
  $('accountbtn').classList.toggle('on', !!acc.token);
  $('accform').classList.toggle('hidden', !!acc.token);
  $('accinfo').classList.toggle('hidden', !acc.token);
  $('accwho').textContent = acc.token ? tr('loggedIn', { u: acc.user }) : '';
}
function accLoggedIn(r, keepLocal) {
  acc.token = r.token; acc.user = r.user;
  localStorage.setItem('na_token', r.token); localStorage.setItem('na_user', r.user);
  if (r.profile && !keepLocal) replaceProfile(r.profile);
  else postApi('/api/save', { token: acc.token, profile });
  if (!started) { $('name').value = r.user; settings.name = r.user; saveSettings(); }
  accUI();
}
// ---- accounts met e-mail via Firebase (werkt ook op GitHub Pages)
let cloudUser = null, cloudSaveT = null;
function cloudUI() {
  const nm = cloudUser ? (cloudUser.displayName || cloudUser.email.split('@')[0]) : '';
  $('accountbtn').textContent = cloudUser ? `👤 ${nm}` : tr('login');
  $('accountbtn').classList.toggle('on', !!cloudUser);
  $('accform').classList.toggle('hidden', !!cloudUser);
  $('accinfo').classList.toggle('hidden', !cloudUser);
  $('accwho').textContent = cloudUser ? tr('loggedIn', { u: cloudUser.email }) : '';
}
function initCloudAccount() {
  $('accemailrow').classList.remove('hidden');
  $('accforgot').classList.remove('hidden');
  $('accuserlabel').textContent = tr('nameNew');
  $('accountwin').querySelector('.hint').textContent = tr('accNoteCloud');
  $('accuser').value = settings.name || '';
  const msg = (t) => { $('accmsg').textContent = t; };
  $('accountbtn').onclick = () => { msg(''); $('accountwin').classList.remove('hidden'); };
  $('accclose').onclick = () => $('accountwin').classList.add('hidden');
  const email = () => $('accemail').value.trim(), pass = () => $('accpass').value;
  const run = async (fn) => {
    msg('…');
    try { await fn(); msg(''); $('accpass').value = ''; $('accountwin').classList.add('hidden'); }
    catch (e) { console.warn(e); msg(tr(cloud.errKey(e))); }
  };
  $('acclogin').onclick = () => run(() => cloud.login(email(), pass()));
  $('accreg').onclick = () => run(() => cloud.register(email(), pass(), ($('accuser').value.trim() || settings.name || 'Speler').slice(0, 16), profile));
  $('accpass').onkeydown = (e) => { if (e.code === 'Enter') $('acclogin').click(); };
  $('accforgot').onclick = async () => {
    try { await cloud.resetPassword(email()); msg(tr('resetSent')); } catch (e) { msg(tr(cloud.errKey(e))); }
  };
  $('acclogout').onclick = () => cloud.logout();
  // ingelogd blijven: Firebase onthoudt je, ook na herladen
  cloud.onUser(async (u) => {
    cloudUser = u;
    if (u) {
      try {
        const d = await cloud.loadProfile(u);
        if (d && d.profile) replaceProfile(d.profile);
        else await cloud.saveProfile(u, u.displayName || settings.name, profile);
        const nm = (d && d.name) || u.displayName;
        if (nm && !started) { $('name').value = nm; settings.name = nm; saveSettings(); }
      } catch (e) { console.warn(e); }
    }
    cloudUI();
  });
  setSaveHook(() => {
    if (!cloudUser) return;
    clearTimeout(cloudSaveT);
    cloudSaveT = setTimeout(() => cloud.saveProfile(cloudUser, settings.name, profile).catch((e) => console.warn(e)), 1200);
  });
  cloudUI();
}
function initAccount() {
  if (cloud.cloudEnabled()) { initCloudAccount(); return; }
  if (local) { $('accountbtn').style.display = 'none'; return; }
  accUI();
  $('accountbtn').onclick = () => { $('accmsg').textContent = ''; $('accountwin').classList.remove('hidden'); };
  $('accclose').onclick = () => $('accountwin').classList.add('hidden');
  const go = async (url) => {
    const user = $('accuser').value.trim(), pass = $('accpass').value;
    $('accmsg').textContent = '…';
    const r = await postApi(url, { user, pass, profile: url.endsWith('register') ? profile : undefined });
    if (r.error) { $('accmsg').textContent = r.error; return; }
    $('accpass').value = '';
    accLoggedIn(r, url.endsWith('register'));
    $('accmsg').textContent = '';
    $('accountwin').classList.add('hidden');
  };
  $('acclogin').onclick = () => go('/api/login');
  $('accreg').onclick = () => go('/api/register');
  $('accpass').onkeydown = (e) => { if (e.code === 'Enter') go('/api/login'); };
  $('acclogout').onclick = () => {
    acc.token = acc.user = null; localStorage.removeItem('na_token'); localStorage.removeItem('na_user'); accUI();
  };
  // elke wijziging aan je profiel naar de server sturen
  setSaveHook(() => {
    if (!acc.token) return;
    clearTimeout(accSaveT);
    accSaveT = setTimeout(async () => {
      const r = await postApi('/api/save', { token: acc.token, profile });
      if (r.error === 'Niet ingelogd') { acc.token = null; localStorage.removeItem('na_token'); accUI(); }
    }, 800);
  });
  // bij het opstarten: profiel van de server halen
  if (acc.token) postApi('/api/me', { token: acc.token }).then((r) => {
    if (r.error) { acc.token = null; localStorage.removeItem('na_token'); accUI(); return; }
    if (r.profile) replaceProfile(r.profile);
  });
}
function initMenu() {
  $('name').value = settings.name;
  $('hue').value = settings.hue;
  $('quality').value = settings.quality;
  $('sens').value = settings.sens;
  $('vol').value = settings.vol;
  const sw = () => { const c = `hsl(${$('hue').value},100%,55%)`; $('huesw').style.background = c; $('huesw').style.color = c; };
  sw();
  $('hue').oninput = () => {
    sw();
    settings.hue = +$('hue').value; saveSettings();
    showLook(profile.outfit, profile.skin);
    if (vmGun) applySkin(vmGun, profile.skin, settings.hue);
  };
  $('hue').onchange = () => { if (started) net({ t: 'skin', hue: settings.hue }); };
  $('quality').onchange = () => { settings.quality = +$('quality').value; saveSettings(); setupQuality(); };
  $('sens').oninput = () => { settings.sens = +$('sens').value; saveSettings(); };
  $('vol').oninput = () => { settings.vol = +$('vol').value; setVolume(settings.vol); saveSettings(); };
  $('name').onchange = () => { settings.name = $('name').value.trim(); saveSettings(); };
  $('settingsbtn').onclick = () => $('settings').classList.remove('hidden');
  // taal
  $('langsel').innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}" ${k === lang ? 'selected' : ''}>${v}</option>`).join('');
  $('langsel').onchange = () => setLang($('langsel').value);
  // map kiezen
  $('mapcard').onclick = () => {
    $('maplist').innerHTML = MAP_IDS.map((id) => `<button class="mapopt m-${id} ${id === currentMap ? 'on' : ''}" data-id="${id}">
      ${id === 'valley' ? `<em>${tr('big')}</em>` : ''}<b>${mapNames[id] || id}</b><span>${tr('map_' + id)}</span></button>`).join('');
    for (const b of $('maplist').querySelectorAll('.mapopt')) b.onclick = async () => {
      $('mappicker').classList.add('hidden');
      const i = await postApi('/api/config', { map: b.dataset.id, by: settings.name || $('name').value });
      if (i && !started) setMap(i.map);
      if (i && party.role === 'host') party.setMap(i.map);
      refreshInfo();
    };
    $('mappicker').classList.remove('hidden');
  };
  $('mapclose').onclick = () => $('mappicker').classList.add('hidden');
  // bots
  for (const b of document.querySelectorAll('#botcount button')) b.onclick = () => postApi('/api/config', { bots: +b.dataset.v }).then(refreshInfo);
  for (const b of document.querySelectorAll('#botdiff button')) b.onclick = () => postApi('/api/config', { diff: +b.dataset.v }).then(refreshInfo);
  initAccount();
  $('settingsclose').onclick = () => $('settings').classList.add('hidden');

  refreshInfo = () => getInfo().then((i) => {
    if (i.maps) mapNames = i.maps;
    if (party.role === 'guest') return;
    if (!started && i.map && i.map !== currentMap) setMap(i.map);
    $('lobbyplayers').textContent = i.players ? tr('inArena', { n: i.players }) : tr('nobody');
    if (i.offline) $('invite').innerHTML = tr('offlineNote');
    else if (i.lan.length) $('invite').innerHTML = `${tr('invite')}<br><b>${i.lan.join('</b> · <b>')}</b>`;
    lobbyCfg = i;
    for (const b of document.querySelectorAll('#botcount button')) b.classList.toggle('on', +b.dataset.v === i.bots);
    for (const b of document.querySelectorAll('#botdiff button')) b.classList.toggle('on', +b.dataset.v === i.diff);
  }).catch(() => {});
  refreshInfo();
  setInterval(() => { if (!started && menuOpen()) refreshInfo(); }, 4000);

  $('play').onclick = async () => {
    initAudio(); setVolume(settings.vol);
    if (!started && party.role === 'guest' && !party.state.inMatch) {
      myReady = !myReady; party.setReady(myReady); updatePlayBtn(); return;
    }
    if (!started && party.role === 'host') party.start();
    await startMatch();
  };
  initPartyUI();
  $('name').addEventListener('keydown', (e) => { if (e.code === 'Enter') $('play').click(); });
}
async function startMatch() {
  {
    if (!started) {
      settings.name = $('name').value.trim() || `Speler${Math.floor(Math.random() * 900 + 100)}`;
      $('name').value = settings.name;
      saveSettings();
      setStatus(tr('connecting'));
      $('play').classList.add('busy');
      try { await connect(); } catch (err) { setStatus(err.message); $('play').classList.remove('busy'); return; }
      $('play').classList.remove('busy');
      buildViewModel();
      started = true;
      $('name').disabled = true;
      setStatus('');
      setInterval(() => net({ t: 'ping', c: performance.now() }), 2000);
      renderParty(party.state);
    }
    enterGame();
  }
}

// ================================================================ wapens, loot en inventory
// vormen van de wapens: [onderdeel, materiaal, x, y, z, breedte, hoogte, lengte, kanteling, gespiegeld]
// (voorkant = -z, oorsprong = bij de trekker, zelfde maat als het geweer uit Blender)
const GUN_SHAPES = {
  pistol: { sight: 0.072, muzzle: [0, 0.035, -0.2], parts: [
    ['', 'M', 0, 0.035, -0.07, 0.036, 0.045, 0.25], ['', 'P', 0, 0.0, -0.05, 0.034, 0.03, 0.2],
    ['', 'P', 0, -0.07, 0.03, 0.032, 0.12, 0.05, 0.25], ['Magazine', 'P', 0, -0.125, 0.045, 0.028, 0.025, 0.045, 0.25],
    ['', 'A', 0.0185, 0.035, -0.09, 0.003, 0.01, 0.15, 0, 1], ['', 'M', 0, 0.064, -0.18, 0.006, 0.014, 0.01],
    ['', 'M', 0, 0.064, 0.04, 0.02, 0.014, 0.01], ['', 'M', 0, -0.03, -0.01, 0.008, 0.03, 0.05]] },
  smg: { sight: 0.08, muzzle: [0, 0.025, -0.37], parts: [
    ['', 'M', 0, 0.02, -0.08, 0.05, 0.07, 0.32], ['', 'M', 0, 0.062, -0.08, 0.03, 0.014, 0.26],
    ['', 'M', 0, 0.025, -0.29, 0.024, 0.024, 0.13], ['Magazine', 'P', 0, -0.1, -0.11, 0.028, 0.17, 0.045, 0.08],
    ['', 'P', 0, -0.07, 0.04, 0.032, 0.1, 0.045, 0.25], ['', 'M', 0, 0.02, 0.17, 0.018, 0.03, 0.18],
    ['', 'P', 0, 0.0, 0.26, 0.03, 0.08, 0.02], ['', 'A', 0.026, 0.02, -0.1, 0.003, 0.02, 0.2, 0, 1],
    ['', 'P', 0, -0.04, -0.2, 0.028, 0.06, 0.03]] },
  shotgun: { sight: 0.075, muzzle: [0, 0.045, -0.68], parts: [
    ['', 'M', 0, 0.02, -0.04, 0.056, 0.08, 0.3], ['', 'M', 0, 0.045, -0.42, 0.034, 0.034, 0.5],
    ['', 'M', 0, 0.005, -0.38, 0.028, 0.028, 0.42], ['Pump', 'T', 0, 0.0, -0.36, 0.05, 0.05, 0.18],
    ['', 'T', 0, -0.02, 0.24, 0.05, 0.1, 0.28, -0.12], ['', 'T', 0, -0.06, 0.06, 0.034, 0.09, 0.05, 0.3],
    ['', 'A', 0.0295, 0.02, -0.04, 0.003, 0.02, 0.2, 0, 1], ['Magazine', 'P', 0, -0.025, -0.12, 0.03, 0.02, 0.06],
    ['', 'A', 0, 0.066, -0.66, 0.008, 0.008, 0.008]] },
  sniper: { sight: 0.11, muzzle: [0, 0.03, -0.88], parts: [
    ['', 'M', 0, 0.02, -0.05, 0.054, 0.075, 0.38], ['', 'M', 0, 0.03, -0.52, 0.026, 0.026, 0.62],
    ['', 'M', 0, 0.03, -0.84, 0.04, 0.035, 0.06], ['', 'P', 0, 0.11, -0.08, 0.044, 0.044, 0.32],
    ['', 'M', 0, 0.075, 0.0, 0.03, 0.03, 0.02], ['', 'M', 0, 0.075, -0.16, 0.03, 0.03, 0.02],
    ['', 'L', 0, 0.11, 0.081, 0.036, 0.036, 0.004], ['', 'L', 0, 0.11, -0.241, 0.04, 0.04, 0.004],
    ['', 'T', 0, -0.01, 0.3, 0.05, 0.11, 0.34], ['', 'T', 0, 0.05, 0.26, 0.04, 0.03, 0.2],
    ['', 'T', 0, -0.07, 0.06, 0.034, 0.1, 0.05, 0.3], ['Magazine', 'P', 0, -0.05, -0.04, 0.034, 0.06, 0.08],
    ['', 'M', 0.04, 0.04, 0.02, 0.03, 0.012, 0.012], ['', 'A', 0.028, 0.02, -0.1, 0.003, 0.02, 0.24, 0, 1]] },
};
const GUN_SIGHT = { sar: 0.125, ar: 0.115, pistol: 0.072, smg: 0.08, shotgun: 0.075, sniper: 0.11 };
// zijaanzicht van het Blender-geweer voor het icoontje: [vooruit, omhoog, lengte, hoogte]
const AR_ICON = [[0.04, 0, 0.36, 0.085], [0.31, 0, 0.22, 0.072], [0.5, 0.005, 0.36, 0.022], [0.67, 0.005, 0.07, 0.038], [0.1, -0.1, 0.07, 0.14],
  [-0.07, -0.085, 0.048, 0.11], [-0.2, 0, 0.12, 0.04], [-0.3, -0.012, 0.12, 0.1], [0.02, 0.085, 0.07, 0.02], [0.06, 0.1, 0.04, 0.022]];
const MATN = { M: 'GunMetal', P: 'GunPolymer', T: 'GunTan', A: 'GunAccent', L: 'GunLens' };
const gunMats = {};
function gunMat(k) {
  const n = MATN[k];
  if (!gunMats[n]) {
    weaponTemplate.traverse((o) => { if (o.isMesh && !gunMats[n] && o.material.name === n) gunMats[n] = o.material; });
    if (!gunMats[n]) gunMats[n] = new THREE.MeshStandardMaterial({ name: n, color: 0x333333 });
  }
  return gunMats[n];
}
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
// scope bovenop het Blender-geweer (in plaats van het rode-stip vizier)
const SCOPE_PARTS = [
  ['', 'P', 0, 0.128, -0.05, 0.046, 0.046, 0.3], ['', 'M', 0, 0.128, 0.11, 0.054, 0.054, 0.04], ['', 'M', 0, 0.128, -0.215, 0.058, 0.058, 0.05],
  ['', 'M', 0, 0.092, 0.03, 0.03, 0.03, 0.025], ['', 'M', 0, 0.092, -0.13, 0.03, 0.03, 0.025],
  ['', 'L', 0, 0.128, 0.131, 0.04, 0.04, 0.004], ['', 'L', 0, 0.128, -0.241, 0.046, 0.046, 0.004], ['', 'A', 0.024, 0.128, -0.05, 0.003, 0.012, 0.12, 0, 1]];
function buildGun(type) {
  if (type === 'sar') {
    const g = weaponTemplate.clone(true);
    for (const n of ['Sight', 'SightLens']) { const o = g.getObjectByName(n); o?.parent?.remove(o); }
    addParts(g, SCOPE_PARTS);
    return g;
  }
  if (type === 'ar' || !GUN_SHAPES[type]) return weaponTemplate.clone(true);
  const sh = GUN_SHAPES[type], g = new THREE.Group();
  addParts(g, sh.parts);
  const mz = new THREE.Object3D(); mz.name = 'MuzzlePoint'; mz.position.set(...sh.muzzle); g.add(mz);
  return g;
}
function addParts(g, parts) {
  const groups = {};
  for (const [name, mk, cx, cy, cz, sx, sy, sz, rx = 0, mir] of parts) {
    for (const s of mir ? [1, -1] : [1]) {
      const m = new THREE.Mesh(boxGeo, gunMat(mk));
      m.scale.set(sx, sy, sz); m.position.set(cx * s, cy, cz); m.rotation.x = rx;
      if (name) {
        let p = groups[name];
        if (!p) { p = groups[name] = new THREE.Group(); p.name = name; g.add(p); }
        p.add(m);
      } else g.add(m);
    }
  }
}
const itemMat = (c, e = 0, ei = 0) => new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: ei, roughness: 0.5, metalness: 0.1 });
const HG = {
  roll: new THREE.CylinderGeometry(0.045, 0.045, 0.07, 14).rotateZ(Math.PI / 2),
  sph: new THREE.SphereGeometry(0.055, 14, 10),
  neck: new THREE.CylinderGeometry(0.016, 0.02, 0.045, 10),
  jug: new THREE.CylinderGeometry(0.06, 0.065, 0.15, 14),
};
const HM = {
  white: itemMat(0xf2f2ee), red: itemMat(0xe02a2a, 0xe02a2a, 0.4), tan: itemMat(0xd8c7a4), dark: itemMat(0x20262e),
  blue: itemMat(0x3aa0ff, 0x2a7dff, 1.2), glass: new THREE.MeshStandardMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.45, roughness: 0.05 }),
  cork: itemMat(0x8a6a44), wood: itemMat(0x6b4a22), gold: itemMat(0xffb52e, 0xffa000, 0.9),
};
function mesh(geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; }
function buildHeal(t) {
  const g = new THREE.Group();
  if (t === 'bandage') { g.add(mesh(HG.roll, HM.white)); g.add(mesh(boxGeo, HM.tan, 0, -0.035, 0.03, 0.07, 0.004, 0.06)); }
  else if (t === 'medkit') {
    g.add(mesh(boxGeo, HM.white, 0, 0, 0, 0.2, 0.14, 0.07));
    g.add(mesh(boxGeo, HM.red, 0, 0, 0.037, 0.1, 0.03, 0.006)); g.add(mesh(boxGeo, HM.red, 0, 0, 0.037, 0.03, 0.1, 0.006));
    g.add(mesh(boxGeo, HM.dark, 0, 0.08, 0, 0.08, 0.02, 0.03));
  } else if (t === 'shield') {
    g.add(mesh(HG.sph, HM.blue)); g.add(mesh(HG.neck, HM.glass, 0, 0.065, 0)); g.add(mesh(HG.neck, HM.cork, 0, 0.095, 0, 0.9, 0.5, 0.9));
  } else {
    g.add(mesh(HG.jug, HM.blue)); g.add(mesh(HG.neck, HM.glass, 0, 0.1, 0, 1.4, 1, 1.4)); g.add(mesh(HG.neck, HM.dark, 0, 0.13, 0, 1.6, 0.6, 1.6));
  }
  return g;
}
function buildAmmo(t) {
  const g = new THREE.Group(), c = AMMO[t].color;
  g.add(mesh(boxGeo, HM.dark, 0, 0, 0, 0.2, 0.1, 0.12));
  g.add(mesh(boxGeo, itemMat(c, c, 1), 0, 0, 0, 0.204, 0.03, 0.124));
  g.add(mesh(boxGeo, HM.dark, 0, 0.055, 0, 0.06, 0.015, 0.02));
  return g;
}
function buildChest() {
  const g = new THREE.Group();
  g.add(mesh(boxGeo, HM.wood, 0, 0.24, 0, 0.9, 0.48, 0.56));
  g.add(mesh(boxGeo, HM.wood, 0, 0.56, 0, 0.92, 0.16, 0.58));
  for (const x of [-0.42, 0.42]) g.add(mesh(boxGeo, HM.gold, x, 0.32, 0, 0.06, 0.66, 0.6));
  g.add(mesh(boxGeo, HM.gold, 0, 0.48, 0, 0.94, 0.04, 0.6));
  g.add(mesh(boxGeo, HM.gold, 0, 0.42, 0.29, 0.1, 0.14, 0.03));
  return g;
}
// icoontje (zijaanzicht) voor de hotbar, gemaakt uit dezelfde vormen
const iconCache = {};
function gunIcon(t) {
  if (iconCache[t]) return iconCache[t];
  const boxes = t === 'ar' ? AR_ICON.map((b) => [...b, 0]) : t === 'sar' ? [...AR_ICON.slice(0, 8).map((b) => [...b, 0]), [0.05, 0.128, 0.3, 0.046, 0], [-0.03, 0.092, 0.025, 0.03, 0], [0.13, 0.092, 0.025, 0.03, 0]] : GUN_SHAPES[t].parts.filter((p) => p[1] !== 'L').map((p) => [-p[4], p[3], p[7], p[6], p[8] || 0]);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [f, u, l, h] of boxes) { x0 = Math.min(x0, f - l / 2); x1 = Math.max(x1, f + l / 2); y0 = Math.min(y0, -u - h / 2); y1 = Math.max(y1, -u + h / 2); }
  const pad = 0.02;
  const rects = boxes.map(([f, u, l, h, r]) => `<rect x="${(f - l / 2).toFixed(3)}" y="${(-u - h / 2).toFixed(3)}" width="${l}" height="${h}"${r ? ` transform="rotate(${(r * 57.3).toFixed(1)} ${f} ${-u})"` : ''}/>`).join('');
  return (iconCache[t] = `<svg viewBox="${x0 - pad} ${y0 - pad} ${x1 - x0 + pad * 2} ${y1 - y0 + pad * 2}" preserveAspectRatio="xMidYMid meet"><g fill="currentColor">${rects}</g></svg>`);
}
const itemName = (it) => it.k === 'w' ? `${tr('lr' + it.r)} ${tr('w_' + it.t)}` : it.k === 'h' ? `${tr('h_' + it.t)} ×${it.n}` : it.k === 'a' ? `${tr('a_' + it.t)} ×${it.n}` : tr('chest');

// ---------------------------------------------------------------- loot in de wereld
const lootObjs = new Map(); // id -> { g, holder, it, ph }
const lootRoot = new THREE.Group(); scene.add(lootRoot);
const beamGeo = new THREE.CylinderGeometry(0.04, 0.13, 3.2, 8, 1, true).translate(0, 1.6, 0);
const beamMats = LOOT_RAR.map((c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.4), transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
const glowMats = LOOT_RAR.map((c, i) => new THREE.SpriteMaterial({ map: dotTex, color: new THREE.Color(c).multiplyScalar(i ? 1.6 : 0.8), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
const rarAccent = LOOT_RAR.map((c) => new THREE.MeshStandardMaterial({ name: 'GunAccent', color: c, emissive: c, emissiveIntensity: 0.9, roughness: 0.4 }));
const modelCache = {};
function itemModel(k, t) {
  const key = k + t;
  if (!modelCache[key]) {
    const m = k === 'w' ? buildGun(t) : k === 'h' ? buildHeal(t) : k === 'a' ? buildAmmo(t) : buildChest();
    m.traverse((o) => { if (o.isMesh) { o.castShadow = k === 'c'; o.receiveShadow = false; } });
    modelCache[key] = m;
  }
  return modelCache[key].clone(true);
}
function addLoot([id, k, t, r, n, x, y, z]) {
  if (lootObjs.has(id)) return;
  const g = new THREE.Group(); g.position.set(x, y, z);
  const m = itemModel(k, t), holder = new THREE.Group();
  holder.add(m); g.add(holder);
  if (k === 'w') { m.rotation.y = Math.PI / 2; m.traverse((o) => { if (o.isMesh && o.material.name === 'GunAccent') o.material = rarAccent[r]; }); }
  else if (k !== 'c') m.scale.setScalar(k === 'a' ? 1.4 : 1.8);
  if (k === 'c') {
    g.rotation.y = id * 1.7;
    const glow = new THREE.Sprite(glowMats[4]); glow.scale.set(2.4, 2.4, 1); glow.position.y = 0.45; g.add(glow);
  } else {
    const glow = new THREE.Sprite(glowMats[r]); glow.scale.set(1.1, 1.1, 1); glow.position.y = 0.1; g.add(glow);
    if (k === 'w' && r >= 1) g.add(new THREE.Mesh(beamGeo, beamMats[r]));
  }
  lootRoot.add(g);
  lootObjs.set(id, { g, holder, it: { id, k, t, r, n, x, y, z }, ph: Math.random() * 6 });
}
function delLoot(id) { const o = lootObjs.get(id); if (!o) return null; lootRoot.remove(o.g); lootObjs.delete(id); return o; }
function clearLoot() { for (const id of [...lootObjs.keys()]) delLoot(id); }

let lootCullT = 0, nearLoot = null, nearT = 0;
function updateLoot(dt, t) {
  lootCullT -= dt;
  const cull = lootCullT <= 0;
  if (cull) lootCullT = 0.3;
  const R2 = (mapBig ? 80 : 60) ** 2;
  for (const o of lootObjs.values()) {
    if (cull) { const dx = o.it.x - camWorld.x, dz = o.it.z - camWorld.z; o.g.visible = dx * dx + dz * dz < (o.it.k === 'c' ? R2 * 2.5 : R2); }
    if (!o.g.visible || o.it.k === 'c') continue;
    o.holder.rotation.y = t * 1.2 + o.ph;
    o.holder.position.y = (o.it.k === 'w' ? 0.55 : 0.42) + Math.sin(t * 2 + o.ph) * 0.06;
  }
  // wat kun je oppakken?
  nearT -= dt;
  if (nearT > 0) return;
  nearT = 0.08;
  const best = started && me.alive && !me.drop ? findPickup() : null;
  if (best !== nearLoot) {
    nearLoot = best;
    const el = $('pickup');
    if (!best) el.classList.add('hidden');
    else {
      el.style.setProperty('--r', best.it.k === 'c' ? LOOT_RAR[4] : LOOT_RAR[best.it.r]);
      el.innerHTML = `<kbd>${vrOn() ? '✊' : 'E'}</kbd>${best.it.k === 'c' ? tr('openChest') : tr('pickUp')} · <b>${esc(itemName(best.it))}</b>`;
      el.classList.remove('hidden');
    }
  }
}
function findPickup() {
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  let best = null, bs = 1e9;
  for (const o of lootObjs.values()) {
    const dx = o.it.x - me.pos.x, dz = o.it.z - me.pos.z, d = Math.hypot(dx, dz);
    if (d > (o.it.k === 'c' ? 2.8 : 2.4) || Math.abs(o.it.y - me.pos.y) > 2) continue;
    const s = d - ((dx * fx + dz * fz) / Math.max(d, 0.01)) * 0.8;
    if (s < bs) { bs = s; best = o; }
  }
  return best;
}
function tryPickup() { if (nearLoot && me.alive) net({ t: 'pick', id: nearLoot.it.id }); }

// ---------------------------------------------------------------- jouw inventory
const inv = { slots: [null, null, null, null, null], sel: 0, ammo: { ...START_AMMO }, mags: [0, 0, 0, 0, 0], keys: ['', '', '', '', ''] };
let equipped = null, clickQueued = false, shotSeq = 0;
const curSlot = () => inv.slots[inv.sel];
const curW = () => { const s = curSlot(); return s && s.k === 'w' ? WEAPONS[s.t] : null; };
const curRar = () => curSlot()?.r || 0;
function onInv(m) {
  inv.slots = m.inv;
  for (let i = 0; i < INV_SLOTS; i++) {
    const s = m.inv[i], key = s && s.k === 'w' ? s.t + ':' + s.r : '';
    if (key !== inv.keys[i]) { inv.keys[i] = key; inv.mags[i] = key ? WEAPONS[s.t].mag : 0; }
  }
  if (inv.sel === m.sel) inv.mags[inv.sel] = curW() ? Math.min(me.ammo, curW().mag) : 0;
  inv.sel = m.sel;
  if (Number.isFinite(m.sh)) me.sh = m.sh;
  if (Number.isFinite(m.hp) && me.alive) me.hp = m.hp;
  updateHp();
  equip();
}
// zet in je hand wat in het gekozen vakje zit
function equip() {
  const s = curSlot(), key = s ? `${inv.sel}:${s.k}:${s.t}:${s.r}` : `${inv.sel}:-`;
  if (key !== equipped) {
    const first = equipped == null;
    equipped = key;
    me.reloading = 0; cancelHeal();
    me.ammo = inv.mags[inv.sel] || 0;
    setViewItem(s);
    if (!first) { me.switchT = 0.3; sfx.swap?.(); }
    if (vrOn()) vrSetGun();
  }
  updateAmmo(); renderHotbar();
}
function selectSlot(i) {
  i = ((i % INV_SLOTS) + INV_SLOTS) % INV_SLOTS;
  if (i === inv.sel || !me.alive) return;
  if (curW()) inv.mags[inv.sel] = me.ammo;
  inv.sel = i;
  net({ t: 'slot', i });
  equip();
}
function resetInvOnSpawn() {
  inv.ammo = { ...START_AMMO };
  for (let i = 0; i < INV_SLOTS; i++) { const s = inv.slots[i]; inv.mags[i] = s && s.k === 'w' ? WEAPONS[s.t].mag : 0; }
  me.ammo = inv.mags[inv.sel] || 0;
  updateAmmo(); renderHotbar();
}
function onMyDeath() {
  cancelHeal();
  inv.slots = [null, null, null, null, null]; inv.keys = ['', '', '', '', ''];
  renderHotbar();
}
function renderHotbar() {
  const el = $('hotbar'); if (!el) return;
  el.innerHTML = inv.slots.map((s, i) => {
    let inner = '';
    if (s?.k === 'w') inner = `${gunIcon(s.t)}<em>${i === inv.sel ? me.ammo : inv.mags[i]}</em>`;
    else if (s?.k === 'h') inner = `<span class="hi">${HEALS[s.t].icon}</span><em>×${s.n}</em>`;
    return `<div class="slot ${i === inv.sel ? 'sel' : ''} ${s ? '' : 'empty'}" style="--r:${s ? LOOT_RAR[s.r] : '#3a4452'}"><b>${i + 1}</b>${inner}</div>`;
  }).join('');
}
function toast(txt) {
  const e = $('toast'); e.textContent = txt; e.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 1400);
}
// heals gebruiken
function startHeal() {
  const s = curSlot(); if (!s || s.k !== 'h' || me.healing) return;
  const h = HEALS[s.t];
  if ((h.hp && me.hp >= h.cap) || (h.sh && me.sh >= h.cap)) { toast(tr('hpFull')); return; }
  me.healing = s.t; me.healT = me.healMax = h.time;
  net({ t: 'useStart' });
  $('healtxt').textContent = `${tr('healing')} ${tr('h_' + s.t)}`;
  $('healui').classList.remove('hidden');
  sfx.heal?.();
}
function finishHeal() { net({ t: 'useEnd' }); me.healing = null; $('healui').classList.add('hidden'); sfx.healDone?.(); }
function cancelHeal() { if (!me.healing) return; me.healing = null; $('healui').classList.add('hidden'); }
function setRemoteHeld(rp, h) {
  rp.held = h;
  if (rp.gun) { rp.gun.parent?.remove(rp.gun); untrackSkin(rp.gun); rp.gun = null; }
  const info = playerInfo.get(rp.id) || {};
  let g = null;
  if (h >= 0 && h < 10 && WEAPON_IDS[h]) { g = buildGun(WEAPON_IDS[h]); applySkin(g, info.skin, info.hue); g.position.set(0.1, 0.48, -0.42); }
  else if (h >= 10 && HEAL_IDS[h - 10]) { g = buildHeal(HEAL_IDS[h - 10]); g.position.set(0.15, 0.45, -0.38); }
  if (g && rp.parts.Torso) rp.parts.Torso.add(g);
  rp.gun = g;
}

// ================================================================ VR (WebXR)
const camWorld = new THREE.Vector3();
const vr = { gun: null, muzzle: null, hud: null, hudCtx: null, hudTex: null, hudT: 0, turn: 0, snapReady: true, moveX: 0, moveY: 0, haptic: null, prevB: false, grips: [] };
const vrOn = () => renderer.xr.isPresenting;
// VR moet 2 beelden per frame tekenen op 72-90 fps: schaduwen kleiner, minder lampen, minder ver kijken
function vrPerformance(on) {
  if (on) {
    vr.saved = { sm: sun.shadow.mapSize.x, far: camera.far, shadows: renderer.shadowMap.enabled };
    const sm = IS_HEADSET ? 512 : 1024;
    sun.shadow.mapSize.set(sm, sm);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    renderer.shadowMap.enabled = !(IS_HEADSET && mapBig);
    lampLights.forEach((l, i) => { l.visible = l.userData.used && i < (IS_HEADSET ? 1 : 3); });
    camera.far = mapBig ? 260 : 160; camera.updateProjectionMatrix();
    try { renderer.xr.setFoveation(1); } catch {}
    setLowPower(true);
  } else if (vr.saved) {
    setLowPower(IS_HEADSET);
    vr.crouchToggle = false; keys.KeyC = false;
    renderer.shadowMap.enabled = vr.saved.shadows;
    camera.far = vr.saved.far; camera.updateProjectionMatrix();
    setupQuality();
  }
}
const deadzone = (v) => (Math.abs(v) < 0.15 ? 0 : v);
function initVR() {
  if (!navigator.xr) return;
  navigator.xr.isSessionSupported('immersive-vr').then((ok) => { if (ok) $('vrbtn').classList.remove('hidden'); }).catch(() => {});
  $('vrbtn').onclick = enterVR;
  renderer.xr.setReferenceSpaceType('local-floor');
  renderer.xr.setFramebufferScaleFactor(IS_HEADSET ? 0.7 : settings.quality >= 2 ? 1 : 0.85);
  for (let i = 0; i < 2; i++) {
    const grip = renderer.xr.getControllerGrip(i);
    dolly.add(grip);
    vr.grips.push(grip);
    grip.addEventListener('connected', (e) => {
      grip.userData.hand = e.data.handedness;
      grip.userData.src = e.data;
      if (e.data.handedness === 'right') attachGun(grip); else attachWrist(grip);
    });
    grip.addEventListener('disconnected', () => { grip.clear(); if (vr.gun?.parent === grip) vr.gun = null; });
  }
}
async function enterVR() {
  initAudio(); setVolume(settings.vol);
  let session;
  try {
    // moet direct in de klik gebeuren, anders weigert de browser
    session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
  } catch (e) { setStatus(String(e.message || e)); return; }
  await renderer.xr.setSession(session);
  session.addEventListener('end', () => {
    vrPerformance(false);
    dolly.position.set(0, 0, 0); dolly.rotation.set(0, 0, 0); vr.turn = 0;
    mouseDown = false; keys.Space = keys.ShiftLeft = false;
    if (viewModel) viewModel.visible = true;
    leaveGame();
  });
  vr.turn = me.yaw;
  vrPerformance(true);
  if (!started) await startMatch(); else enterGame();
}
function attachGun(grip) {
  vr.rgrip = grip;
  vr.haptic = (strength, ms) => { try { grip.userData.src?.gamepad?.hapticActuators?.[0]?.pulse(strength, ms); } catch {} };
  vrSetGun();
}
// wat je in je rechterhand hebt (wapen of heal uit het gekozen vakje)
function vrSetGun() {
  const grip = vr.rgrip; if (!grip) return;
  if (vr.gun) { grip.remove(vr.gun); untrackSkin(vr.gun); }
  const s = curSlot();
  const g = !s ? new THREE.Group() : s.k === 'w' ? buildGun(s.t) : buildHeal(s.t);
  if (s?.k === 'w') applySkin(g, profile.skin, settings.hue);
  g.position.set(0, 0.07, -0.1);
  g.rotation.x = -0.25;
  grip.add(g);
  vr.gun = g;
  vr.muzzle = g.getObjectByName('MuzzlePoint') || g;
  vr.twoHand = false;
}
function attachWrist(grip) {
  // klein schermpje op je pols met HP, munitie en kills
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  vr.hudCtx = c.getContext('2d');
  vr.hudTex = new THREE.CanvasTexture(c); vr.hudTex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.07), new THREE.MeshBasicMaterial({ map: vr.hudTex, transparent: true, toneMapped: false }));
  m.position.set(0, 0.03, 0.05); m.rotation.x = -Math.PI / 2.4;
  grip.add(m);
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.1), new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.6 }));
  grip.add(hand);
  vr.leftHand = hand;
  vr.hud = m;
}
function updateWristHud(t) {
  if (!vr.hudCtx || t - vr.hudT < 0.2) return;
  vr.hudT = t;
  const g = vr.hudCtx, mine = playerInfo.get(myId);
  g.clearRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(8,10,14,0.8)'; g.fillRect(0, 0, 256, 128);
  g.font = 'bold 44px Segoe UI, sans-serif';
  g.fillStyle = me.hp <= 35 ? '#ff5a4a' : '#ffffff'; g.fillText(`${Math.max(0, me.hp)}`, 14, 52);
  g.fillStyle = '#ffd34d'; g.textAlign = 'right'; g.fillText(me.reloading > 0 ? '…' : `${me.ammo}`, 242, 52); g.textAlign = 'left';
  g.font = 'bold 22px Segoe UI, sans-serif'; g.fillStyle = '#9fb0c2';
  g.fillText(`HP`, 14, 82); g.textAlign = 'right'; g.fillText(tr('kill').toUpperCase() + `: ${mine?.kills ?? 0}`, 242, 82); g.textAlign = 'left';
  g.fillStyle = me.alive ? '#2ee6ff' : '#ff5a4a';
  g.fillText(me.alive ? (mapNames[currentMap] || '') : tr('eliminated'), 14, 115);
  vr.hudTex.needsUpdate = true;
}
// geweer met twee handen: richt van je rechterhand naar je linkerhand
function vrTwoHands() {
  const R = vr.grips.find((g) => g.userData.hand === 'right'), L = vr.grips.find((g) => g.userData.hand === 'left');
  if (!vr.gun || !R || !L) return;
  if (vr.leftGrip) {
    if (!vr.twoHand) {
      // alleen pakken als je linkerhand bij de voorkant van het geweer is
      L.getWorldPosition(_lhp);
      vr.gun.localToWorld(_fg.set(0, -0.03, -0.31));
      if (_lhp.distanceTo(_fg) < 0.25) {
        vr.twoHand = true;
        try { L.userData.src?.gamepad?.hapticActuators?.[0]?.pulse(0.3, 40); } catch {}
      }
    }
  } else vr.twoHand = false;
  if (vr.twoHand) {
    R.getWorldPosition(_rp); L.getWorldPosition(_lhp);
    R.getWorldQuaternion(_rq);
    _up.set(0, 1, 0).applyQuaternion(_rq);
    _m4.lookAt(_rp, _lhp, _up);
    _q2.setFromRotationMatrix(_m4);
    vr.gun.quaternion.copy(_rq.invert().multiply(_q2)); // wereld-richting omrekenen naar de hand
    if (vr.leftHand) vr.leftHand.visible = false;
  } else {
    vr.gun.rotation.set(-0.25, 0, 0);
    if (vr.leftHand) vr.leftHand.visible = true;
  }
}
// knoppen en sticks van de controllers uitlezen
function pollVR(dt) {
  const session = renderer.xr.getSession(); if (!session) return;
  vr.moveX = vr.moveY = 0;
  for (const src of session.inputSources) {
    const gp = src.gamepad; if (!gp) continue;
    const ax = gp.axes.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp.axes[0] || 0, gp.axes[1] || 0];
    const b = (i) => !!gp.buttons[i]?.pressed;
    if (src.handedness === 'left') {
      vr.moveX = deadzone(ax[0]); vr.moveY = deadzone(ax[1]);
      keys.ShiftLeft = b(3); // stick indrukken = sprinten
      vr.leftGrip = b(1);    // knijpknop = geweer met twee handen vasthouden
      if (b(4) && !vr.prevX) selectSlot(inv.sel + 1); // X = volgend vakje
      if (b(5) && !vr.prevY) selectSlot(inv.sel - 1); // Y = vorig vakje
      vr.prevX = b(4); vr.prevY = b(5);
    } else if (src.handedness === 'right') {
      if (b(0) && !mouseDown) clickQueued = true;
      mouseDown = b(0);           // trekker = schieten / heal gebruiken
      if (b(1) && !vr.prevGrip) tryPickup(); // knijpen = oppakken
      vr.prevGrip = b(1);
      keys.Space = b(4);          // A = springen
      if (b(5) && !vr.prevB) startReload(); // B = herladen
      vr.prevB = b(5);
      // stick links/rechts = draaien in stapjes (prettiger dan vloeiend draaien)
      if (Math.abs(ax[0]) > 0.7) { if (vr.snapReady) { vr.turn -= Math.sign(ax[0]) * Math.PI / 6; vr.snapReady = false; } }
      else if (Math.abs(ax[0]) < 0.3) vr.snapReady = true;
      // stick omlaag = bukken aan/uit
      if (ax[1] > 0.75 && Math.abs(ax[0]) < 0.5) { if (vr.crouchReady) { vr.crouchToggle = !vr.crouchToggle; vr.crouchReady = false; } }
      else if (ax[1] < 0.4) vr.crouchReady = true;
    }
  }
  // echt door je knieen gaan telt ook als bukken (hoofd lager dan ~1.1 m)
  keys.KeyC = vr.crouchToggle || (camera.position.y > 0.2 && camera.position.y < 1.1);
  keys.KeyW = vr.moveY < -0.3; keys.KeyS = vr.moveY > 0.3; keys.KeyD = vr.moveX > 0.3; keys.KeyA = vr.moveX < -0.3;
}
const _vd = new THREE.Vector3();
const _rp = new THREE.Vector3(), _lhp = new THREE.Vector3(), _fg = new THREE.Vector3(), _up = new THREE.Vector3();
const _rq = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m4 = new THREE.Matrix4();
function vrCamera() {
  dolly.position.copy(me.pos);
  if (vr.crouchToggle) dolly.position.y -= 0.55; // met de stick gebukt: je zicht gaat ook omlaag
  dolly.rotation.set(0, vr.turn, 0);
  // kijkrichting van de headset (binnen de dolly) + de draaiing van de dolly = richting in de wereld
  _vd.set(0, 0, -1).applyQuaternion(camera.quaternion);
  me.yaw = Math.atan2(-_vd.x, -_vd.z) + vr.turn;
  me.pitch = Math.asin(Math.max(-1, Math.min(1, _vd.y)));
  vrTwoHands();
  if (viewModel) viewModel.visible = false;
  if (vr.gun) vr.gun.visible = me.alive;
}

// ================================================================ game loop
const timer = new THREE.Timer();
timer.connect(document);
let sendT = 0, fpsT = 0, frames = 0, menuCamT = 0;
function loop(time) {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.05);
  const now = performance.now();
  const t = now / 1000;

  if (started && me.alive && mapReady) {
    // physics in kleine stapjes voor stabiliteit
    const steps = Math.ceil(dt / (1 / 120));
    for (let i = 0; i < steps; i++) physics(dt / steps);
  }
  if (vrOn()) pollVR(dt);
  if (started) updateWeapon(dt);

  // camera
  if (vrOn()) { vrCamera(); } else   if (started && me.alive && me.dance) {
    // derde persoon: draai met de muis rond je eigen personage
    const d = 3.8;
    camera.position.set(me.pos.x + Math.sin(me.yaw) * d, me.pos.y + 1.6 - me.pitch * 2.2, me.pos.z + Math.cos(me.yaw) * d);
    camera.lookAt(me.pos.x, me.pos.y + 1.05, me.pos.z);
    if (myChar) {
      myChar.root.position.copy(me.pos); myChar.root.rotation.y = me.danceYaw;
      danceAnim(myChar.parts, myChar.model, me.dance, t);
    }
    beatT -= dt;
    if (beatT <= 0) { beatT += 0.25; sfx.beat?.(beatStep++); }
  } else if (started && me.alive) {
    me.eyeSmooth += (me.eyeH - me.eyeSmooth) * Math.min(1, dt * 14);
    camera.position.set(me.pos.x, me.pos.y + me.eyeSmooth, me.pos.z);
    camera.rotation.set(me.pitch, me.yaw, 0);
    const hs = Math.hypot(me.vel.x, me.vel.z);
    if (me.onGround && hs > 0.5) camera.position.y += Math.sin(vmState.bob * 2) * 0.025 * (1 - me.ads) * Math.min(hs / 6, 1.4);
    // licht kantelen bij zijwaarts lopen
    const side = (me.vel.x * Math.cos(me.yaw) - me.vel.z * Math.sin(me.yaw));
    camera.rotation.z += (-side * 0.004 - camera.rotation.z) * 0.2;
  } else if (started && !me.alive) {
    // death-cam: zak naar de grond en kijk naar de killer
    camera.position.y += (me.pos.y + 0.35 - camera.position.y) * Math.min(1, dt * 3);
    camera.rotation.z += (0.35 - camera.rotation.z) * Math.min(1, dt * 3);
    const k = remotes.get(killerId);
    if (k) {
      const dx = k.renderPos.x - camera.position.x, dz = k.renderPos.z - camera.position.z;
      const targetYaw = Math.atan2(-dx, -dz);
      me.yaw = angleLerp(me.yaw, targetYaw, Math.min(1, dt * 2));
      camera.rotation.y = me.yaw;
    }
    if (deadT > 0) { deadT -= dt; $('respawnt').textContent = Math.max(0, Math.ceil(deadT)); }
  } else {
    // menu: langzaam rondcirkelen boven de arena
    menuCamT += dt * 0.06;
    const rr = mapBig ? 70 : 30;
    camera.position.set(Math.sin(menuCamT) * rr, mapBig ? 30 : currentMap === 'city' ? 26 : 14, Math.cos(menuCamT) * rr);
    camera.lookAt(0, 2, 0);
  }
  if (camShake > 0 && !vrOn()) {
    camera.rotation.x += (Math.random() - 0.5) * camShake * 0.03;
    camera.rotation.y += (Math.random() - 0.5) * camShake * 0.03;
    camShake = Math.max(0, camShake - dt * 3);
  }
  const targetFov = me.ads > 0.01 ? THREE.MathUtils.lerp(BASE_FOV, curW()?.fov || ADS_FOV, me.ads) : (vmState.sprint > 0.1 ? THREE.MathUtils.lerp(BASE_FOV, SPRINT_FOV, vmState.sprint) : BASE_FOV);
  if (!vrOn() && Math.abs(camera.fov - targetFov) > 0.01) { camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 16); camera.updateProjectionMatrix(); }

  updateViewModel(dt, t);
  if (menuOpen()) updateLobby(dt, t);
  updateRemotes(dt, now);
  updateParticles(dt);
  updateTracers(dt);
  updateLoot(dt, t);
  camera.getWorldPosition(camWorld);
  updateListener(camera);

  // HUD timers
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('hitmarker').style.opacity = 0; }
  const hurt = me.alive ? Math.max(0, 1 - (now - me.lastDamage) / 900) * 0.8 + (me.hp < 35 ? 0.35 + Math.sin(t * 4) * 0.1 : 0) : 0.9;
  $('vignette').style.opacity = started ? hurt : 0;
  const gap = 6 + (me.spread * 600) + Math.min(Math.hypot(me.vel.x, me.vel.z), 8) * 1.4 + (me.onGround ? 0 : 12) + vmState.kick * 6;
  crosshairEl.style.setProperty('--g', gap.toFixed(1) + 'px');
  if (started) drawMinimap(now);

  // netwerk: 20x per seconde je positie sturen
  sendT -= dt;
  if (started && connected && sendT <= 0 && me.alive) {
    sendT = 0.05;
    const anim = (Math.hypot(me.vel.x, me.vel.z) > 0.5 ? 1 : 0) | (me.sprinting ? 2 : 0) | (me.crouch ? 4 : 0) | (!me.onGround ? 8 : 0)
      | (me.dance ? 16 | (EMOTE_IDS.indexOf(me.dance) << 5) : 0);
    net({ t: 's', p: [+me.pos.x.toFixed(3), +me.pos.y.toFixed(3), +me.pos.z.toFixed(3)], y: +me.yaw.toFixed(3), x: +me.pitch.toFixed(3), a: anim });
  }

  sky.position.copy(camWorld);
  if (mapBig) {
    const sx = Math.round(camWorld.x / 4) * 4, sz = Math.round(camWorld.z / 4) * 4;
    sun.target.position.set(sx, 0, sz);
    sun.position.copy(sunDir).multiplyScalar(120).add(sun.target.position);
  } else if (sun.target.position.lengthSq() > 0) { sun.target.position.set(0, 0, 0); sun.position.copy(sunDir).multiplyScalar(80); }
  skyMat.uniforms.time.value = t;
  tickSkins(t);
  if (vrOn()) { updateWristHud(t); renderer.render(scene, camera); } // geen post-effecten in VR (te zwaar + werkt niet met 2 ogen)
  else composer.render(dt);

  frames++; fpsT += dt;
  if (fpsT > 0.5) { $('fps').textContent = `${Math.round(frames / fpsT)} FPS`; frames = 0; fpsT = 0; }
}

// ================================================================ start
(async () => {
  try {
    $('loadtext').textContent = 'Arena laden…';
    setupQuality();
    await loadAssets();
    setupQuality(); // nogmaals zodat lampen ook goed staan
    applyI18n();
    buildLobbyChar();
    initMenu();
    initLoot({
      // iets aangetrokken in de locker
      onEquip: () => {
        showLook(profile.outfit, profile.skin);
        if (party.role) party.setLook(myLook());
        if (vmGun) applySkin(vmGun, profile.skin, settings.hue);
        if (started) net({ t: 'skin', skin: profile.skin, outfit: profile.outfit });
      },
      // "passen" in de winkel (null = terug naar wat je aan hebt)
      onPreview: (outfit, wrap) => showLook(outfit ?? profile.outfit, wrap ?? profile.skin),
      onDance: (id) => { lobby.dance = id; lobby.danceT0 = 0; lobby.danceUntil = performance.now() / 1000 + 6; },
    });
    syncMenuRender();
    preloadMaps();
    window.__dbg = { inv, lootObjs, selectSlot, step: loop, scene, renderer, sun, sky, camera, me, get bloom() { return bloomPass; }, remotes, setMap };
    $('loading').classList.add('hidden');
    renderer.setAnimationLoop(loop);
    initVR();
  } catch (err) {
    console.error(err);
    $('loadtext').textContent = 'Fout bij laden: ' + err.message;
  }
})();
