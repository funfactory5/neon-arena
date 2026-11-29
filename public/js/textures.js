// Procedurele PBR-texturen (kleur, normal, roughness) gemaakt op een canvas
import * as THREE from 'three';

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// fractale value-noise op een grid dat naadloos tegelt
function makeNoise(size, seed, octaves = 5) {
  const out = new Float32Array(size * size);
  const r = rng(seed);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const cells = 4 << o;
    const grid = new Float32Array(cells * cells).map(() => r());
    const step = size / cells;
    for (let y = 0; y < size; y++) {
      const gy = y / step, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < size; x++) {
        const gx = x / step, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
        const a = grid[(y0 % cells) * cells + (x0 % cells)];
        const b = grid[(y0 % cells) * cells + ((x0 + 1) % cells)];
        const c = grid[((y0 + 1) % cells) * cells + (x0 % cells)];
        const d = grid[((y0 + 1) % cells) * cells + ((x0 + 1) % cells)];
        out[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function toTexture(canvas, srgb) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

function normalFromHeight(h, size, strength) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * size + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255;
    img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
    img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, false);
}

function build(size, seed, fn, normalStrength = 2) {
  // fn(x, y, n, n2) -> [height 0..1, tint 0..2, roughness 0..1]
  const n = makeNoise(size, seed, 6), n2 = makeNoise(size, seed + 99, 3);
  const h = new Float32Array(size * size);
  const col = document.createElement('canvas'), rough = document.createElement('canvas');
  col.width = col.height = rough.width = rough.height = size;
  const cc = col.getContext('2d'), rc = rough.getContext('2d');
  const ci = cc.createImageData(size, size), ri = rc.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = y * size + x;
    const [hh, tint, r] = fn(x, y, n[k], n2[k]);
    h[k] = hh;
    const i = k * 4;
    const v = Math.max(0, Math.min(255, tint * 200));
    ci.data[i] = ci.data[i + 1] = ci.data[i + 2] = v; ci.data[i + 3] = 255;
    const rv = Math.max(0, Math.min(255, r * 255));
    ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = rv; ri.data[i + 3] = 255;
  }
  cc.putImageData(ci, 0, 0); rc.putImageData(ri, 0, 0);
  return { map: toTexture(col, true), normalMap: normalFromHeight(h, size, normalStrength * size / 256), roughnessMap: toTexture(rough, false) };
}

const cache = {};
export function getTextureSet(kind, quality = 2) {
  const size = quality >= 2 ? 512 : 256;
  const key = kind + size;
  if (cache[key]) return cache[key];
  let set;
  switch (kind) {
    case 'concrete':
      set = build(size, 11, (x, y, n, n2) => {
        const pit = n > 0.72 ? (n - 0.72) * 3 : 0;
        const seam = (x % (size / 2) < 2 || y % (size / 2) < 2) ? 0.35 : 0;
        return [n * 0.6 - pit - seam, 0.85 + (n - 0.5) * 0.35 + (n2 - 0.5) * 0.3 - seam, 0.75 + n * 0.25];
      }, 3);
      break;
    case 'ground':
      set = build(size, 23, (x, y, n, n2) => {
        const t = size / 4;
        const gx = x % t, gy = y % t;
        const gap = (gx < 3 || gy < 3) ? 1 : 0;
        const tileVar = makeTileVar(Math.floor(x / t), Math.floor(y / t));
        return [gap ? 0 : 0.6 + n * 0.3, gap ? 0.45 : 0.8 + tileVar * 0.25 + (n - 0.5) * 0.4 + (n2 - 0.5) * 0.2, gap ? 1 : 0.6 + n * 0.35];
      }, 2.5);
      break;
    case 'crate':
      set = build(size, 37, (x, y, n, n2) => {
        const plank = size / 6;
        const py = y % plank;
        const edge = py < 3 ? 1 : 0;
        const grain = Math.sin((x * 0.06 + n * 8 + Math.floor(y / plank) * 3)) * 0.5 + 0.5;
        const border = (x < size * 0.07 || x > size * 0.93 || y < size * 0.07 || y > size * 0.93) ? 0.15 : 0;
        return [edge ? 0 : 0.5 + grain * 0.15 + border, edge ? 0.35 : 0.75 + grain * 0.35 + (n2 - 0.5) * 0.3 + border, 0.65 + grain * 0.2];
      }, 2.5);
      break;
    case 'metal':
      set = build(size, 41, (x, y, n, n2) => {
        const p = size / 2;
        const px = x % p, py = y % p;
        const seam = (px < 2 || py < 2) ? 1 : 0;
        const rivet = [[12, 12], [p - 12, 12], [12, p - 12], [p - 12, p - 12]].some(([rx, ry]) => (px - rx) ** 2 + (py - ry) ** 2 < 25);
        const scratch = n2 > 0.62 && Math.abs(Math.sin(x * 0.3 + y * 0.1)) > 0.97 ? 0.3 : 0;
        return [seam ? 0 : rivet ? 1 : 0.5 + n * 0.05, 0.9 + (n - 0.5) * 0.3 + scratch - seam * 0.4, 0.3 + n * 0.35 - scratch];
      }, 3);
      break;
    case 'container':
      set = build(size, 53, (x, y, n, n2) => {
        const wave = Math.sin(x / size * Math.PI * 2 * 12) * 0.5 + 0.5;
        const rust = n2 > 0.6 ? (n2 - 0.6) * 2.5 : 0;
        return [wave * 0.8 + n * 0.1, 0.95 + (n - 0.5) * 0.25 - rust * 0.5, 0.4 + n * 0.3 + rust * 0.4];
      }, 3);
      break;
  }
  cache[key] = set;
  return set;
}

function makeTileVar(i, j) {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s) - 0.5;
}

// Wereld-ruimte box-projectie UV's, zodat texturen op elke box mooi tegelen
export function addBoxUVs(mesh, scale = 0.25) {
  const g = mesh.geometry;
  mesh.updateWorldMatrix(true, false);
  const pos = g.attributes.position, nor = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  const v = new THREE.Vector3(), nm = new THREE.Vector3();
  const nMat = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    nm.fromBufferAttribute(nor, i).applyMatrix3(nMat);
    const ax = Math.abs(nm.x), ay = Math.abs(nm.y), az = Math.abs(nm.z);
    let u, w;
    if (ay >= ax && ay >= az) { u = v.x; w = v.z; }
    else if (ax >= az) { u = v.z; w = v.y; }
    else { u = v.x; w = v.y; }
    uv[i * 2] = u * scale; uv[i * 2 + 1] = w * scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
