// Alle geluiden worden live gesynthetiseerd met WebAudio (geen bestanden nodig)
import * as THREE from 'three';
let ctx, master, noiseBuf, verb;
let lowPower = false, active = 0;
// zuinige modus (VR-bril): eenvoudiger 3D-geluid, geen galm en minder geluiden tegelijk
export function setLowPower(on) { lowPower = on; }
const tooBusy = () => active > (lowPower ? 24 : 64);

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.gain.value = 0.6;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);

  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // simpele galm voor buitenarena
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 1.6;
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const ch = ir.getChannelData(c);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  verb.buffer = ir;
  const vg = ctx.createGain(); vg.gain.value = 0.22;
  verb.connect(vg).connect(master);
}

export function setVolume(v) { if (master) master.gain.value = v; }

export function updateListener(cam) {
  if (!ctx) return;
  const l = ctx.listener, p = cam.position;
  const f = cam.getWorldDirection(_v);
  if (l.positionX) {
    l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
    l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z;
    l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
  } else {
    l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0);
  }
}
const _v = new THREE.Vector3();

function out(pos) {
  if (!pos) return master;
  const p = ctx.createPanner();
  p.panningModel = lowPower ? 'equalpower' : 'HRTF';
  p.distanceModel = 'inverse';
  p.refDistance = 4; p.maxDistance = 200; p.rolloffFactor = 1.1;
  if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; }
  else p.setPosition(pos.x, pos.y, pos.z);
  p.connect(master);
  if (!lowPower) p.connect(verb);
  return p;
}

function noise(dest, t, dur, type, freq, q, gain, decay) {
  if (tooBusy() || (lowPower && dest === verb)) return;
  const src = ctx.createBufferSource();
  active++; src.onended = () => active--;
  src.buffer = noiseBuf;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
  src.connect(f).connect(g).connect(dest);
  src.start(t, Math.random() * 0.5, dur);
}

function tone(dest, t, type, f0, f1, dur, gain) {
  if (tooBusy()) return;
  const o = ctx.createOscillator();
  active++; o.onended = () => active--;
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(dest);
  o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  shot(pos) { // pos = null voor je eigen wapen
    if (!ctx) return;
    const t = ctx.currentTime, d = out(pos);
    const own = !pos;
    noise(d, t, 0.25, 'lowpass', own ? 5200 : 3000, 0.7, own ? 0.9 : 1.4, 0.16);
    noise(d, t, 0.5, 'bandpass', 900, 1.2, own ? 0.5 : 0.8, 0.35);
    tone(d, t, 'sine', 150, 42, 0.18, own ? 0.9 : 1.0);
    tone(d, t, 'square', 1800, 300, 0.03, 0.08);
    if (own) noise(verb, t, 0.4, 'lowpass', 1800, 0.5, 0.35, 0.4);
  },
  hit(head) {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(master, t, 'triangle', head ? 1900 : 1300, head ? 2400 : 1100, head ? 0.14 : 0.07, 0.35);
    if (head) tone(master, t + 0.04, 'sine', 3200, 3000, 0.18, 0.2);
  },
  kill() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [660, 880, 1320].forEach((f, i) => tone(master, t + i * 0.06, 'triangle', f, f, 0.16, 0.25));
  },
  hurt() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(master, t, 'sawtooth', 220, 90, 0.18, 0.18);
    noise(master, t, 0.15, 'lowpass', 600, 1, 0.5, 0.15);
  },
  impact(pos) {
    if (!ctx) return;
    const t = ctx.currentTime;
    noise(out(pos), t, 0.08, 'highpass', 2500, 1, 0.35, 0.07);
  },
  reload() {
    if (!ctx) return;
    const t = ctx.currentTime;
    noise(master, t + 0.15, 0.05, 'bandpass', 2400, 4, 0.5, 0.05);
    tone(master, t + 0.16, 'square', 400, 200, 0.04, 0.1);
    noise(master, t + 0.95, 0.05, 'bandpass', 3000, 4, 0.6, 0.05);
    noise(master, t + 1.45, 0.08, 'bandpass', 1800, 3, 0.7, 0.08);
    tone(master, t + 1.46, 'square', 600, 250, 0.05, 0.12);
  },
  empty() {
    if (!ctx) return;
    noise(master, ctx.currentTime, 0.03, 'bandpass', 3500, 5, 0.4, 0.03);
  },
  step(pos, loud) {
    if (!ctx) return;
    const t = ctx.currentTime;
    noise(out(pos), t, 0.08, 'lowpass', 500 + Math.random() * 300, 1, loud ? 0.35 : 0.18, 0.08);
  },
  jump() {
    if (!ctx) return;
    noise(master, ctx.currentTime, 0.1, 'lowpass', 700, 1, 0.25, 0.1);
  },
  death() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(master, t, 'sawtooth', 300, 40, 0.9, 0.25);
    noise(master, t, 0.6, 'lowpass', 400, 1, 0.5, 0.6);
  },
  tick() {
    if (!ctx) return;
    tone(master, ctx.currentTime, 'square', 2200, 1600, 0.025, 0.06);
  },
  reveal(rarity) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [[523, 659], [523, 659, 784], [523, 659, 784, 1047], [523, 659, 784, 1047, 1319], [523, 659, 784, 1047, 1319, 1568, 2093]][rarity] || [523];
    notes.forEach((f, i) => tone(master, t + i * 0.07, 'triangle', f, f, 0.35 + rarity * 0.08, 0.22));
    if (rarity >= 3) noise(verb, t, 1.2, 'highpass', 4000, 0.5, 0.5, 1.1);
  },
  beat(step) { // simpel dansritme
    if (!ctx) return;
    const t = ctx.currentTime;
    if (step % 2 === 0) tone(master, t, 'sine', 120, 40, 0.18, 0.5);
    if (step % 4 === 2) noise(master, t, 0.12, 'bandpass', 1800, 0.8, 0.35, 0.12);
    noise(master, t, 0.04, 'highpass', 7000, 1, 0.12, 0.04);
    const notes = [220, 262, 330, 294];
    if (step % 2 === 1) tone(master, t, 'triangle', notes[(step >> 2) % 4], notes[(step >> 2) % 4], 0.12, 0.08);
  },
  levelUp() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [392, 523, 659, 784, 1047].forEach((f, i) => tone(master, t + i * 0.08, 'square', f, f, 0.2, 0.12));
  },
  spawn() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(master, t, 'sine', 300, 900, 0.35, 0.18);
    tone(master, t + 0.05, 'triangle', 600, 1800, 0.3, 0.1);
  },
};
